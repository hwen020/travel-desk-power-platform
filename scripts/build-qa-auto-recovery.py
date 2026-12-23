"""Isolated, event-driven QA outbox rehearsal. No email or existing request writes."""
from pathlib import Path
from uuid import uuid4
from zipfile import ZipFile, ZIP_DEFLATED
import sys, json, xml.etree.ElementTree as ET

FLOW = 'TD-QA-AutoRecovery'
SOLUTION = 'TravelDeskQAAutoRecovery'
CONNECTION = 'shared_commondataserviceforapps'


def build(source, folder, *, personal=False):
    flow_name='TD-QA-PersonalMail' if personal else FLOW
    solution_name='TravelDeskQAPersonalMail' if personal else SOLUTION
    folder = Path(folder).resolve()
    if Path(__file__).resolve().parents[1] in [folder, *folder.parents]:
        raise ValueError('Use a private folder')
    folder.mkdir()
    with ZipFile(source) as z:
        data = {n:z.read(n) for n in z.namelist()}
    orig, = [n for n in data if n.startswith('Workflows/')]
    if not orig.startswith('Workflows/TD-QA-LinkedApproval-') or set(data) != {orig,'[Content_Types].xml','solution.xml','customizations.xml'}:
        raise ValueError('Wrong scaffold')
    ids = {k:str(uuid4()) for k in 'flow queue replay claim retry ready receipt done duplicate'.split()}
    (folder/'ids.json').write_text(json.dumps(ids))
    solution = ET.fromstring(data['solution.xml'])
    manifest = solution.find('SolutionManifest')
    if manifest.findtext('UniqueName') != 'TravelDeskQALowApproval' or manifest.findtext('Version') != '1.0.0.8':
        raise ValueError('Wrong source')
    manifest.find('UniqueName').text = solution_name
    manifest.find('LocalizedNames/LocalizedName').set('description', flow_name)
    manifest.find('Version').text = '1.0.0.1'
    custom = ET.fromstring(data['customizations.xml'])
    flow = custom.find('Workflows/Workflow')
    old, new = flow.get('WorkflowId'), '{'+ids['flow']+'}'
    name = 'Workflows/'+flow_name+'-'+ids['flow'].upper()+'.json'
    flow.set('Name', flow_name)
    flow.set('WorkflowId', new)
    flow.find('JsonFileName').text = '/'+name
    flow.find('LocalizedNames/LocalizedName').set('description', flow_name)
    root, = manifest.find('RootComponents')
    assert root.get('id') == old and root.get('type') == '29'
    root.set('id', new)
    deps = manifest.find('MissingDependencies')
    for dep in list(deps):
        if dep.find('Required').get('schemaName') != 'td_auditlog':
            deps.remove(dep)
        else:
            dep.find('Dependent').attrib.update(id=new, displayName=flow_name)
    refs = custom.find('connectionreferences')
    for ref in list(refs):
        if not ref.findtext('connectorid').endswith('/'+CONNECTION):
            refs.remove(ref)
    assert len(refs) == 1
    obj = json.loads(data.pop(orig).decode('utf-8-sig'))
    props = obj['properties']
    props['connectionReferences'] = {CONNECTION:props['connectionReferences'][CONNECTION]}
    definition = props['definition']
    trigger, = definition['triggers'].values()
    host = trigger['inputs']['host']
    assert host['connectionName'] == CONNECTION
    filt = "(td_auditlogid eq %s or td_auditlogid eq %s) and td_correlationid eq '%s' and td_action eq 'QA_AUTO_PENDING'" % (ids['queue'],ids['replay'],ids['queue'])
    trigger['inputs']['parameters'] = {'subscriptionRequest/'+key:value for key,value in
        dict(message=1, entityname='td_auditlog', scope=4, filterexpression=filt).items()}
    trigger['runtimeConfiguration'] = {'concurrency':{'runs':1}}

    def step(previous='', statuses=('Succeeded',)):
        return {previous:list(statuses)} if previous else {}

    def db(operation, params, previous='', statuses=('Succeeded',)):
        return dict(type='OpenApiConnection',runAfter=step(previous,statuses),
                    inputs=dict(host=dict(host,operationId=operation),parameters=dict(entityName='td_auditlogs',**params),retryPolicy={'type':'none'}))

    def event(key, previous='', statuses=('Succeeded',)):
        label='QA_AUTO_'+key.upper()
        return db('CreateRecord', {'item/td_name':label,'item/td_action':label,'item/td_correlationid':ids['queue'],
                 'item/td_auditlogid':ids[key],'item/td_flowrunid':"@workflow()?['run']?['name']",
                 'item/td_occurredon':'@utcNow()','item/td_severity':795710400,
                 'item/td_newvalue': 'internal test receipt only' if key=='receipt' else key},previous,statuses)

    def read(key, previous=''):
        return db('GetItem',dict(recordId=ids[key]),previous)

    path = dict(Claim=event('claim'), Check_dependency=read('ready','Claim'),
        Retry_scheduled=event('retry','Check_dependency',('Failed',)),
        Backoff=dict(type='Wait',inputs=dict(interval=dict(count=1,unit='Minute')),runAfter=step('Retry_scheduled')),
        Restore_dependency=event('ready','Backoff'), Retry_check=read('ready','Restore_dependency'),
        Internal_receipt=event('receipt','Retry_check'), Recovery_audit=event('done','Internal_receipt'))
    retry = {k:path.pop(k) for k in list(path)[2:]}
    retry['Retry_scheduled']['runAfter']={}
    path['Only_known_absence']=dict(type='If',runAfter=step('Check_dependency',('Failed',)),
        expression={'equals':["@outputs('Check_dependency')?['statusCode']",404]},actions=retry,
        **{'else':{'actions':{'Stop':dict(type='Terminate',runAfter={},inputs=dict(runStatus='Failed'))}}})
    query=db('ListRecords',{'$filter':'td_auditlogid eq '+ids['receipt'],'$top':1})
    guard=dict(type='If',runAfter=step('Read_queue'),expression={'and':[{'equals':["@body('Read_queue')?['td_action']",'QA_AUTO_PENDING']},
              {'equals':["@body('Read_queue')?['td_correlationid']",ids['queue']]}]}, actions={
              'Find_receipt':query,
              'First_delivery':dict(type='If',runAfter=step('Find_receipt'),expression={'equals':["@length(body('Find_receipt')?['value'])",0]},actions=path,
              **{'else':{'actions':dict(Verify_receipt=read('receipt'),Duplicate_audit=event('duplicate','Verify_receipt'))}})})
    definition['actions']=dict(Read_queue=read('queue'),Validate=guard)
    data[name]=json.dumps(obj).encode()
    for n,x in [('solution.xml',solution),('customizations.xml',custom)]:
        data[n]=ET.tostring(x,encoding='utf-8',xml_declaration=True)
    with ZipFile(folder/'auto.zip','x',ZIP_DEFLATED) as z:
        for n,b in data.items():
            z.writestr(n,b)
    schema=ET.parse('data/migration-package/data_schema.xml').getroot()
    for item in list(schema):
        if item.get('name')!='td_auditlog':
            schema.remove(item)
    for key in ('queue','replay'):
        payload=ET.Element('entities')
        row=ET.SubElement(ET.SubElement(ET.SubElement(payload,'entity',name='td_auditlog',displayname='Audit Log'),'records'),'record',id=ids[key])
        for k,v in dict(td_auditlogid=ids[key],td_action='QA_AUTO_PENDING',td_correlationid=ids['queue'],td_name=('QA_MAIL_' if personal else 'QA_AUTO_')+key.upper()+'_'+ids[key],
                         td_newvalue=('One approved synthetic Outlook.com notice TD-QA-'+ids['queue'][:8].upper()) if personal else 'no external recipient').items():
            ET.SubElement(row,'field',name=k,value=v)
        with ZipFile(folder/(key+'.zip'),'x',ZIP_DEFLATED) as z:
            for n,x in [('data_schema.xml',schema),('data.xml',payload)]:
                z.writestr(n,ET.tostring(x,encoding='utf-8'))
    values=''.join('<value>'+v+'</value>' for k,v in ids.items() if k!='flow')
    (folder/'query.xml').write_text('<fetch><entity name="td_auditlog"><attribute name="td_name"/><attribute name="td_flowrunid"/><attribute name="createdon"/><filter><condition attribute="td_auditlogid" operator="in">'+values+'</condition></filter></entity></fetch>')
    (folder/'collision.xml').write_text('<fetch><entity name="workflow"><attribute name="name"/><filter><condition attribute="name" operator="eq" value="'+flow_name+'"/></filter></entity></fetch>')



