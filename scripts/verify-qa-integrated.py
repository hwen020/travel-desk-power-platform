"""Read-only evidence checks for an isolated QA session. Never calls connectors."""
import sys, json, re
from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET

def definition(path):
    with ZipFile(path) as z:
        k,=[k for k in z.namelist() if k.startswith('Workflows/')]
        return json.loads(z.read(k).decode('utf-8-sig'))['properties']

def proof(folder):
    d=Path(folder)
    m=d/'personal'
    a,b=definition(d/'v18.zip'),definition(d/'live18.zip')
    assert a['definition']['actions']==b['definition']['actions']
    ref,=b['connectionReferences'].values()
    assert ref['impersonation']['source']=='invoker'
    raw=json.dumps(b['definition']['actions'])
    key,=set(re.findall(r'([a-f0-9-]{36})\|submit',raw))
    assert 'Budget_race_window' not in raw
    write=b['definition']['actions']['Submit_if_requested']['actions']['Still_current']['actions']
    assert write['Submit_request']['inputs']['parameters']['recordId']==key
    assert write['Save_policy_snapshot']['inputs']['parameters']['item/td_auditlogid']==key
    for file,state in [('draft.log','Draft'),('result.log','Pending Manager'),('snapshot.log','QA_POLICY_SUBMISSION_SNAPSHOT')]:
        s=(d/file).read_text(encoding='utf16')
        assert key in s and state in s
    print('Single request and audit claim reconciled')
    a=definition(d/'v19.zip')
    b=definition(d/'live19.zip')
    assert a['definition']['actions']==b['definition']['actions']
    assert next(iter(b['connectionReferences'].values()))['impersonation']['source']=='invoker'
    assert 'Budget_race_window' not in str(b)
    state=(d/'state19.log').read_text(encoding='utf16')
    assert len(re.findall('Activated Activated',state))==1
    assert re.search('PolicyValidation-20261219 +Activated',state)
    fresh=(d/'draft19.log').read_text(encoding='utf16')
    request,=re.findall(r'[a-f0-9-]{36}',fresh)
    assert request not in str(b) and '53.15' in fresh and 'Draft' in fresh
    assert (d/'cutoff.txt').read_text().strip() in str(b)
    actions=b['definition']['actions']
    valid=actions['Validate']['actions']['Exact_request']['actions']['Request_valid']
    assert all(k in valid['expression'] for k in ['_createdby_value','td_submissionversion','td_status','_td_employeeid_value','_td_departmentid_value','createdon'])
    print('v19 readback matched. Fresh ID was unknown at deployment. Only scoped service active.')
    result=(d/'result19.log').read_text(encoding='utf16')
    audit=(d/'snapshot19.log').read_text(encoding='utf16')
    assert request in result and 'Pending Manager' in result and re.search(r'Pending Manager +1 ',result)
    assert request in audit and len([l for l in audit.splitlines() if 'QA_POLICY_SUBMISSION_SNAPSHOT' in l])==1
    assert request!=key
    print('Fresh draft, Pending Manager v1 and one matching snapshot')
    assert len((d/'viewport.log').read_text().splitlines())==4
    assert all(line.rstrip().endswith('Outside viewport:') for line in (d/'viewport.log').read_text().splitlines())
    print('Four viewport checks')
    source=definition(m/'personal.zip')
    live=definition(m/'read.zip')
    for k in ('triggers','actions'):assert live['definition'][k]==source['definition'][k]
    assert live['connectionReferences']==source['connectionReferences']
    assert set(live['connectionReferences'])=={'shared_outlook','shared_commondataserviceforapps'}
    ids=json.loads((m/'ids.json').read_bytes())
    with ZipFile(m/'unique-intent.zip') as z:
        row,=ET.fromstring(z.read('data.xml')).findall('.//record')
    assert row.get('id')==ids['queue']
    values={f.get('name'):f.get('value') for f in row}
    assert values['td_name']=='QA_MAIL_QUEUE_'+ids['queue'] and values['td_correlationid']==ids['queue']
    flow=live['definition']
    guard=flow['actions']['Validate']['actions']['First_delivery']
    actions=guard['actions']
    assert actions['Claim']['inputs']['parameters']['item/td_auditlogid']==ids['claim']
    assert actions['Check_dependency']['runAfter']=={'Claim':['Succeeded']}
    send=actions['Only_known_absence']['actions']['Send_once']
    assert send['inputs']['retryPolicy']=={'type':'none'}
    assert send['runAfter']=={'Retry_check':['Succeeded']}
    assert send['inputs']['host']['connectionName']=='shared_outlook'
    assert str(flow).count('SendEmailV2')==1 and 'SendEmailV2' not in str(guard['else'])
    assert '@{' not in str(send['inputs']['parameters'])
    print('One literal personal connector action, guarded by prior claim')
    text=sorted(m.glob('events-*.log'))[-1].read_text(encoding='utf16')
    for idname,label in [('receipt','QA_MAIL_ACCEPTED'),('done','QA_AUTO_DONE'),('duplicate','QA_AUTO_DUPLICATE'),('retry','QA_AUTO_RETRY')]:
        lines=[line for line in text.splitlines() if label in line]
        assert len(lines)==1 and ids[idname] in lines[0],label
    assert 'QA_MAIL_RECONCILE' not in text
    print('Pre-dispatch retry, connector acceptance and separate duplicate audit. Inbox requires independent proof.')

if __name__=='__main__':proof(sys.argv[1])
