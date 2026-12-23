"""Single approved synthetic event only. Never import settings into source control."""
import copy, json, re, runpy, hashlib, uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as ET

def stable(label):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'td-qa-snapshot/'+label))

def build(source, folder, *, request, name, amount, sender, recipient, previous,
          message_id, dataverse, outlook, approved=False, version=1, recover=None):
    if approved is not True or version != 1 or str(uuid.UUID(request)) != request:
        raise ValueError('Explicit, single-version approval required')
    if not re.fullmatch(r'TD-QA-PAGES-[0-9a-f]{18}', name) or amount != '48.25':
        raise ValueError('Scope')
    if sender == recipient or not all(re.fullmatch(r'[a-z0-9._+-]+@outlook\.com',x) for x in (sender,recipient)):
        raise ValueError('Separate personal accounts required')
    subject='Travel Desk QA | '+name+' | v1'
    if previous==subject or not re.fullmatch(r'Travel Desk QA \| TD-QA-PAGES-[0-9a-f]{18} \| v1',previous):
        raise ValueError('Independent previous receipt required')
    if not re.fullmatch(r'<[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+>',message_id) or not all(
            re.fullmatch('[a-f0-9]{32}',x) for x in (dataverse,outlook)):
        raise ValueError('Missing connection or proof')
    folder=Path(folder)
    module=runpy.run_path(str(Path(__file__).with_name('build-qa-auto-recovery.py')))
    module['build'](source,folder)
    with ZipFile(folder/'auto.zip') as z:
        parts={n:z.read(n) for n in z.namelist()}
    old,=[n for n in parts if n.startswith('Workflows/')]
    obj=json.loads(parts.pop(old))
    props=obj['properties']
    flow=props['definition']
    dbhost=flow['actions']['Read_queue']['inputs']['host']
    ids={k:stable(request+'/v1/'+k) for k in ('queue','claim','accepted','uncertain','duplicate','held','verified')}
    key=hashlib.sha256(json.dumps([request,1,'Pending Manager'],separators=(',',':')).encode()).hexdigest()
    ids['queue']=str(uuid.UUID(key[:12]+'8'+key[13:16]+'a'+key[17:32]))
    ids['flow']=json.loads((folder/'ids.json').read_bytes())['flow']
    (folder/'outbox.json').write_text(json.dumps(ids))
    if recover:
        prior=json.loads((Path(recover)/'outbox.json').read_bytes())
        if any(ids[k]!=prior[k] for k in ids if k!='flow'):
            raise ValueError('Wrong event')
        for n in ['solution.xml','customizations.xml']:
            for f in [str.lower,str.upper]:
                parts[n]=parts[n].replace(f(ids['flow']).encode(),f(prior['flow']).encode())
        old=old.replace(ids['flow'].upper(),prior['flow'].upper())
        ids['flow']=prior['flow']
        (folder/'outbox.json').write_text(json.dumps(ids))
        parts['solution.xml']=parts['solution.xml'].replace(b'<Version>1.0.0.1</Version>',b'<Version>1.0.0.2</Version>')
    flowname='TD-QA-SnapshotOutbox'
    for xml in ['solution.xml','customizations.xml']:
        parts[xml]=parts[xml].replace(b'TravelDeskQAAutoRecovery',b'TravelDeskQASnapshotOutbox').replace(b'TD-QA-AutoRecovery',flowname.encode())
    custom=ET.fromstring(parts['customizations.xml'])
    refs=custom.find('connectionreferences')
    template=refs[0]
    refs.remove(template)
    bindings=[]
    props['connectionReferences']={}
    for api,connection in [(module['CONNECTION'],dataverse),('shared_outlook',outlook)]:
        alias='td_snapshot_'+api+'_'+ids['flow'][:8]
        ref=copy.deepcopy(template)
        ref.set('connectionreferencelogicalname',alias)
        connector='/providers/Microsoft.PowerApps/apis/'+api
        ref.find('connectorid').text=connector
        ref.find('connectionreferencedisplayname').text='TD Snapshot '+api
        refs.append(ref)
        props['connectionReferences'][api]=dict(runtimeSource='embedded',
            connection=dict(connectionReferenceLogicalName=alias),api=dict(name=api))
        bindings.append(dict(LogicalName=alias,ConnectionId=connection,ConnectorId=connector))
    parts['customizations.xml']=ET.tostring(custom,encoding='utf-8',xml_declaration=True)
    (folder/'bindings.json').write_text(json.dumps(dict(EnvironmentVariables=[],ConnectionReferences=bindings)))
    def action(host,op,params,after='',states=('Succeeded',)):
        return dict(type='OpenApiConnection',runAfter={after:list(states)} if after else {},
                    inputs=dict(host=dict(host,operationId=op),parameters=params,retryPolicy={'type':'none'}))
    def db(op,params,*args):
        return action(dbhost,op,dict(entityName='td_auditlogs',**params),*args)
    def event(k,after='',value=None,states=('Succeeded',)):
        label='QA_SNAPSHOT_'+k.upper()
        return db('CreateRecord',{'item/td_name':label,'item/td_action':label,'item/td_correlationid':request,
                'item/td_auditlogid':ids[k],'item/td_flowrunid':"@workflow()?['run']?['name']",
                'item/td_occurredon':'@utcNow()','item/td_severity':795710400,
                'item/td_newvalue':value or ids['queue']},after,states)
    def branch(after,tests,yes,no=None):
        return {'type':'If','runAfter':{after:['Succeeded']} if after else {},'expression':{'and':[
            {'equals':[expr,expected]} for expr,expected in tests]},'actions':yes,'else':{'actions':no or {}}}
    def mail(op,params,after):
        a=action(dict(apiId=bindings[1]['ConnectorId'],connectionName='shared_outlook'),op,params,after)
        a['runtimeConfiguration']={'secureData':{'properties':['inputs','outputs']}}
        return a
    def find(k,after=''):
        return db('ListRecords',{'$filter':'td_auditlogid eq '+ids[k],'$top':1},after)
    fields=[('td_travelrequestid',request),('td_name',name),('td_submissionversion',1),
            ('td_status',795710001),('td_estimatedamount',float(amount)),('statecode',0)]
    def valid(step):
        return [("@body('"+step+"')?['"+f+"']",v) for f,v in fields]
    def read(after):
        return action(dbhost,'GetItem',dict(entityName='td_travelrequests',recordId=request),after)
    title="@concat('Travel Desk QA | ',body('Live')?['td_name'],' | v',string(body('Live')?['td_submissionversion']))"
    content="@concat(body('Live')?['td_name'],' | USD ',formatNumber(body('Live')?['td_estimatedamount'],'0.00','en-US'),' | Pending Manager | v',string(body('Live')?['td_submissionversion']),' | No action required.')"
    send=dict(Claim=event('claim'),Live=read('Claim'),
        Fresh=branch('Live',valid('Live'),dict(
            Send_once=mail('SendEmailV2',{'emailMessage/To':recipient,'emailMessage/Subject':title,'emailMessage/Body':content},''),
            Accepted=event('accepted','Send_once'),Unknown=event('uncertain','Send_once',states=('Failed','TimedOut',)))))
    proof="first(body('Proof')?['value'])"
    exact=[("@length(body('Proof')?['value'])",1)]
    for prop,value in [('from',sender),('to',recipient),('subject',previous),('internetMessageId',message_id)]:
        exact.append(("@coalesce("+proof+"?['"+prop+"'],"+proof+"?['"+prop[0].upper()+prop[1:]+"'],'')",value))
    verify=dict(Proof=mail('GetEmailsV2',dict(folderPath='SentItems',subjectFilter=previous,
        fetchOnlyUnread=False,includeAttachments=False,top=2),''),Identity=branch('Proof',exact,
        dict(Verified=event('verified'),Ready=branch('Verified',valid('Request'),send)),dict(Hold=event('held'))))
    # Every attempt to dispatch must first create the same primary key, even across imports.
    work=dict(Queue=event('queue',value=content.replace("'Live'","'Request'")),
              Check=branch('Queue',valid('Request'),verify))
    duplicate=dict(Seen=find('duplicate'),Once=branch('Seen',[("@length(body('Seen')?['value'])",0)],
                    dict(Suppressed=event('duplicate'))))
    deadline=(datetime.now(timezone.utc)+timedelta(minutes=25)).isoformat()
    checks=valid('Request')+[("@body('Snapshot')?['td_action']",'QA_POLICY_SUBMISSION_SNAPSHOT'),
            ("@json(body('Snapshot')?['td_newvalue'])?['a']",float(amount))]
    flow['triggers']={'Poll':dict(type='Recurrence',recurrence=dict(frequency='Minute',interval=2),
                                   runtimeConfiguration=dict(concurrency=dict(runs=1)))}
    flow['actions']=dict(Window=branch('',[("@less(ticks(utcNow()),ticks('"+deadline+"'))",True)],dict(
        Snapshot=db('GetItem',dict(recordId=request)),Request=read('Snapshot'),
        Validate=branch('Request',checks,dict(Find=find('queue'),First=branch('Find',
            [("@length(body('Find')?['value'])",0)],work,duplicate))))))
    if recover:
        if (folder/'bindings.json').read_bytes()!=(Path(recover)/'bindings.json').read_bytes():
            raise ValueError('Binding drift')
        # Exactly one recovery of a known pre-send schema mismatch. No reuse of unknown claims.
        guard=flow['actions']['Window']['actions']['Validate']
        retry_id=stable(request+'/v1/recheck')
        ids['recheck']=retry_id
        ids['mismatch']=stable(request+'/v1/mismatch')
        (folder/'outbox.json').write_text(json.dumps(ids))
        checks=[("@body('Held')?['td_action']",'QA_SNAPSHOT_HELD'),
                ("@body('Held')?['td_newvalue']",ids['queue']),
                ("@body('Queued')?['td_action']",'QA_SNAPSHOT_QUEUE'),
                ("@body('Queued')?['td_correlationid']",request),
                ("@length(body('Attempts')?['value'])",0),("@length(body('Claims')?['value'])",0)]
        verify['Proof']['runAfter']={'Recheck':['Succeeded']}
        flags="@concat('count=',string(length(body('Proof')?['value']))"+''.join(
            ",' "+k+"=',string(equals("+expr[1:]+",'"+v+"'))" for k,(expr,v) in zip(['sender','to','subject','id'],exact[1:]))+")"
        verify['Identity']['else']['actions']={'Mismatch':event('mismatch',value=flags)}
        guard['actions']=dict(Held=db('GetItem',dict(recordId=ids['held'])),
            Queued=db('GetItem',dict(recordId=ids['queue']),'Held'),
            Attempts=find('recheck','Queued'),Claims=find('claim','Attempts'),
            Resume=branch('Claims',checks,dict(Recheck=event('recheck'),**verify),duplicate))
    parts[old.replace('TD-QA-AutoRecovery',flowname)]=json.dumps(obj).encode()
    with ZipFile(folder/'snapshot.zip','x',ZIP_DEFLATED) as out:
        for n,v in parts.items():
            out.writestr(n,v)
    values=''.join('<value>'+v+'</value>' for k,v in ids.items() if k!='flow')
    (folder/'receipt.xml').write_text('<fetch><entity name="td_auditlog"><attribute name="td_action"/><attribute name="td_flowrunid"/><attribute name="td_newvalue"/><filter><condition attribute="td_auditlogid" operator="in">'+values+'</condition></filter></entity></fetch>')
