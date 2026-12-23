"""Offline Travel Desk archive index, relationship replay, and immutable file checks."""
from pathlib import Path
import collections, hashlib, json, re, sqlite3, sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile
from uuid import UUID

TABLES=tuple('td_'+s for s in 'department employee travelpolicy travelrequest expenseitem approvalrecord auditlog'.split())
SOLUTIONS=tuple('TravelDesk'+s for s in 'PowerPlatform CompactQA IsolatedQA PagesQA QAAutoRecovery QABooleanRepair QALowApproval QAPersonalMail QAPolicyRuntime QARecovery QASecurityPilot'.split())
APPS=('Travel Desk','Travel Desk Compact QA','Travel Desk Integrated QA','Travel Desk Studio QA 20261213','Travel Desk Business QA','Travel Desk Pages QA')

def require(condition, message):
    if not condition: raise ValueError(message)

def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def write(p,obj):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(obj,indent=2,ensure_ascii=False,sort_keys=True)+'\n',encoding='utf8')

def records(folder):
    with ZipFile(folder/'data/synthetic.zip') as z:
        require(z.testzip() is None,'Invalid export CRC')
        schema=ET.fromstring(z.read('data_schema.xml'))
        data=ET.fromstring(z.read('data.xml'))
    spec={t.get('name'):{f.get('name'):dict(f.attrib) for f in t.find('fields')} for t in schema}
    require(set(spec)==set(TABLES) and sum(map(len,spec.values()))==66,'Unexpected field set')
    require(len(data)==7 and {e.get('name') for e in data}==set(TABLES),'Unexpected data scope')
    rows={t:{} for t in TABLES}
    for entity in data:
        t=entity.get('name')
        for row in entity.findall('./records/record'):
            key=str(UUID(row.get('id')))
            fields={f.get('name'):f.get('value') for f in row}
            require(len(fields)==len(row) and fields.keys()<=spec[t].keys(),'Unknown or repeated field')
            require(key not in rows[t] and fields[t+'id'].lower()==key,'Repeated or inconsistent primary key')
            for f in row:
                kind=spec[t][f.get('name')]
                if kind['type']=='entityreference':
                    require(f.get('lookupentity')==kind['lookupType'] and kind['lookupType'] in TABLES,'Foreign lookup')
            rows[t][key]=fields
    return spec,rows

def replay(spec,rows):
    db=sqlite3.connect(':memory:')
    db.executescript('PRAGMA foreign_keys=ON; CREATE TABLE r(t,k,payload,PRIMARY KEY(t,k)); CREATE TABLE links(t,k,f,pt,pk,PRIMARY KEY(t,k,f),FOREIGN KEY(t,k) REFERENCES r(t,k),FOREIGN KEY(pt,pk) REFERENCES r(t,k));')
    for t,group in rows.items():
        db.executemany('INSERT INTO r VALUES(?,?,?)',[(t,k,json.dumps(v,sort_keys=True)) for k,v in group.items()])
    links=[]
    for t,k,payload in db.execute('SELECT * FROM r'):
        data=json.loads(payload)
        require(data==rows[t][k],'Field round trip failed')
        for f,v in data.items():
            if spec[t][f]['type']=='entityreference':
                links.append((t,k,f,spec[t][f]['lookupType'],str(UUID(v))))
    db.executemany('INSERT INTO links VALUES(?,?,?,?,?)',links)
    require(not db.execute('PRAGMA foreign_key_check').fetchall(),'Lookup error')
    db.close()
    return sorted(links)

