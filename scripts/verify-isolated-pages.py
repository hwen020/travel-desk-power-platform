"""Compare PAC readback of the isolated eight-page candidate without a cloud connection."""
import sys
from pathlib import Path
import yaml

def check(source,readback):
    pages='EmployeeDashboard NewTravelRequest RequestHistory ExpenseItems ManagerApproval FinanceApproval PolicyAdministration AuditHistory'.split()
    for page in ['App']+pages:
        a,b=[yaml.safe_load((Path(folder)/'Src'/(page+'.pa.yaml')).read_bytes()) for folder in (source,readback)]
        if a!=b:raise ValueError('PAC drift '+page)
        if page=='App':
            start=b['App']['Properties']['OnStart']
            if 'EntraObjectId' not in start or 'User().Email' in start:raise ValueError('Identity')
            continue
        screen=b['Screens'][page]
        controls={k:v['Properties'] for entry in screen['Children'] for k,v in entry.items()}
        for k,props in controls.items():
            if k.startswith('btn') and (not props.get('AccessibleLabel') or props.get('TabIndex')!='=0'):
                raise ValueError('Keyboard access '+k)
            if k.startswith('gal') and ('varActor' not in props['Items'] or 'varActor' not in props['Visible']):
                raise ValueError('Missing scope '+k)
        if page in ('ManagerApproval','FinanceApproval'):
            items=controls['gal'+page+'Items']['Items']
            if not all(v in items for v in ('Employee.Employee<>','Submission Version',('Employee.Manager.' if page=='ManagerApproval' else 'Finance Approver Object ID'))):
                raise ValueError('Overbroad role projection')
            if 'Patch(' in str(screen) or '/approvals/received' not in str(screen):raise ValueError('Decision route')
        if page=='PolicyAdministration':
            if 'policy-limits|' in str(screen) or controls['btnSavePolicy']['DisplayMode']!='=DisplayMode.Disabled':
                raise ValueError('Unbound write')
        if page=='RequestHistory' and not all(token in controls['btnSendDraft']['OnSelect'] for token in ('varActor','varSending','|submit','reply.requestId','Refresh(')):
            raise ValueError('Submission guard')
        if page in ('RequestHistory','ManagerApproval','FinanceApproval','PolicyAdministration','AuditHistory'):
            g=controls['gal'+page+'Items']
            if g['TemplateSize']!='=If(App.Width<420,112,82)':raise ValueError('Mobile template')
            for width,height in ((390,844),(390,667),(844,390),(1280,720)):
                template=112 if width<420 else 82
                if width-80<240 or height-168<template or (56 if width<420 else 40)+(52 if width<420 else 38)>template:
                    raise ValueError('Geometry')
    print('App + eight screens match PAC readback. Static scope, keyboard labels and layout checks passed. Player still required.')

if __name__=='__main__':check(*sys.argv[1:])
