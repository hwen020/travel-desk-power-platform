"""Private single-message QA package. No tenant, record or recipient values in source."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,runpy,sys,copy,re,xml.etree.ElementTree as ET

def build(scaffold,folder,recipient,connection):
    if not re.fullmatch(r'[\w.+-]+@(gmail\.com|outlook\.com)',recipient) or not re.fullmatch('[a-f0-9]{32}',connection):
        raise ValueError('Expected an independently verified personal QA connection and recipient')
    folder=Path(folder)
    worker=runpy.run_path(str(Path(__file__).with_name('build-qa-auto-recovery.py')))
    worker['build'](scaffold,folder,personal=True)
    ids=json.loads((folder/'ids.json').read_bytes())
    with ZipFile(folder/'auto.zip') as z:
        data={n:z.read(n) for n in z.namelist()}
    key,=[k for k in data if k.startswith('Workflows/')]
    custom=ET.fromstring(data['customizations.xml'])
    refs=custom.find('connectionreferences')
    ref=copy.deepcopy(refs[0])
    alias='td_qa_personal_outlook_'+ids['flow'][:8]
    connector='/providers/Microsoft.PowerApps/apis/shared_outlook'
    ref.set('connectionreferencelogicalname',alias)
    ref.find('connectorid').text=connector
    ref.find('connectionreferencedisplayname').text='Travel Desk QA personal mail'
    refs.append(ref)
    data['customizations.xml']=ET.tostring(custom,encoding='utf-8',xml_declaration=True)
    obj=json.loads(data[key])
    props=obj['properties']
    props['connectionReferences']['shared_outlook']=dict(runtimeSource='embedded',
        connection=dict(connectionReferenceLogicalName=alias),api=dict(name='shared_outlook'))
    flow=props['definition']
    flow['triggers']={'Poll':dict(type='Recurrence',recurrence=dict(frequency='Minute',interval=3),
                                      runtimeConfiguration=dict(concurrency=dict(runs=1)))}
    guard=flow['actions']['Validate']['actions']
    branch=guard['First_delivery']
    retry=branch['actions']['Only_known_absence']['actions']
    tag='TD-QA-'+ids['queue'][:8].upper()
    # Never bind message content or the recipient to a Dataverse field.
    mail={'emailMessage/To':recipient,'emailMessage/Subject':'Travel Desk test | '+tag,
          'emailMessage/Body':'<p>Synthetic travel request approved. USD 12.34.</p><p>'+tag+' | Notification test only. No action required.</p>'}
    retry['Send_once']=dict(type='OpenApiConnection',runAfter={'Retry_check':['Succeeded']},
        inputs=dict(host=dict(apiId=connector,connectionName='shared_outlook',operationId='SendEmailV2'),
                    parameters=mail,retryPolicy={'type':'none'}))
    receipt=retry['Internal_receipt']
    receipt['runAfter']={'Send_once':['Succeeded']}
    params=receipt['inputs']['parameters']
    params['item/td_newvalue']='Outlook.com connector accepted '+tag+'. Inbox verification pending.'
    params['item/td_name']=params['item/td_action']='QA_MAIL_ACCEPTED'
    # The primary-key claim precedes dispatch. Ambiguous results stay held.
    held=copy.deepcopy(receipt)
    held['runAfter']={'Send_once':['Failed','TimedOut']}
    hp=held['inputs']['parameters']
    hp['item/td_auditlogid']=ids['replay']
    hp['item/td_name']=hp['item/td_action']='QA_MAIL_RECONCILE'
    hp['item/td_newvalue']='Check sender and recipient before manual recovery. '+tag
    retry['Hold_unknown']=held
    dup=branch['else']['actions']
    check=copy.deepcopy(guard['Find_receipt'])
    check['inputs']['parameters']['$filter']='td_auditlogid eq '+ids['duplicate']
    check['runAfter']={'Verify_receipt':['Succeeded']}
    event=dup.pop('Duplicate_audit')
    event['runAfter']={}
    dup['Find_audit']=check
    dup['Log_once']=dict(type='If',runAfter={'Find_audit':['Succeeded']},
        expression={'equals':["@length(body('Find_audit')?['value'])",0]},actions={'Duplicate_audit':event})
    data[key]=json.dumps(obj).encode()
    with ZipFile(folder/'personal.zip','x',ZIP_DEFLATED) as z:
        for name,b in data.items():z.writestr(name,b)
    (folder/'settings.json').write_text(json.dumps(dict(EnvironmentVariables=[],ConnectionReferences=[
        dict(LogicalName=alias,ConnectionId=connection,ConnectorId=connector)])))
    with ZipFile(folder/'queue.zip') as z:
        batch={k:z.read(k) for k in z.namelist()}
    if ('QA_MAIL_QUEUE_'+ids['queue']).encode() not in batch['data.xml']:
        raise ValueError('Missing unique queue name')
    with ZipFile(folder/'mail-intent.zip','x',ZIP_DEFLATED) as z:
        for name,b in batch.items():z.writestr(name,b)
    return tag

if __name__=='__main__':build(*sys.argv[1:])
