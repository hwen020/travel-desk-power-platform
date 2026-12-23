"""Project-only Dataverse restore. Default mode builds a plan without any authentication."""
import argparse, json, re
from pathlib import Path
from decimal import Decimal
from datetime import datetime
from uuid import UUID
from travel_recovery import TABLES, records, replay, require, verify

def plan(folder):
    spec,groups=records(folder)
    links=replay(spec,groups)
    pending={(t,k):row for t in TABLES for k,row in groups[t].items()}
    deps={}
    for t,k,f,pt,pk in links:deps.setdefault((t,k),set()).add((pt,pk))
    ordered=[]
    while pending:
        ready=[k for k in pending if not deps.get(k,set()).intersection(pending)]
        require(ready,'Cyclic lookup dependency. Restore halted.')
        for t,k in ready:ordered.append((t,k,pending.pop((t,k))))
    return spec,ordered

def converted(kind,value):
    if kind in ('optionsetvalue','number'):return int(value)
    if kind=='money':
        n=Decimal(value)
        require(n.is_finite() and Decimal(str(float(n)))==n,'Lossy amount')
        return float(n)
    if kind=='bool':
        require(value.lower() in ('true','false'),'Invalid Boolean')
        return value.lower()=='true'
    if kind=='datetime':datetime.fromisoformat(value.replace('Z','+00:00'))
    return value

def audit_text(value):
    # The migration exporter escapes quotes once more inside XML attributes.
    # Only the observed structured value form is eligible. Preserve original text,
    # including malformed historical payloads. Never parse and reserialize here.
    if value.startswith('{&quot;') and '"' not in value:
        return value.replace('&quot;', '"')
    return value

def materialize(spec,rows,sets,nav,config):
    payloads=[]
    seen=set()
    for t,k,row in rows:
        out={}
        for f,value in row.items():
            kind=spec[t][f]['type']
            if kind=='entityreference':
                parent=spec[t][f]['lookupType']
                require((parent,value.lower()) in seen,'Missing prerequisite')
                out[nav[t,f]+'@odata.bind']='/'+sets[parent]+'('+str(UUID(value))+')'
            elif t=='td_auditlog' and f=='td_newvalue':
                out[f]=audit_text(value)
            elif f=='td_sharepointitemid':
                new=config['receiptItemIds'][value]
                require(type(new) is int and new>0,'Receipt has not been mapped')
                out[f]=new
            elif f in ('td_email','td_entraidobjectid','td_financeapproverobjectid','td_approverobjectid','td_actorobjectid') and value:
                out[f]=config['identityMap'][value]
                require(isinstance(out[f],str) and out[f].strip(),'Unmapped identity')
                if f=='td_email':require('@' in out[f],'Invalid email mapping')
            else:out[f]=converted(kind,value)
        payloads.append((t,k,out))
        seen.add((t,k))
    return payloads

def validate_target(source,cfg):
    url=cfg['url']
    require(re.fullmatch(r'https://[a-z0-9-]+\.crm[0-9]*\.dynamics\.com',url) is not None,'Use approved HTTPS Dataverse URL')
    require(url!=source['url'].lower().rstrip('/') and UUID(cfg['organization'])!=UUID(source['organization']),'Source is protected')
    require(cfg['environmentType'] in ('Sandbox','Developer') and cfg['migrationApproved'] is True
            and cfg['allAutomationsDisabled'] is True and cfg['dataTransferApproved'] is True
            and cfg['targetUSDVerified'] is True and cfg['roleReviewComplete'] is True,'Approval or isolation missing')
    return url

