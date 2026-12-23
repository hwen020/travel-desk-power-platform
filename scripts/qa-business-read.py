from pathlib import Path
from uuid import UUID
from zipfile import ZipFile,ZIP_DEFLATED
import json,sys,re


def build(source,employee,request,number,dest):
    """Retire the submission window. Reuse the authenticated server aggregate in Business QA."""
    if not all(str(UUID(k))==k for k in [employee,request]) or not re.fullmatch('TD-[a-f0-9]{24}',number):
        raise ValueError('Expected a verified QA draft')
    with ZipFile(source) as z:
        files={k:z.read(k) for k in z.namelist()}
    n,=[k for k in files if k.startswith('Workflows/')]
    xml=files['solution.xml']
    if not n.startswith('Workflows/TD-QA-PolicyValidation-') or b'<UniqueName>TravelDeskQAPolicyRuntime</UniqueName>' not in xml or b'<Version>1.0.0.14</Version>' not in xml:
        raise ValueError('Wrong QA solution')
    obj=json.loads(files[n].decode('utf-8-sig'))
    prop=obj['properties']
    ref,=prop['connectionReferences'].values()
    assert ref['impersonation']['source']=='invoker'
    steps=prop['definition']['actions']
    del steps['Submit_if_requested']
    steps['Respond']['runAfter']={'Validate':['Succeeded','Failed','TimedOut','Skipped']}
    steps['Respond']['inputs']['body']['result']="""@string(if(equals(actions('Validate')?['status'],'Succeeded'),variables('decision'),json('{"passed":false,"reason":"Validation failed"}')))"""
    checks=steps['Validate']['actions']
    exact=checks['Exact_request']
    # Preserve validation on the scoped cohort, never allow a submission suffix.
    exact['expression']="@and(not(contains(triggerBody()?['text'],'|')),"+exact['expression'][1:]+")"
    agg=checks['Boundary_authorized']
    prior=agg['expression']
    caller,sep,_=prior.partition(',or(equals(triggerBody()')
    assert sep and 'x-ms-user-email' in caller
    text="triggerBody()?['text']"
    rid="last(split("+text+",'|'))"
    test="and(startsWith("+text+",'business-total|'),equals(length(split("+text+",'|')),2),equals(length("+rid+"),36))"
    agg['expression']="@or("+prior[1:]+","+caller[1:]+","+test+"))"
    parent=agg['actions']['Boundary_parent']['inputs']
    parent['parameters']['$select']+=',_td_employeeid_value'
    row="body('Boundary_parent')"
    old="startsWith("+row+"?['td_name'],'TD-QA-EXP-')"
    scoped="and("+test+",equals("+row+"?['_td_employeeid_value'],'"+employee+"'),or(and(equals("+rid+",'"+request+"'),equals("+row+"?['td_name'],'"+number+"')),startsWith("+row+"?['td_name'],'TD-QA-PAGES-')))"
    valid=agg['actions']['Boundary_valid_parent']
    assert old in valid['expression']
    valid['expression']=valid['expression'].replace(old,"or(and(startsWith("+text+",'expense-total|'),"+old+"),"+scoped+")")
    # Interpolate only the canonical UUID returned by Dataverse, never an input string.
    parent['parameters']['$select']+=',td_travelrequestid'
    def canonicalize(x):
        if isinstance(x,dict):
            return {k:canonicalize(v) for k,v in x.items()}
        if isinstance(x,list):
            return [canonicalize(v) for v in x]
        if isinstance(x,str):
            return x.replace(rid,row+"?['td_travelrequestid']")
        return x
    valid['actions']=canonicalize(valid['actions'])
    if ',@' in agg['expression']:
        raise ValueError('Nested expression prefix')
    files[n]=json.dumps(obj).encode()
    assert all(op in ('ListRecords','GetItem') for op in re.findall(r'"operationId": "([^"]+)"',files[n].decode()))
    files['solution.xml']=xml.replace(b'<Version>1.0.0.14</Version>',b'<Version>1.0.0.17</Version>')
    with ZipFile(dest,'x',ZIP_DEFLATED) as z:
        for key,v in files.items():
            z.writestr(key,v)


if __name__=='__main__':
    build(*sys.argv[1:])
