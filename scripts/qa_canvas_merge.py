"""Local PAC reconstruction. Studio and an authenticated service are separate gates."""
import argparse
from pathlib import Path
import shutil, json, zipfile
import yaml

PAGES = 'EmployeeDashboard NewTravelRequest RequestHistory ExpenseItems ManagerApproval FinanceApproval PolicyAdministration AuditHistory'.split()
TYPES={'Label':'label','Classic/TextInput':'text','Classic/Button':'button'}
RETIRED={'btnPolicyEdit','btnSavePolicy','txtCap','txtThreshold','btnCancelPolicy'}

def load(page, raw):
    doc=yaml.safe_load(raw)
    return doc['App'] if page=='App' else doc['Screens'][page]

def declarations(nodes):
    return {k.split(' As ')[0]:k for k in nodes if ' As ' in k}

def children(s):
    return {k:v for item in s.get('Children',[]) for k,v in item.items()}

def project(node, target, page, report):
    target.update(node.get('Properties',{}))
    existing=declarations(target)
    items=children(node)
    if page=='App':return
    for name in existing.keys()-items.keys():
        if page!='PolicyAdministration' or name not in RETIRED:
            raise ValueError('Unreviewed removal '+name)
        del target[existing[name]]
        report['retired'].append(name)
    for pos,(name,child) in enumerate(items.items(),1):
        key=existing.get(name)
        if key is None:
            key=name+' As '+TYPES[child['Control'].split('@')[0]]
            report['added'].append(name)
            target[key]={}
        project(child,target[key],page+'/'+name,report)
        target[key]['ZIndex']='='+str(pos)

def dump_fx(items,depth=0):
    # PAC's legacy parser expects plain formulas or literal block scalars.
    result=[]
    left='    '*depth
    for name,value in items.items():
        if isinstance(value,dict):
            result.extend(['',left+json.dumps(name,ensure_ascii=False)+':',dump_fx(value,depth+1)])
        else:
            if not isinstance(value,str) or not value.startswith('='):
                raise ValueError('Unexpected property '+name)
            result.append(left+(json.dumps(name) if name.startswith('#') else name)+': |-')
            result.extend(left+'    '+line for line in value.split('\n'))
    return '\n'.join(result)

def merge(base,src,out):
    if out.exists() or any((x/'.git').exists() for x in (out,*out.parents)):
        raise ValueError('Use a new private directory')
    # Exclude only the retired direct audit projection from the new copy.
    def exclusions(folder,names):
        if Path(folder).name in ('DataSources','TableDefinitions'):
            return {'Audit Logs.json'}
        return set()
    shutil.copytree(base,out,ignore=exclusions)
    path=out/'DataSources/Travel Requests.json'
    records=json.loads(path.read_bytes())
    for row in records:
        mapping=row.get('NativeCDSDataSourceInfoNameMapping',{})
        if mapping.get('td_request_audit')=='Audit Logs':
            del mapping['td_request_audit']
    path.write_text(json.dumps(records),encoding='utf8')
    q=out/'Other/References/QualifiedValues.json'
    obj=json.loads(q.read_bytes())
    obj['QualifiedValues']=[r for r in obj['QualifiedValues'] if r['Namespace'].split(' (')[0]!='Audit Logs']
    q.write_text(json.dumps(obj),encoding='utf8')
    report={}
    for name in ['App']+PAGES:
        path=out/'Src'/(name+'.fx.yaml')
        raw=(src/(name+'.pa.yaml')).read_bytes()
        node=load(name,raw)
        legacy=yaml.safe_load(path.read_bytes())
        key,=legacy
        report[name]={'added':[],'retired':[]}
        project(node,legacy[key],name,report[name])
        result=dump_fx(legacy).strip()+'\n'
        if yaml.safe_load(result)!=legacy:raise ValueError('Formula serialization '+name)
        path.write_bytes(result.encode())
        (out/'Other/Src'/(name+'.pa.yaml')).write_bytes(raw)
    return report

def verify(app,src):
    with zipfile.ZipFile(app) as z:
        roots=[json.loads(z.read(n))['TopParent'] for n in z.namelist() if n.startswith('Controls/') and n.endswith('.json')]
        if len(roots)!=9:raise ValueError('App plus eight screens required')
        byname={r['Name']:r for r in roots}
        counters={'controls':0,'properties':0,'calls':0}
        issues=[]
        def check(node,raw,name):
            counters['controls']+=1
            props={r['Property']:r.get('InvariantScript','') for r in raw.get('Rules',[])}
            # PAC persists gallery OnSelect on the template, not the gallery container.
            for child in raw.get('Children',[]):
                if child.get('Template',{}).get('Name')=='galleryTemplate':
                    for r in child.get('Rules',[]):
                        if r['Property']=='OnSelect' and 'OnSelect' not in props:
                            props['OnSelect']=r['InvariantScript']
            for prop,value in node.get('Properties',{}).items():
                counters['properties']+=1
                counters['calls']+=value.count('TravelDeskQA.Execute')
                if props.get(prop)!=value[1:]:
                    issues.append([name,prop])
            if name=='App':return
            kids=children(node)
            actual={x['Name']:x for x in raw.get('Children',[]) if not x.get('Template',{}).get('Name')=='galleryTemplate'}
            if set(kids)!=set(actual):issues.append([name,'children',sorted(set(kids)^set(actual))])
            for k in kids.keys()&actual.keys():check(kids[k],actual[k],name+'/'+k)
        for name in ['App']+PAGES:
            file=name+'.pa.yaml'
            node=load(name,(src/file).read_bytes())
            if node!=load(name,z.read('Src/'+file)):issues.append([name,'source'])
            check(node,byname[name],name)
        refs={r['Name'] for r in json.loads(z.read('References/DataSources.json'))['DataSources']}
        return dict(**counters,issues=issues,serviceBound='TravelDeskQA' in refs,legacyFlow=any(x.startswith('TD-QA-PolicyValidation') for x in refs),unused=sorted(refs&{'Approval Records','Documents','Audit Logs'}))

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('mode',choices=['merge','verify','release'])
    cli.add_argument('base',type=Path)
    cli.add_argument('src',type=Path)
    cli.add_argument('out',type=Path,nargs='?')
    args=cli.parse_args()
    if args.mode=='merge':print(json.dumps(merge(args.base,args.src,args.out)))
    else:
        r=verify(args.base,args.src)
        print(json.dumps(r))
        if r['issues'] or not r['legacyFlow'] or r['unused'] or (args.mode=='release' and not r['serviceBound']):
            raise SystemExit(1)
