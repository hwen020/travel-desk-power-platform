"""Target-specific recovery helpers. No credentials, destructive rollback or activation."""
import hashlib,json,re,subprocess
from pathlib import Path
from uuid import UUID
from travel_recovery import require,digest,TABLES,SOLUTIONS

def fingerprint(data):
    return hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()

def checkpoint(journal,scope,paths,resume):
    header='scope '+fingerprint(scope)
    if not resume:
        with journal.open('x',encoding='utf8') as f:f.write(header+'\n')
        return [],None
    lines=journal.read_text(encoding='utf8').splitlines()
    require(lines and lines[0]==header,'Different target, archive, operator or plan')
    done=[]
    pending=None
    for line in lines[1:]:
        step,path=line.split(' ',1)
        require(len(done)<len(paths) and path==paths[len(done)],'Unexpected journal order')
        if pending is None and step=='begin':pending=path
        elif step=='verified' and path==pending:
            done.append(path)
            pending=None
        else:raise ValueError('Corrupt journal')
    return done,pending

def inventory(call,sets,allowed):
    found=set()
    for table in TABLES:
        key=table+'id'
        page=call('GET',sets[table],params={'$select':key,'$top':len(allowed)+1})
        require(not page.get('@odata.nextLink'),'Incomplete target inventory')
        for row in page['value']:
            path=sets[table]+'('+str(UUID(row[key]))+')'
            require(path in allowed,'Foreign row in isolated target')
            found.add(path)
    return found

def settings(template,cfg):
    values=[]
    for v in template.get('EnvironmentVariables',[]):
        key=v['SchemaName']
        value=cfg['variables'][key]
        require(key.startswith('td_') and isinstance(value,str) and value.strip(),'Missing target variable')
        values.append(dict(SchemaName=key,Value=value))
    refs=[]
    for ref in template.get('ConnectionReferences',[]):
        name=ref['LogicalName']
        target=cfg['connections'][name]
        require(target['connector']==ref['ConnectorId'] and target['verified'] is True and
                target['id']!=ref.get('ConnectionId') and re.fullmatch('[A-Za-z0-9_-]+',target['id']),'Unverified binding')
        refs.append(dict(LogicalName=name,ConnectionId=target['id'],ConnectorId=target['connector']))
    return dict(EnvironmentVariables=values,ConnectionReferences=refs)

def restore_receipt(folder,cfg,request):
    meta=json.loads((folder/'index/receipt.json').read_bytes())
    path=folder/'sharepoint'/meta['file']
    require(path.resolve().parent==(folder/'sharepoint').resolve() and re.fullmatch(r'TravelDesk-QA-[\w-]+\.txt',meta['file'])
            and digest(path)==meta['sha256'],'Unexpected receipt')
    site,library=cfg['site'],cfg['library']
    require(re.fullmatch(r'https://[a-z0-9-]+\.sharepoint\.com/sites/[a-zA-Z0-9_-]+',site)
            and re.fullmatch(r'TravelDeskQA[a-zA-Z0-9_-]*',library) and cfg['uniqueAclReviewed'] is True and
            cfg['newSiteApproved'] is True and site.lower()!=cfg['sourceSite'].lower(),'Invalid destination')
    folder_url=site+'/_api/web/GetFolderByServerRelativeUrl(\''+site.split('.com')[1]+'/'+library+'\')'
    base=folder_url+"/Files('"+path.name+"')"
    if not cfg.get('resumeReceipt'):
        require(request('GET',folder_url+'/Files?$select=Name&$top=1').json()['value']==[],'Nonempty library')
        request('POST',folder_url+"/Files/add(url='"+path.name+"',overwrite=false)",path.read_bytes())
    require(hashlib.sha256(request('GET',base+'/$value').content).hexdigest()==meta['sha256'],'Receipt mismatch')
    row=request('GET',base+'/ListItemAllFields?$select=Id,HasUniqueRoleAssignments').json()
    require(type(row['Id']) is int and row['Id']>0 and row['HasUniqueRoleAssignments'] is True,
            'Review unique receipt ACL before continuing with resumeReceipt')
    return {str(meta['item']):row['Id']}

def provision(folder,cfg,directory,call,cred):
    # Called after target validation and WhoAmI. Restrict PAC import to explicit protected artifacts.
    require(cfg['freshTargetReviewed'] is True and cfg['pacIdentityReviewed'] is True,'Target review')
    require(len(cfg['order'])==len(set(cfg['order'])),'Duplicate import')
    if 'TravelDeskScopedQA' in cfg['order']:
        require(cfg['order']==['TravelDeskScopedQA'] and cfg['cleanSchemaReviewed'] is True,'Clean schema must be isolated')
        for table in TABLES:
            response=call('GET','EntityDefinitions',params={'$select':'LogicalName','$filter':"LogicalName eq '"+table+"'"})
            require(not response['value'],'Existing schema protected')
    directory.mkdir(exist_ok=False)
    completed=[]
    report=directory/'steps.json'
    def save(state):
        report.write_text(json.dumps(dict(state=state,completed=completed,rollback=list(reversed(completed)),
            action='Stop workers. Restore the approved pre-import target snapshot. Reconcile unknown effects first.'),indent=2))
    save('STARTED')
    try:
        for name in cfg['order']:
            require(name in SOLUTIONS or name=='TravelDeskScopedQA','Unexpected solution')
            require(all(v in completed for v in cfg['dependencies'][name]),'Missing dependency')
            archive=folder/'solutions'/(name+'.zip')
            template=folder/'settings'/(name+'.json')
            if name=='TravelDeskScopedQA':
                archive=Path(cfg['rolePackage'])
                content={}
            else:content=settings(json.loads(template.read_bytes()),cfg)
            require(digest(archive)==cfg['approvedHashes'][name],'Package changed')
            params={'$filter':"uniquename eq '"+name+"'",'$select':'version'}
            require(not call('GET','solutions',params=params)['value'],'Existing solution. Stop and reconcile.')
            dest=directory/(name+'.json')
            dest.write_text(json.dumps(content))
            save('IMPORTING '+name)
            cmd=['pac','solution','import','--path',str(archive),'--environment',cfg['url']]
            if content:cmd.extend(['--settings-file',str(dest)])
            subprocess.run(cmd,check=True,timeout=1800,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            row,=call('GET','solutions',params=params)['value']
            require(row['version']==cfg['versions'][name],'Version mismatch')
            require(not call('GET','workflows',params={'$select':'workflowid','$filter':"startswith(name,'TD-') and statecode eq 1",'$top':1})['value'],'Active workflow detected. Halt.')
            completed.append(name)
            save('VERIFIED '+name)
        if cfg.get('restoreReceipt'):
            import requests
            def send(method,url,data=None):
                origin='/'.join(cfg['site'].split('/')[:3])
                require(url.startswith(origin+'/sites/'),'Unapproved URL')
                result=requests.request(method,url,headers={'Authorization':'Bearer '+cred.get_token(origin+'/.default').token,
                    'Accept':'application/json;odata=nometadata','Content-Type':'application/octet-stream'},
                    data=data,timeout=60,allow_redirects=False)
                require(result.status_code in (200,201),'SharePoint readback or upload failed')
                return result
            ids=restore_receipt(folder,cfg,send)
            (directory/'receiptItemIds.json').write_text(json.dumps(ids))
            completed.append('receipt')
        save('PROVISIONED. Review roles and inactive flows before data restore.')
    except Exception:
        save('HOLD. Check last attempted operation before any resume.')
        raise