def scheduled(folder):
    """Convert the verified, isolated event pilot to a serial polling worker."""
    folder=Path(folder)
    ids=json.loads((folder/'ids.json').read_text())
    with ZipFile(folder/'auto.zip') as z:
        data={n:z.read(n) for n in z.namelist()}
    n,=[n for n in data if n.startswith('Workflows/TD-QA-AutoRecovery-')]
    obj=json.loads(data[n])
    flow=obj['properties']['definition']
    assert flow['actions']['Read_queue']['inputs']['parameters']['recordId']==ids['queue']
    flow['triggers']={'Poll':dict(type='Recurrence', recurrence=dict(frequency='Minute', interval=2),
                               runtimeConfiguration=dict(concurrency=dict(runs=1)))}
    branch=flow['actions']['Validate']['actions']['First_delivery']['else']['actions']
    from copy import deepcopy
    check=deepcopy(flow['actions']['Validate']['actions']['Find_receipt'])
    check['inputs']['parameters']['$filter']='td_auditlogid eq '+ids['duplicate']
    check['runAfter']={'Verify_receipt':['Succeeded']}
    event=branch.pop('Duplicate_audit')
    event['runAfter']={}
    branch['Find_audit']=check
    branch['Log_once']=dict(type='If',runAfter={'Find_audit':['Succeeded']},
        expression={'equals':["@length(body('Find_audit')?['value'])",0]}, actions={'Duplicate_audit':event})
    data[n]=json.dumps(obj).encode()
    data['solution.xml']=data['solution.xml'].replace(b'<Version>1.0.0.1</Version>', b'<Version>1.0.0.2</Version>')
    assert b'<UniqueName>TravelDeskQAAutoRecovery</UniqueName>' in data['solution.xml']
    with ZipFile(folder/'scheduled.zip','x',ZIP_DEFLATED) as z:
        for name,b in data.items():
            z.writestr(name,b)


if __name__ == '__main__':
    if sys.argv[1]=='schedule':
        scheduled(sys.argv[2])
    else:
        build(*sys.argv[1:])
