"""Upgrade only the verified single-draft QA service. No share or directory changes."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,re,sys,runpy
from uuid import UUID
from datetime import datetime

def build(source,owner,department,cutoff,dest):
    if any(str(UUID(k))!=k or not UUID(k).int for k in (owner,department)) or owner==department:
        raise ValueError('Need distinct verified user and QA department')
    datetime.strptime(cutoff,'%Y-%m-%dT%H:%M:%SZ')
    if cutoff<'2026-12-22T19:58:26Z':raise ValueError('Cannot include old drafts')
    read=runpy.run_path(str(Path(__file__).with_name('qa-player-submit.py')))['read']
    files,k,doc,a=read(source,'1.0.0.18')
    old,=set(re.findall(r'([a-f0-9-]{36})\|submit',str(a)))
    command="equals(triggerBody()?['text'],'"+old+"|submit')"
    text="triggerBody()?['text']"
    rid="first(split("+text+",'|'))"
    stripped="toLower("+rid+")"
    for char in '0123456789abcdef-':
        stripped="replace("+stripped+",'"+char+"','')"
    valid=("and(equals(length("+text+"),43),endsWith("+text+",'|submit'),equals(length("+rid+"),36),"
           "equals(length(replace("+rid+",'-','')),32),empty("+stripped+"))")
    exact=a['Validate']['actions']['Exact_request']
    sub=a['Submit_if_requested']
    canonical="body('Read_request')?['td_travelrequestid']"
    request=exact['actions']['Read_request']['inputs']['parameters']
    request['$select']+=',td_travelrequestid,createdon,_createdby_value'
    gate=exact['actions']['Request_valid']
    match,=re.findall(r"equals\(body\('Read_request'\)\?\['td_name'\],'TD-QA-PAGES-[a-f0-9]{18}'\)",gate['expression'])
    scoped=("equals("+canonical+",toLower("+rid+")),startsWith(body('Read_request')?['td_name'],'TD-QA-PAGES-'),"
            "equals(length(body('Read_request')?['td_name']),30),greaterOrEquals(body('Read_request')?['createdon'],'"+cutoff+"'),"
            "equals(body('Read_request')?['_createdby_value'],'"+owner+"'),equals(body('Read_request')?['_td_departmentid_value'],'"+department+"')")
    gate['expression']=gate['expression'].replace(match,scoped)
    for node in (exact,sub):
        assert command in node['expression'] and 'x-ms-user-email' in node['expression']
        node['expression']=node['expression'].replace(command,valid)
    result=a['Respond']['inputs']['body']
    result['result']=result['result'].replace(command,valid)
    def bind(item):
        if isinstance(item,dict):return {n:bind(v) for n,v in item.items()}
        if isinstance(item,list):return [bind(t) for t in item]
        if isinstance(item,str):
            if item==old:return '@'+canonical
            return item.replace(old,'@{'+canonical+'}').replace(rid,canonical)
        return item
    gate['actions']=bind(gate['actions'])
    sub['actions']=bind(sub['actions'])
    assert old not in str(a) and rid not in str(gate['actions']) and rid not in str(sub['actions'])
    assert all(s in gate['expression'] for s in ('td_submissionversion','_td_employeeid_value','td_status','_createdby_value','createdon'))
    files[k]=json.dumps(doc).encode()
    files['solution.xml']=files['solution.xml'].replace(b'<Version>1.0.0.18</Version>',b'<Version>1.0.0.19</Version>')
    with ZipFile(dest,'x',ZIP_DEFLATED) as z:
        for name,data in files.items():z.writestr(name,data)

if __name__=='__main__':build(*sys.argv[1:])
