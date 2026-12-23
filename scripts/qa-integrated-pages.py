"""Generate a private, separate Player candidate. No connection or role provisioning."""
from pathlib import Path
import sys,runpy,yaml
layout=runpy.run_path(str(Path(__file__).with_name('layout-business-qa.py')))['build']
FLOW="'TD-QA-PolicyValidation-20261219'.Run"
ROLES={'ManagerApproval':'Manager','FinanceApproval':'Finance','AuditHistory':'Administrator','PolicyAdministration':'Administrator','RequestHistory':'Employee','NewTravelRequest':'Employee','ExpenseItems':'Employee'}

def build(base,target,env):
    from uuid import UUID
    if str(UUID(env))!=env: raise ValueError('Environment required')
    layout(base,target,'candidate')
    for path in Path(target,'Src').glob('*.pa.yaml'):
        data=yaml.safe_load(path.read_bytes())
        if path.name=='App.pa.yaml':
            app=data['App']['Properties']
            app['OnStart']=app['OnStart'].replace(';Set(varIsMobile,App.Width<640)','')
            path.write_text(yaml.safe_dump(data,sort_keys=False,width=100000),encoding='utf8')
        if not data or 'Screens' not in data:continue
        name,=data['Screens']
        screen=data['Screens'][name]
        controls=screen['Children']
        nodes={}
        def index(items):
            for row in items:
                key,=row
                nodes[key]=row[key]['Properties']
                index(row[key].get('Children',[]))
        index(controls)
        def add(key,kind,**props):
            controls.append({key:{'Control':kind,'Properties':props}})
            nodes[key]=props
        def button(key,text,x,y,width,action,display):
            add(key,'Classic/Button@2.2.0',Text='="'+text+'"',Width=width,Height='=46',X=x,Y=y,OnSelect=action,DisplayMode=display)
        if name in ROLES:
            r=ROLES[name]
            view=screen['Properties']
            action=view.get('OnVisible','=false')[1:]
            view['OnVisible']='=If(varCurrentRole<>"'+r+'",Notify("Access denied.",NotificationType.Error),'+action+')'
        if name=='NewTravelRequest':
            view['OnVisible']='=If(varCurrentRole="Employee",Reset(txtDestination);Reset(txtPurpose);Reset(txtAmount);Reset(dtStart);Reset(dtEnd),Notify("Access denied.",NotificationType.Error))'
        if name=='EmployeeDashboard':
            nodes['btnNew']['OnSelect']='=Navigate(NewTravelRequest, ScreenTransition.Cover)'
            for key,y in [('btnNew',88),('btnHistory',160),('btnManager',88),('btnFinance',88),('btnPolicy',88),('btnAudit',160)]:
                nodes[key].update(X='=20',Y='='+str(y),Height='=56',Width='=Min(330,App.Width-40)')
            for key in ('btnNew','btnHistory'):nodes[key]['Visible']='=varCurrentRole="Employee"'
        if name in ('RequestHistory','ManagerApproval','FinanceApproval','PolicyAdministration','AuditHistory'):
            gallery='gal'+name+'Items'
            g=nodes[gallery]
            nodes['lblHeader'+name]['Height']='=56'
            nodes['btnHome'+name]['Y']='=6'
            nodes['lbl'+name+'Title'].update(Y='=58',Height='=40',Size='=16')
            g.update(Y='=100',Height='=Max(80,App.Height-168)',TemplateSize='=82',AccessibleLabel=nodes['lbl'+name+'Title']['Text'],DelayItemLoading='=true')
            for suffix,y in [('Item',2),('Status',40)]:
                nodes['lbl'+name+suffix].update(Y='='+str(y),Height='=38',Size='=12',OnSelect='=Select(Parent)')
            if name=='RequestHistory':
                g['Items']='=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee),Sort(Filter(\'Travel Requests\',Employee.Employee=varCurrentEmployee.Employee),\'Created On\',SortOrder.Descending),Blank())'
                nodes['btnRequestExpenses'].update(Width='=(App.Width-52)/2',Y='=App.Height-56',Height='=46',Text='="Expenses"')
                check="""varCurrentRole="Employee" And !varSending And !IsBlank(q) And q.Employee.Employee=varCurrentEmployee.Employee And q.'Request Status'='Request Status (Travel Requests)'.Draft And q.'Submission Version'=0 And StartsWith(q.'Request Number',"TD-QA-PAGES-")"""
                mode='=With({q:galRequestHistoryItems.Selected},If('+check+',DisplayMode.Edit,DisplayMode.Disabled))'
                send="""=With({q:galRequestHistoryItems.Selected},If(CHECK,Set(varSending,true);IfError(With({reply:ParseJSON(FLOW(Text(q.'Travel Request')&"|submit").result)},If(Boolean(reply.submitted) And Text(reply.requestId)=Text(q.'Travel Request'),Notify("Submitted for manager review.",NotificationType.Success),Notify("Submission not confirmed. Check the saved draft and policy.",NotificationType.Error))),Notify("Check history before retrying.",NotificationType.Error));Set(varSending,false);Refresh('Travel Requests'),Notify("Select an editable draft.",NotificationType.Error)))"""
                button('btnSendDraft','Submit','=App.Width/2+6','=App.Height-56','=(App.Width-52)/2',send.replace('CHECK',check).replace('FLOW',FLOW),mode)
            if name in ('ManagerApproval','FinanceApproval'):
                role=ROLES[name]
                nodes['btnOpen'+role+'Approvals'].update(OnSelect='=If(varCurrentRole="'+role+'",Launch("https://make.powerautomate.com/environments/'+env+'/approvals/received"))',Text='="Open assigned approvals"',Height='=46')
                g['Items']='=If(varCurrentRole="'+role+'",Filter(\'Travel Requests\',\'Request Status\'=\'Request Status (Travel Requests)\'.\'Pending '+role+"'),Blank())"
            if name=='AuditHistory':
                g['Height']='=App.Height-112'
            if name=='PolicyAdministration':
                screen['Properties']['OnVisible']='=Set(varEditPolicy,Blank())'
                g['Visible']='=IsBlank(varEditPolicy)'
                nodes['lblPolicyAdministrationTitle']['Text']='=If(IsBlank(varEditPolicy),"Travel Policies","Request cap / approval threshold")'
                button('btnPolicyEdit','Edit limits','=20','=App.Height-56','=Min(300,App.Width-40)','=Set(varEditPolicy,galPolicyAdministrationItems.Selected);Reset(txtCap);Reset(txtThreshold)','=If(varCurrentRole="Administrator" And !IsBlank(galPolicyAdministrationItems.Selected),DisplayMode.Edit,DisplayMode.Disabled)')
                nodes['btnPolicyEdit']['Visible']=g['Visible']
                show='=varCurrentRole="Administrator" And !IsBlank(varEditPolicy)'
                for key,label,y in [('txtCap','Request Cap',110),('txtThreshold','Single Approval Threshold',172)]:
                    add(key,'Classic/TextInput@2.3.2',Visible=show,HintText='="'+label+'"',AccessibleLabel='="'+label+'"',Default='=Text(varEditPolicy.\''+label+'\',"[$-en-US]0.00","en-US")',X='=20',Y='='+str(y),Height='=48',Width='=App.Width-40')
                button('btnCancelPolicy','Cancel','=20','=App.Height-56','=(App.Width-52)/2','=Set(varEditPolicy,Blank())','=DisplayMode.Edit')
                save="""=With({cap:IfError(Value(txtCap.Text,"en-US"),Blank()),lim:IfError(Value(txtThreshold.Text,"en-US"),Blank())},If(IsBlank(cap) Or IsBlank(lim) Or cap<=0 Or lim<0 Or lim>cap Or Round(cap,2)<>cap Or Round(lim,2)<>lim,Notify("Check cap and threshold.",NotificationType.Error),IfError(With({reply:ParseJSON(FLOW("policy-limits|"&Text(varEditPolicy.'Travel Policy')&"|"&Text(varEditPolicy.'Modified On',DateTimeFormat.UTC)&"|"&Text(cap*100,"0","en-US")&"|"&Text(lim*100,"0","en-US")).result)},If(Boolean(reply.saved) And Text(reply.policyId)=Text(varEditPolicy.'Travel Policy'),Set(varEditPolicy,Blank());Refresh('Travel Policies');Notify("Limits saved.",NotificationType.Success),Notify("No confirmed save. Reload and verify authorization.",NotificationType.Error))),Notify("Policy service unavailable.",NotificationType.Error))))"""
                button('btnSavePolicy','Save limits','=App.Width/2+6','=App.Height-56','=(App.Width-52)/2',save.replace('FLOW',FLOW),'=If(varCurrentRole="Administrator",DisplayMode.Edit,DisplayMode.Disabled)')
                for k in ('btnSavePolicy','btnCancelPolicy'):nodes[k]['Visible']=show
        for key,props in nodes.items():
            if key.startswith('btn'):props.setdefault('Tooltip',props['Text'])
            if key.startswith('gal'):props['TabIndex']='=0'
            if key.startswith('txt'):props['DelayOutput']='=false'
        path.write_text(yaml.safe_dump(data,sort_keys=False,allow_unicode=True,width=100000),encoding='utf8')

if __name__=='__main__':build(*sys.argv[1:])
