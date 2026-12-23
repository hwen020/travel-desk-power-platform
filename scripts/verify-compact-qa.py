"""Compare approved private downloads with independently generated QA sources."""
from pathlib import Path
from zipfile import ZipFile
import sys,json,hashlib
import yaml

SCREENS={'EmployeeDashboard','NewTravelRequest','RequestHistory','ExpenseItems',
         'ManagerApproval','FinanceApproval','PolicyAdministration','AuditHistory'}
BINDINGS={'Employees','Departments','Travel Policies','Travel Requests','Expense Items','Approval Records','Audit Logs'}


def properties(screen):
    def flatten(children):
        for item in children:
            for name,node in item.items():
                yield name,node['Control'],node.get('Properties',{})
                yield from flatten(node.get('Children',[]))
    return (screen['Properties'],list(flatten(screen['Children'])))


def verify(download, source, mode='compact'):
    app={'compact':'Travel Desk Compact QA','integrated':'Travel Desk Integrated QA'}[mode]
    with ZipFile(download) as z:
        props=json.loads(z.read('Properties.json'))
        if props['Name']!=app or props['DocumentLayoutScaleToFit']:
            raise ValueError('Unexpected app or layout')
        names={Path(k).name[:-8] for k in z.namelist() if k.endswith('.pa.yaml')}
        if names!=SCREENS|{'App','_EditorState'}:
            raise ValueError('Unexpected screens')
        sources=json.loads(z.read('References/DataSources.json'))['DataSources']
        if not BINDINGS.issubset({r['Name'] for r in sources}):
            raise ValueError('Missing binding')
        for name in sorted(SCREENS):
            key='Src/'+name+'.pa.yaml'
            expected=yaml.safe_load((source/key).read_bytes())['Screens'][name]
            actual=yaml.safe_load(z.read(key))['Screens'][name]
            if mode=='integrated':
                # Studio elides these literal defaults on export. Never skip a changed property.
                defaults={('Classic/Button@2.2.0','DisplayMode'):'=DisplayMode.Edit',('Label@2.5.1','Height'):'=40',('Gallery@2.15.0','DelayItemLoading'):'=true',
                          ('Classic/TextInput@2.3.2','DelayOutput'):'=false'}
                for (_,kind,left),(_,_,right) in zip(properties(expected)[1],properties(actual)[1]):
                    for (control,key),literal in defaults.items():
                        if kind==control and left.get(key)==literal and key not in right:
                            del left[key]
            if properties(expected)!=properties(actual):
                raise ValueError('Control or property mismatch on '+name)
        if yaml.safe_load((source/'Src/App.pa.yaml').read_bytes())!=yaml.safe_load(z.read('Src/App.pa.yaml')):
            raise ValueError('App properties changed')
    print(app+', eight screens and App match. Seven named tables present.')
    return hashlib.sha256(download.read_bytes()).hexdigest()


if __name__=='__main__':
    verify(Path(sys.argv[1]),Path(sys.argv[2]),*sys.argv[3:])
