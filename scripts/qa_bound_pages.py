"""Generate the connector-bound candidate from the hardened private eight-screen copy."""
from pathlib import Path
import shutil, sys, yaml

def call(payload, success):
    return ('If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON('+
            payload+')}).result)},If(Boolean(reply.ok),'+success+';true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false))')

def bind(name,s):
    children=s['Children']
    controls={k:v['Properties'] for child in children for k,v in child.items()}
    if name=='RequestHistory':
        b=controls['btnSendDraft']
        start=b['OnSelect'].index("'TD-QA-PolicyValidation-")
        end=b['OnSelect'].index('.result',start)
        b['OnSelect']=b['OnSelect'][:start]+'TravelDeskQA.Execute({command:JSON({op:"submit",id:Lower(Text(q.\'Travel Request\'))})})'+b['OnSelect'][end:]
        b['OnSelect']=b['OnSelect'].replace('"Submission not confirmed. Check the saved draft and policy."','Coalesce(Text(reply.reason),"Check route and policy before retrying.")')
        return
    if name not in ('ManagerApproval','FinanceApproval','AuditHistory','PolicyAdministration'):return
    policy=name=='PolicyAdministration'
    gallery='gal'+name+'Items'
    g=controls[gallery]
    collection='col'+name
    guard=g['Visible'][1:].split(' And (')[0]
    visible=guard+(' And tdMode="list"' if policy else '')
    mode='If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)'
    def add(k,kind,props,condition=visible):
        values=dict(Visible='='+condition,**props)
        if kind!='Label':
            values.update(TabIndex='=0',DisplayMode='='+mode)
        children.append({k:{'Control':{'Label':'Label@2.5.1','btn':'Classic/Button@2.2.0','input':'Classic/TextInput@2.3.2'}[kind],'Properties':values}})
    def button(k,title,on,x,y,width,condition=visible):
        add('btn'+k,'btn',dict(Text='="'+title+'"',AccessibleLabel='="'+title+'"',OnSelect='=If('+condition+','+on+')',
             Width='='+width,Height='=44',X='='+x,Y='='+y,Size='=12'),condition)
    if policy:children[:]=[v for v in children if next(iter(v)) in list(controls)[:4]]
    op='policies' if policy else 'audit' if name=='AuditHistory' else 'inbox'
    reload='Clear('+collection+');'+call('{op:"'+op+'"}','ClearCollect('+collection+',ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}))')
    s['Properties']['OnVisible']='=If('+guard+','+('Set(tdMode,"list");' if policy else '')+reload+',Notify("Access denied.",NotificationType.Error))'
    s['Properties']['OnHidden']='=Clear('+collection+')'
    title=controls['lbl'+name+'Title']
    title.update(Width='=App.Width-130',Size='=14',Text='=If(tdBusy,"Loading…",IsEmpty('+collection+'),"No rows",'+title['Text'][1:]+')')
    button(name+'Refresh','Reload',reload,'App.Width-104','58','94')
    g.update(Items='=If('+visible+','+collection+',Blank())',Visible='='+visible,Height='=Max(90,App.Height-220)' if policy else '=Max(90,App.Height-174)',Y='=104',DelayItemLoading='=true',AccessibleLabel='="'+name+' results"')
    gallery_node=next(v[gallery] for v in children if gallery in v)
    for i,child in enumerate(gallery_node['Children']):
        p=child[next(iter(child))]['Properties']
        p['Text']='=ThisItem.'+('heading' if i==0 else 'summary')
        p['Tooltip']=p['Text']
        p['OnSelect']='=Select(Parent)'
    selected=gallery+'.Selected'
    if op=='inbox':
        b=controls['btnOpen'+name.replace('Approval','')+'Approvals']
        b['OnSelect']='=If('+guard+','+call('{op:"open",id:'+selected+'.rid,approval:'+selected+'.aid}','Launch(Text(reply.url))')+')'
        b['DisplayMode']='=If(tdBusy Or IsBlank('+selected+'.rid),DisplayMode.Disabled,DisplayMode.Edit)'
        return
    if not policy:return
    half='(App.Width-30)/2'
    right='(App.Width+10)/2'
    fields=[('Name','Policy name','Text(tdEdit.name)'),('Cap','Cap in cents','Text(tdEdit.cap)'),
            ('Threshold','Approval threshold in cents','Text(tdEdit.threshold)'),('Hotel','Hotel cap in cents','Text(tdEdit.hotelCap)'),
            ('Start','From YYYY-MM-DD','Text(tdEdit.from)'),('End','Until YYYY-MM-DD or blank','Text(tdEdit.until)')]
    route=[('Employee','Employee row GUID','Text(tdRoute.id)'),('Object','Employee Entra GUID','Text(tdRoute.employeeOid)'),
           ('Manager','Manager row GUID','Text(tdRoute.manager)'),('Finance','Finance Entra GUID','Text(tdRoute.financeOid)'),
           ('Request','Pending request GUID for recovery','""')]
    def inputs(items,view):
        resets=''
        for i,(key,label,default) in enumerate(items):
            y=str(102+(i%2)*66)
            panel=view+' And tdPanel='+str(i//2)
            add('lblQA'+key,'Label',dict(X='=10',Y='='+y,Width='=App.Width-20',Height='=22',Text='="'+label+'"',Size='=11'),panel)
            add('txtQA'+key,'input',dict(X='=10',Y='='+str(int(y)+22),Width='=App.Width-20',Height='=44',
                Default='='+default,AccessibleLabel='="'+label+'"',HintText='="'+label+'"',Size='=12'),panel)
            resets+=';Reset(txtQA'+key+')'
        return resets
    edit=guard+' And tdMode="edit"'
    config=guard+' And tdMode="route"'
    cancel=guard+' And tdMode<>"list"'
    reset=inputs(fields,edit)
    routes=inputs(route,config)
    button('QAEdit','Edit',call('{op:"policy",change:{operation:"read",id:'+selected+'.rid}}','Set(tdEdit,reply.policy);Set(tdEnabled,Boolean(reply.policy.active));Set(tdPanel,0);Set(tdMode,"edit")'+reset),'10','App.Height-108',half)
    button('QANew','New','Set(tdEdit,Blank());Set(tdEnabled,false);Set(tdPanel,0);Set(tdMode,"edit")'+reset,right,'App.Height-108',half)
    button('QARoute','Routing','Set(tdRoute,Blank());Set(tdPanel,0);Set(tdMode,"route")'+routes,'10','App.Height-56','App.Width-20')
    button('QALoad','Read mapping',call('{op:"mapping",id:Lower(Trim(txtQAEmployee.Text))}','Set(tdRoute,reply)'+routes),'10','240',half,config+' And tdPanel=0')
    button('QARecover','Recheck pending',call('{op:"recover",id:Lower(Trim(txtQARequest.Text))}','Notify("Check the existing approval history.",NotificationType.Information)'),'10','240',half,config+' And tdPanel=2')
    button('QAEnable','Enable','Set(tdEnabled,!tdEnabled)','10','240',half,edit)
    next(v['btnQAEnable'] for v in children if 'btnQAEnable' in v)['Properties'].update(Text='=If(tdEnabled,"Enabled · disable","Disabled · enable")',AccessibleLabel='=Self.Text')
    patch='{op:"policy",change:{operation:If(IsBlank(Text(tdEdit.id)),"create","update"),id:Text(tdEdit.id),etag:Text(tdEdit.etag),name:Trim(txtQAName.Text),cap:Value(txtQACap.Text),hotelCap:Value(txtQAHotel.Text),threshold:Value(txtQAThreshold.Text),active:tdEnabled,from:Trim(txtQAStart.Text),until:If(IsBlank(Trim(txtQAEnd.Text)),Blank(),Trim(txtQAEnd.Text))}}'
    valid=' And '.join('IsMatch(txtQA'+k+'.Text,"[0-9]{1,12}")' for k in ('Cap','Hotel','Threshold'))
    done='Notify("Saved. Reload to verify.",NotificationType.Success);Set(tdMode,"list");Clear('+collection+')'
    button('QASave','Save policy','If('+valid+','+call(patch,done)+',Notify("Enter whole cents.",NotificationType.Error))',right,'296',half,edit)
    mapping='{op:"configure",id:Text(tdRoute.id),department:Text(tdRoute.department),etag:Text(tdRoute.etag),deptTag:Text(tdRoute.deptTag),employeeOid:Lower(Trim(txtQAObject.Text)),manager:Lower(Trim(txtQAManager.Text)),financeOid:Lower(Trim(txtQAFinance.Text))}'
    button('QAMap','Save mapping','If(!IsBlank(Text(tdRoute.id)) And Text(tdRoute.id)=Lower(Trim(txtQAEmployee.Text)),'+call(mapping,done)+',Notify("Read mapping first.",NotificationType.Error))',right,'296',half,config)
    button('QANext','Next fields','Set(tdPanel,Mod(tdPanel+1,3))',right,'240',half,cancel)
    button('QACancel','Cancel','Set(tdMode,"list");Set(tdEdit,Blank());Set(tdRoute,Blank())','10','296',half,cancel)

def build(src,out):
    src,out=Path(src).resolve(),Path(out).resolve()
    if src in (out,*out.parents) or any((f/'.git').exists() for f in (out,*out.parents)):raise ValueError('Private copy required')
    shutil.copytree(src,out)
    for name in ('RequestHistory','ManagerApproval','FinanceApproval','PolicyAdministration','AuditHistory'):
        p=out/'Src'/(name+'.pa.yaml')
        app=yaml.safe_load(p.read_bytes())
        bind(name,app['Screens'][name])
        p.write_text(yaml.safe_dump(app,width=100000,sort_keys=False,allow_unicode=True),encoding='utf8')
    clean(out)

def clean(out):
    import json,zipfile
    def visit(node):
        if isinstance(node,dict):
            kind=node.get('Control','')
            if kind.startswith('Classic/Button@'):
                props=node['Properties']
                props.pop('AccessibleLabel',None)
                props['Tooltip']=props['Text']
                props['TabIndex']='=0'
            if kind.startswith('Gallery@'):node['Properties']['TabIndex']='=0'
            for v in node.values():visit(v)
        elif isinstance(node,list):
            for v in node:visit(v)
    combined=''
    for p in (out/'Src').glob('*.pa.yaml'):
        if p.name.startswith('_'):continue
        data=yaml.safe_load(p.read_bytes())
        visit(data)
        combined+=str(data)
        p.write_text(yaml.safe_dump(data,width=100000,sort_keys=False,allow_unicode=True),encoding='utf8')
    remove={'Documents','Approval Records','Audit Logs'}
    if any(k in combined for k in remove):raise ValueError('Binding still used')
    path=out/'business.msapr'
    with zipfile.ZipFile(path) as z:files={k:z.read(k) for k in z.namelist()}
    for name in ['Properties','References/DataSources','References/QualifiedValues']:
        k='msapp/'+name+'.json'
        obj=json.loads(files[k])
        if name=='Properties':
            refs=json.loads(obj['LocalConnectionReferences'])
            obj['LocalConnectionReferences']=json.dumps({a:b for a,b in refs.items() if b['dataSources']!=['Documents']})
            db=json.loads(obj['LocalDatabaseReferences'])
            for conn in db.values():
                for old in remove:conn['dataSources'].pop(old,None)
            obj['LocalDatabaseReferences']=json.dumps(db)
        elif name.endswith('DataSources'):
            obj['DataSources']=[r for r in obj['DataSources'] if r['Name'] not in remove and not
                any(t in r['Name'] for t in ('td_approvalrecord','td_auditlog','td_severity_options','td_decision_options','td_stage_options'))]
        else:obj['QualifiedValues']=[v for v in obj['QualifiedValues'] if v['Namespace'].split(' (')[0] not in remove]
        files[k]=json.dumps(obj).encode()
    with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
        for k,data in files.items():z.writestr(k,data)
if __name__=='__main__':build(*sys.argv[1:])
