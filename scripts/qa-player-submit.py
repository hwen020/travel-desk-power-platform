"""Build the temporary, single-draft Player submit window from private QA exports."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys,json,re
from uuid import UUID

def read(path,version):
    with ZipFile(path) as z:
        files={k:z.read(k) for k in z.namelist()}
    xml=files['solution.xml']
    if b'<UniqueName>TravelDeskQAPolicyRuntime</UniqueName>' not in xml or ('<Version>'+version+'</Version>').encode() not in xml:
        raise ValueError('Unexpected QA export')
    k,=[k for k in files if k.startswith('Workflows/')]
    doc=json.loads(files[k].decode('utf-8-sig'))
    ref,=doc['properties']['connectionReferences'].values()
    if not k.startswith('Workflows/TD-QA-PolicyValidation-') or ref['impersonation']['source']!='invoker':
        raise ValueError('Caller binding required')
    return files,k,doc,doc['properties']['definition']['actions']

def build(old,base,draft,number,out):
    if str(UUID(draft))!=draft or UUID(draft).int==0 or not re.fullmatch('TD-QA-PAGES-[a-f0-9]{18}',number):
        raise ValueError('Fresh Player draft required')
    _,key,_,prior=read(old,'1.0.0.14')
    files,k,doc,a=read(base,'1.0.0.17')
    if k!=key or draft in str(prior) or draft in str(a) or 'Submit_if_requested' in a:
        raise ValueError('Invalid scope')
    b=a['Validate']['actions']
    bound=b['Boundary_authorized']
    caller=bound['expression'].partition(',or(equals(triggerBody()')[0][len('@or(and('):]
    if not re.fullmatch(r"equals\(toLower\(coalesce\(triggerOutputs\(\)\?\['headers'\]\?\['x-ms-user-email'\],''\)\),'[^']+'\)",caller):
        raise ValueError('Missing caller')
    employee,=re.findall(r"_td_employeeid_value'\],'([a-f0-9-]{36})'",bound['actions']['Boundary_valid_parent']['expression'])
    command="equals(triggerBody()?['text'],'"+draft+"|submit')"
    exact=b['Exact_request']
    exact['expression']='@and('+caller+','+command+')'
    valid=exact['actions']['Request_valid']
    test="startsWith(body('Read_request')?['td_name'],'TD-QA-EMP-')"
    if test not in valid['expression']: raise ValueError('Unexpected guard')
    valid['expression']=valid['expression'].replace(test,"equals(body('Read_request')?['td_name'],'"+number+"'),equals(body('Read_request')?['_td_employeeid_value'],'"+employee+"')")
    employee_check=valid['actions']['Employee_valid']
    valid['actions']['Read_employee']['inputs']['parameters']['$select']+=',td_role'
    employee_check['expression']="@and(equals(body('Read_employee')?['td_role'],'Employee'),"+employee_check['expression'][1:]+")"
    sub=a['Submit_if_requested']=prior['Submit_if_requested']
    sub['expression']="@and("+caller+","+command+",equals(actions('Validate')?['status'],'Succeeded'),equals(variables('decision')?['passed'],true))"
    steps=sub['actions']
    del steps['Budget_race_window']
    steps['Read_budget_before_submit']['runAfter']={'Read_before_submit':['Succeeded']}
    guard=steps['Still_current']
    guard['expression']="@and(not(empty(body('Read_request')?['@odata.etag'])),equals(body('Read_request')?['@odata.etag'],body('Read_before_submit')?['@odata.etag']),"+guard['expression'][1:]+")"
    # Fixed server-side target for both claim and write, never a client-supplied key.
    rid="first(split(triggerBody()?['text'],'|'))"
    def bind(x):
        if isinstance(x,str):return x.replace('@{'+rid+'}',draft).replace('@'+rid,draft).replace(rid,"'"+draft+"'")
        if isinstance(x,list):return [bind(t) for t in x]
        if isinstance(x,dict):return {k:bind(v) for k,v in x.items()}
        return x
    sub['actions']=bind(steps)
    result=prior['Respond']['inputs']['body']['result']
    _,sep,end=result.partition(",if(equals(actions('Submit_if_requested')")
    if not sep:raise ValueError('Unknown response')
    a['Respond']=prior['Respond']
    a['Respond']['inputs']['body']['result']='@string(if('+command+sep+end
    files[k]=json.dumps(doc).encode()
    files['solution.xml']=files['solution.xml'].replace(b'<Version>1.0.0.17</Version>',b'<Version>1.0.0.18</Version>')
    write=sub['actions']['Still_current']['actions']
    if write['Submit_request']['inputs']['parameters']['recordId']!=draft or write['Save_policy_snapshot']['inputs']['parameters']['item/td_auditlogid']!=draft:
        raise ValueError('Claim or update mismatch')
    with ZipFile(out,'x',ZIP_DEFLATED) as z:
        for name,data in files.items():z.writestr(name,data)

if __name__=='__main__':build(*sys.argv[1:])
