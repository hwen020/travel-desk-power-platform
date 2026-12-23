"""Harden a private Integrated QA source tree. Requires an isolated approved target before use."""
from pathlib import Path
import sys, shutil, yaml
from uuid import UUID

def generate(src,out,environment):
    src,out=Path(src).resolve(),Path(out).resolve()
    if any((p/'.git').exists() for p in (out,*out.parents)) or src in (out,*out.parents):
        raise ValueError('Separate private destination required')
    if str(UUID(environment))!=environment or not (src/'business.msapr').is_file():
        raise ValueError('Invalid target or source')
    shutil.copytree(src,out)
    pages=set()
    for p in (out/'Src').glob('*.pa.yaml'):
        data=yaml.safe_load(p.read_bytes())
        if p.name=='App.pa.yaml':
            data['App']['Properties']['OnStart']="""=Set(varCurrentRole,"Unassigned");Set(varSending,false);Set(varSaving,false);Set(varActor,Lower(Text(User().EntraObjectId)));Set(varCurrentEmployee,If(!IsBlank(varActor),LookUp(Employees,'Entra Object ID'=varActor)));If(!IsBlank(varCurrentEmployee) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Set(varCurrentRole,Coalesce(varCurrentEmployee.'Application Role',"Unassigned")))"""
        elif data and 'Screens' in data:
            name,=data['Screens']
            pages.add(name)
            s=data['Screens'][name]
            nodes={}
            def visit(children):
                for child in children:
                    k,=child
                    nodes[k]=child[k]['Properties']
                    visit(child[k].get('Children',[]))
            visit(s['Children'])
            role={'ManagerApproval':'Manager','FinanceApproval':'Finance','AuditHistory':'Administrator','PolicyAdministration':'Administrator'}.get(name,'Employee')
            guard='varCurrentRole="'+role+'" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.\'Entra Object ID\')=varActor'
            if name=='ExpenseItems':
                guard+=' And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee'
            if name!='EmployeeDashboard':
                props=s['Properties']
                props['OnVisible']='=If('+guard+','+props.get('OnVisible','=false')[1:]+',Notify("Access denied.",NotificationType.Error))'
                for entry in s['Children']:
                    k,=entry
                    if k.startswith(('btnHome','lblHeader')):continue
                    a=nodes[k]
                    a['Visible']='='+guard+' And ('+a.get('Visible','=true')[1:]+')'
                    if 'Items' in a:a['Items']='=If('+guard+','+a['Items'][1:]+',Blank())'
                    if 'OnSelect' in a:a['OnSelect']='=If('+guard+','+a['OnSelect'][1:]+',Notify("Access denied.",NotificationType.Error))'
            if name in ('ManagerApproval','FinanceApproval'):
                assignment="Employee.Manager.'Entra Object ID'=varActor" if role=='Manager' else "Department.'Finance Approver Object ID'=varActor"
                g=nodes['gal'+name+'Items']
                g['Items']="=If("+guard+",Filter('Travel Requests','Request Status'='Request Status (Travel Requests)'.'Pending "+role+"','Submission Version'>0,Employee.Employee<>varCurrentEmployee.Employee,"+assignment+"),Blank())"
                nodes['btnOpen'+role+'Approvals']['OnSelect']='=If('+guard+',Launch("https://make.powerautomate.com/environments/'+environment+'/approvals/received"))'
                nodes['lbl'+name+'Status']['Text']='="USD " & Text(ThisItem.\'Estimated Amount\',"[$-en-US]0.00","en-US") & " • v" & Text(ThisItem.\'Submission Version\')'
                nodes['lbl'+name+'Item']['Text']="=ThisItem.'Request Number'"
            if name=='NewTravelRequest':
                submit=nodes['btnSubmit']
                submit['DisplayMode']='=If('+guard+' And !varSaving,DisplayMode.Edit,DisplayMode.Disabled)'
                submit['OnSelect']='=If(!varSaving,Set(varSaving,true);IfError('+submit['OnSelect'][1:]+',Notify("Check history before retrying.",NotificationType.Error));Set(varSaving,false))'
            if name=='PolicyAdministration':
                # The deployed validation Flow cannot write policies. Never send edits to that Flow.
                save=nodes['btnSavePolicy']
                save['DisplayMode']='=DisplayMode.Disabled'
                save['Text']='="Read only"'
                save['Tooltip']='="Connect the reviewed policy service before editing"'
                save['OnSelect']='=Notify("Policy service not connected.",NotificationType.Warning)'
                nodes['btnPolicyEdit']['Text']='="Review limits"'
                for k in ('txtCap','txtThreshold'):nodes[k]['DisplayMode']='=DisplayMode.View'
            for k,a in nodes.items():
                if k.startswith('btn'):
                    a['AccessibleLabel']=a['Text']
                    a['TabIndex']='=0'
                    a['Tooltip']=a['Text'] if k!='btnSavePolicy' else a['Tooltip']
                if k.startswith('lblHeader'):a['Size']='=If(App.Width<420,12,If(App.Width<640,14,22))'
                if k.startswith('gal') and name not in ('ExpenseItems',):
                    a['TemplateSize']='=If(App.Width<420,112,82)'
                    a['AccessibleLabel']=nodes['lbl'+name+'Title']['Text']
                    for suffix,y in [('Item',2),('Status',56)]:
                        label=nodes['lbl'+name+suffix]
                        label['Height']='=If(App.Width<420,52,38)'
                        label['Y']='=If(App.Width<420,'+str(y)+','+('2' if suffix=='Item' else '40')+')'
                        label['Tooltip']=label['Text']
        else:continue
        p.write_text(yaml.safe_dump(data,sort_keys=False,allow_unicode=True,width=100000),encoding='utf8')
    if len(pages)!=8:raise ValueError('Missing pages')
    print('Generated eight private screen candidates')
if __name__=='__main__':generate(*sys.argv[1:])