def index(folder):
    spec,rows=records(folder)
    links=replay(spec,rows)
    totals={t:len(rows[t]) for t in TABLES}
    counts=folder/'data/creator-counts.txt'
    require({t:int(c) for t,c in (l.split() for l in counts.read_text(encoding='utf-8-sig').splitlines())}==totals,'Scoped count drift')
    write(folder/'index/lookups.json',links)
    write(folder/'index/schema.json',spec)
    apps,solutions,flows,refs,variables={},{},{},{},{}
    for name in APPS:
        app=folder/'apps'/(name+'.msapp')
        with ZipFile(app) as z:
            require(z.testzip() is None and json.loads(z.read('Properties.json').decode('utf-8-sig'))['Name']==name,'App mismatch')
        files=list((folder/'app-src'/name/'Src').glob('*.yaml'))
        require(len(files)>=4,'Missing unpacked app')
        apps[name]=dict(yaml=len(files),sha256=digest(app))
    for name in SOLUTIONS:
        settings=json.loads((folder/'settings'/(name+'.json')).read_bytes())
        require('EnvironmentVariables' in settings and 'ConnectionReferences' in settings,'Incomplete settings')
        path=folder/'solutions'/(name+'.zip')
        with ZipFile(path) as z:
            require(z.testzip() is None,'Solution CRC failure')
            s=ET.fromstring(z.read('solution.xml')).find('SolutionManifest')
            require(s.findtext('UniqueName')==name,'Wrong solution')
            c=ET.fromstring(z.read('customizations.xml'))
            require((folder/'unpacked'/name/'Other/Solution.xml').is_file(),'Missing PAC readback')
            solutions[name]=dict(version=s.findtext('Version'),sha256=digest(path),entities=len(c.findall('Entities/Entity')),roles=len(c.findall('Roles/Role')),relationships=len(c.findall('EntityRelationships/EntityRelationship')))
            for ref in c.findall('connectionreferences/connectionreference'):
                logical=ref.get('connectionreferencelogicalname')
                connector=ref.findtext('connectorid')
                require(refs.setdefault(logical,connector)==connector,'Conflicting connector')
            for key in z.namelist():
                if key.endswith('/environmentvariabledefinition.xml'):
                    logical=key.split('/')[-2]
                    variables[logical]=dict(definition=key,solution=name,values=key.replace('definition.xml','values.json') in z.namelist())
            for flow in c.findall('Workflows/Workflow'):
                title=flow.get('Name')
                require(re.fullmatch('TD-[a-zA-Z0-9-]+',title),'Unexpected flow')
                body=json.loads(z.read(flow.findtext('JsonFileName').lstrip('/')).decode('utf-8-sig'))
                require('actions' in body['properties']['definition'],'Missing actions')
                identity=flow.get('WorkflowId')
                key=hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()
                prev=flows.setdefault(title,dict(id=identity,hash=key,state=flow.findtext('StateCode'),containers=[]))
                require((prev['id'],prev['hash'])==(identity,key),'Conflicting flow versions')
                prev['containers'].append(name)
                write(folder/'flow-definitions'/(title+'.json'),body)
    require(len(refs)==9 and len(flows)==6 and len(variables)==4 and sum(s['roles'] for s in solutions.values())==8,'Missing components')
    write(folder/'index/references.json',refs)
    write(folder/'index/variables.json',variables)
    receipt,=[v for v in rows['td_expenseitem'].values() if v.get('td_sharepointitemid')]
    source=folder/'sharepoint/TravelDesk-QA-EXP-R1-EDIT-SYNTHETIC.txt'
    require(digest(source)=='8a10ac22573561bca732c1ae76ec37cc5e4d3c9d53a0b780de2fc0b3411a619c','Receipt hash')
    require(source.read_text()==(folder/'sharepoint/preview-lf.txt').read_text(),'Receipt text')
    require(receipt['td_sharepointitemid']=='1' and receipt['td_travelrequestid'] in rows['td_travelrequest'],'Receipt lookup')
    write(folder/'index/receipt.json',dict(file=source.name,sha256=digest(source),item=1,expense=receipt['td_expenseitemid'],request=receipt['td_travelrequestid'],label=receipt.get('td_receiptreference')))
    duplicate=collections.Counter(v['td_name'] for v in rows['td_auditlog'].values())
    result=dict(rows=totals,links=len(links),apps=apps,solutions=solutions,flows=flows,variables=len(variables),references=len(refs),reusedAuditNames=sum(v>1 for v in duplicate.values()))
    write(folder/'index/coverage.json',result)
    print(len(apps),'apps,',len(solutions),'solutions,',len(flows),'flows,',len(refs),'references,',sum(totals.values()),'records,',len(links),'lookups')

def files(folder):
    result={}
    for p in folder.rglob('*'):
        require(not p.is_symlink() and p.resolve().is_relative_to(folder),'Link in archive')
        if p.is_file() and p!=folder/'manifest.json':result[p.relative_to(folder).as_posix()]=digest(p)
    return result

def verify(folder):
    inventory=json.loads((folder/'manifest.json').read_bytes())
    require(files(folder)==inventory,'Missing, unexpected or modified file')
    print(len(inventory),'file hashes verified')

if __name__=='__main__':
    cmd,base=sys.argv[1:]
    root=Path(base).resolve()
    require(root.is_dir() and not any((x/'.git').exists() for x in (root,*root.parents)),'Private directory required')
    if cmd=='index':require(not (root/'manifest.json').exists(),'Already sealed')
    if cmd=='index':index(root)
    elif cmd=='seal':
        require((root/'index/coverage.json').exists() and not (root/'manifest.json').exists(),'Missing index or already sealed')
        write(root/'manifest.json',files(root));verify(root)
    elif cmd=='verify':verify(root)
    else:raise SystemExit('index | seal | verify <private folder>')
