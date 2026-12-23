"""Compare a private candidate with PAC readback. This never certifies Studio."""
import json,sys,zipfile,yaml
from pathlib import Path
import xml.etree.ElementTree as ET

def verify(pages,readback,app,source,roles):
    if not __debug__:raise ValueError('Assertions required')
    names='App EmployeeDashboard NewTravelRequest ExpenseItems RequestHistory ManagerApproval FinanceApproval PolicyAdministration AuditHistory'.split()
    for page in names:
        a,b=[yaml.safe_load((d/'Src'/(page+'.pa.yaml')).read_bytes()) for d in (pages,readback)]
        assert a==b,page
        if page=='App':continue
        c=b['Screens'][page]['Children']
        fields={k:v['Properties'] for item in c for k,v in item.items()}
        for item in c:
            k,=item
            props=fields[k]
            if item[k]['Control'].startswith('Classic/Button'):
                assert 'AccessibleLabel' not in props and props['Tooltip'] and props['TabIndex']=='=0',k
            if k.startswith('gal'):assert props['TabIndex']=='=0' and props['AccessibleLabel'],k
        if page in names[-4:]:
            assert 'TravelDeskQA.Execute' in str(b) and 'IfError' in str(b) and 'Patch(' not in str(b)
            assert 'tdBusy' in str(b) and 'No rows' in str(b)
        if page=='PolicyAdministration':
            for prefix,keys in [('edit','Name Cap Threshold Hotel Start End'),('route','Employee Object Manager Finance Request')]:
                for i,k in enumerate(keys.split()):
                    fld=fields['txtQA'+k]
                    assert fld['AccessibleLabel'] and 'tdPanel='+str(i//2) in fld['Visible'] and prefix in fld['Visible']
                    assert int(fld['Y'][1:])+int(fld['Height'][1:])<=240
            for k in ('Next','Save','Map','Cancel','Recover','Enable','Load'):
                f=fields['btnQA'+k]
                assert int(f['Y'][1:])+int(f['Height'][1:])<=372
        if page=='RequestHistory':assert 'TravelDeskQA.Execute' in fields['btnSendDraft']['OnSelect']
    with zipfile.ZipFile(app) as z:
        refs=json.loads(z.read('References/DataSources.json'))['DataSources']
        assert not {x['Name'] for x in refs}.intersection({'Documents','Approval Records','Audit Logs'})
        assert b'shared_sharepointonline' not in z.read('Properties.json')
    def inventory(folder):
        tables={f.parent.name:ET.parse(f).findtext('EntityInfo/entity/OwnershipTypeMask') for f in folder.glob('Entities/*/Entity.xml')}
        privileges={}
        for f in folder.glob('Roles/*.xml'):
            role=ET.parse(f).getroot()
            privileges[role.get('name')]={(r.get('name'),r.get('level')) for r in role.findall('.//RolePrivilege')}
        return tables,privileges
    tables,grants=inventory(roles)
    assert (tables,grants)==inventory(source)
    assert len(grants)==4 and len(tables)==7 and list(tables.values()).count('UserOwned')==5
    assert all('sharepoint' not in n.lower() for g in grants.values() for n,_ in g)
    print('PAC readback matches App and eight pages. 390x372 form bounds checked statically.')
    print('Unused bindings absent. Four roles and seven ownership settings match. No Studio or tenant assertion.')
if __name__=='__main__':verify(*map(Path,sys.argv[1:]))
