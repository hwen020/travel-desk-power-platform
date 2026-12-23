"""Prepare an isolated Business QA Studio candidate using a private native unpack."""
import sys,shutil
from pathlib import Path
import yaml


def build(source,target,mode="verified"):
    if mode not in ("verified","candidate"):
        raise ValueError("Unknown QA layout")
    src=Path(source)
    dst=Path(target).resolve()
    if Path(__file__).resolve().parents[1] in (dst,*dst.parents):
        raise ValueError('Private folder required')
    if not (src/'business.msapr').is_file():
        raise ValueError('Expected Business QA download')
    shutil.copytree(src,dst)
    def load(screen):
        path=dst/'Src'/(screen+'.pa.yaml')
        data=yaml.safe_load(path.read_text(encoding='utf-8-sig'))
        body=data['Screens'][screen]
        def index(children):
            for item in children:
                for name,value in item.items():
                    controls[name]=value['Properties']
                    index(value.get('Children',[]))
        controls={}
        index(body['Children'])
        def save():
            path.write_text(yaml.safe_dump(data,sort_keys=False,allow_unicode=True,width=100000),encoding='utf8')
        return body['Properties'],controls,save
    compact='App.Height<540'
    def layout(control,**props):
        for k,v in props.items():
            control[k]='=If('+compact+','+str(v)+','+control.get(k,'=0')[1:]+')'
    page,c,save=load('NewTravelRequest')
    for name in ("txtDestination","txtPurpose"):
        c[name]["Default"]='=""'
    for field in ("dtStart","dtEnd"):
        c[field]["Format"]='="yyyy-mm-dd"'
    if mode=="candidate":
        for name in ("txtDestination","txtPurpose","txtAmount"):
            c[name]["AccessibleLabel"]=c[name]["HintText"]
        c['dtStart']['AccessibleLabel']='="Departure date"'
        c['dtEnd']['AccessibleLabel']='="Return date"'
    layout(c['txtDestination'],Y=80)
    layout(c['txtPurpose'],Y=126,Height=46)
    layout(c['txtAmount'],Y=178,Width='App.Width-40')
    layout(c['dtStart'],Y=224,Width='(App.Width-52)/2')
    layout(c['dtEnd'],Y=224,X='dtStart.X+dtStart.Width+12',Width='dtStart.Width')
    layout(c['btnSubmit'],Y=274)
    c['btnSubmit']['OnSelect']=c['btnSubmit']['OnSelect'].replace('"TD-"&Left','"TD-QA-PAGES-"&Left')
    key='24),Employee:varCurrentEmployee'
    if c['btnSubmit']['OnSelect'].count(key)!=1:
        raise ValueError('Unexpected request number formula')
    c['btnSubmit']['OnSelect']=c['btnSubmit']['OnSelect'].replace(key,'18),Employee:varCurrentEmployee')
    assert 'TD-QA-PAGES-' in c['btnSubmit']['OnSelect']
    save()
    page,c,save=load('ExpenseItems')
    c['dpExpenseDate']['Format']='="yyyy-mm-dd"'
    if mode=="candidate":
        c['dpExpenseDate']['AccessibleLabel']='="Expense date"'

        for name in ('txtExpenseDescription','txtExpenseAmount','txtReceiptReference'):
            c[name]['AccessibleLabel']=c[name]['HintText']
        c['galExpenseItemsItems']['AccessibleLabel']='="Expenses for the selected request"'
    layout(c['lblHeaderExpenseItems'],Height=50)
    layout(c['btnHomeExpenseItems'],Y=3)
    layout(c['lblExpenseItemsTitle'],Y=51,Height=30)
    c['lblExpenseItemsTitle']['Text']='=If(App.Height<540,"…"&Right(varExpenseRequest.\'Request Number\',8),'+c['lblExpenseItemsTitle']['Text'][1:]+')'
    layout(c['lblExpenseTotal'],Y=51,Height=30)
    layout(c['galExpenseItemsItems'],Height='Max(62,App.Height-287)',Y=84,TemplateSize=62)
    layout(c['lblExpenseItemsItem'],Y=0)
    c['lblExpenseItemsItem']['Height']='=If(App.Height<540,29,40)'
    layout(c['lblExpenseItemsStatus'],Y=29,Height=28)
    real="""Set(varBusinessParent,Blank());If(!IsBlank(varExpenseRequest) And varExpenseRequest.'Submission Version'=0 And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,IfError(With({r:ParseJSON('TD-QA-PolicyValidation-20261219'.Run("business-total|" & Text(varExpenseRequest.'Travel Request')).result)},If(Boolean(r.passed) And Text(r.requestId)=Text(varExpenseRequest.'Travel Request'),Set(varBusinessSum,Value(Text(r.total)));Set(varBusinessParent,Text(r.requestId)))),Set(varBusinessParent,Blank())))"""
    page['OnVisible']+=';'+real
    btn=c['btnExpense']
    assert btn['OnSelect'].count("Refresh('Expense Items')")==1
    btn['OnSelect']=btn['OnSelect'].replace("Refresh('Expense Items')","Refresh('Expense Items');"+real)
    c['lblExpenseTotal']['Text']='''=If(!IsBlank(varBusinessParent) And varBusinessParent=Text(varExpenseRequest.'Travel Request'),"Total $"&Text(varBusinessSum,"[$-en-US]0.00"),"Total unavailable")'''
    save()


if __name__=='__main__':
    build(*sys.argv[1:])