def execute(folder,cfg,journal,resume=False,setup=False):
    from qa_restore_steps import checkpoint,inventory,provision,fingerprint
    import os
    source=json.loads((folder/'index/source.json').read_bytes())
    url=validate_target(source,cfg)
    require((not journal.exists() or resume and not setup) and journal.parent.is_dir()
            and journal.resolve().is_relative_to((Path(os.environ['LOCALAPPDATA'])/'DevelopmentEvidencePrivate').resolve()) and not journal.resolve().is_relative_to(folder),'New private journal required outside archive')
    from azure.identity import AzureCliCredential
    import requests
    cred=AzureCliCredential(tenant_id=str(UUID(cfg['tenant'])))
    def call(method,path,**kwargs):
        require('://' not in path and not path.startswith('/'),'Invalid API path')
        h={'Authorization':'Bearer '+cred.get_token(url+'/.default').token,'Accept':'application/json','OData-Version':'4.0'}
        if method=='PATCH':h['If-None-Match']='*'
        res=requests.request(method,url+'/api/data/v9.2/'+path,headers=h,timeout=60,allow_redirects=False,**kwargs)
        require(res.status_code in (200,201,204),'Dataverse HTTP '+str(res.status_code)+'. Stop and reconcile. No automatic retries.')
        return res.json() if res.content else {}
    who=call('GET','WhoAmI')
    require(who['OrganizationId'].lower()==cfg['organization'].lower() and who['UserId'].lower()==cfg['operator'].lower(),'Wrong target or operator')
    require(not call('GET','workflows',params={'$select':'workflowid','$filter':"startswith(name,'TD-') and statecode eq 1",'$top':1})['value'],'Active Travel Desk workflow')
    if setup:return provision(folder,cfg,journal,call,cred)
    spec,ordered=plan(folder)
    sets,nav,owned={},{},set()
    for t in TABLES:
        md=call('GET',"EntityDefinitions(LogicalName='"+t+"')",params={'$select':'EntitySetName,PrimaryIdAttribute,OwnershipType','$expand':'ManyToOneRelationships($select=ReferencingAttribute,ReferencedEntity,ReferencingEntityNavigationPropertyName)'})
        sets[t]=md['EntitySetName']
        if md['OwnershipType']=='UserOwned':owned.add(t)
        else:require(md['OwnershipType']=='OrganizationOwned','Unknown ownership')
        require(md['PrimaryIdAttribute']==t+'id' and re.fullmatch('td_[a-z0-9_]+',sets[t]),'Wrong metadata')
        for rel in md['ManyToOneRelationships']:
            f=rel['ReferencingAttribute']
            if f in spec[t] and spec[t][f].get('lookupType')==rel['ReferencedEntity']:
                nav[t,f]=rel['ReferencingEntityNavigationPropertyName']

    payloads=materialize(spec,ordered,sets,nav,cfg)
    for t,k,body in payloads:
        if t in owned:
            owner=cfg['owners'][t][k]
            require(owner['approved'] is True and owner['type'] in ('systemusers','teams'),'Unapproved owner')
            body['ownerid@odata.bind']='/'+owner['type']+'('+str(UUID(owner['id']))+')'
    paths=[sets[t]+'('+k+')' for t,k,_ in payloads]
    scope=[url,who['OrganizationId'],who['UserId'],payloads]
    done,pending=checkpoint(journal,scope,paths,resume)
    allowed=set(done)|({pending} if pending else set())
    found=inventory(call,sets,allowed)
    require(set(done)<=found,'Missing verified row')
    require(not pending or pending in found or cfg.get('confirmedAbsent')==pending,
            'Uncertain write. Confirm absent independently before continuing')
    report=journal.with_suffix(journal.suffix+'.report.json')
    def progress(status,count):
        report.write_text(json.dumps(dict(status=status,verified=count,expected=len(paths),
            plan=fingerprint(scope),rollbackReview=paths[:count][::-1],
            rollback='Disable workers. Reconcile open journal entry. Restore pre-import snapshot only with approval.'),indent=2))
    progress('HOLD until full readback',len(done))
    with journal.open('a',encoding='utf8') as log:
        for index,(t,k,body) in enumerate(payloads):
            path=paths[index]
            if path not in found:
                if path!=pending:
                    log.write('begin '+path+'\n');log.flush();os.fsync(log.fileno())
                data={f:v for f,v in body.items() if f!=t+'id'}
                call('PATCH',path,json=data)
            expected={}
            for f,v in body.items():
                if f=='ownerid@odata.bind':expected['_ownerid_value']=v.split('(')[-1].rstrip(')')
                elif f.endswith('@odata.bind'):
                    lookup,=[attr for (table,attr),name in nav.items() if table==t and name==f.split('@')[0]]
                    expected['_'+lookup+'_value']=v.split('(')[-1].rstrip(')')
                else:expected[f]=v
            actual=call('GET',path,params={'$select':','.join(expected)})
            for f,v in expected.items():
                found=actual.get(f)
                if spec[t].get(f,{}).get('type')=='datetime' and found:
                    found=datetime.fromisoformat(found.replace('Z','+00:00'))
                    v=datetime.fromisoformat(v.replace('Z','+00:00'))
                require(found==v,'Readback mismatch in '+t+'.'+f)
            if index>=len(done):
                log.write('verified '+path+'\n');log.flush();os.fsync(log.fileno())
    require(inventory(call,sets,set(paths))==set(paths),'Final inventory mismatch')
    progress('Data and lookup readback verified. Player and access tests pending.',len(paths))

def main():
    p=argparse.ArgumentParser()
    p.add_argument('archive',type=Path)
    p.add_argument('--apply',type=Path)
    p.add_argument('--journal',type=Path)
    mode=p.add_mutually_exclusive_group()
    mode.add_argument('--resume',action='store_true')
    mode.add_argument('--provision',action='store_true')
    args=p.parse_args()
    folder=args.archive.resolve()
    verify(folder)
    if args.apply:
        require(args.journal is not None,'Private journal required')
        execute(folder,json.loads(args.apply.read_bytes()),args.journal,args.resume,args.provision)
    else:
        spec,ordered=plan(folder)
        identities={v:v for _,_,row in ordered for f,v in row.items() if f in ('td_email','td_entraidobjectid','td_financeapproverobjectid','td_approverobjectid','td_actorobjectid')}
        sets={t:t+'s' for t in TABLES}
        nav={(t,f):'test_'+f for t in TABLES for f in spec[t] if spec[t][f]['type']=='entityreference'}
        payloads=materialize(spec,ordered,sets,nav,dict(identityMap=identities,receiptItemIds={'1':1}))
        print(len(payloads),'offline create payloads. No network or write.')
if __name__=='__main__':main()
