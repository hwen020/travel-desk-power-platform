"""Generate a clean-room schema and app roles, never update the preserved source."""
from pathlib import Path
from uuid import uuid5,NAMESPACE_URL
import runpy,sys,xml.etree.ElementTree as ET

def build(out):
    base=runpy.run_path(str(Path(__file__).with_name('build-qa-security.py')))
    base['create'](out)
    manifest=out/'Other/Solution.xml'
    tree=ET.parse(manifest)
    s=tree.find('SolutionManifest')
    s.find('UniqueName').text='TravelDeskScopedQA'
    s.find('LocalizedNames/LocalizedName').set('description','Travel Desk Scoped QA')
    for table in base['SENSITIVE']|base['REFERENCE']:
        name='td_'+table
        directory=out/'Entities'/('td_qasec'+table)
        content=ET.parse(base['SRC']/'Entities'/name/'Entity.xml')
        entity=content.find('EntityInfo/entity')
        entity.find('OwnershipTypeMask').text='UserOwned' if table in base['SENSITIVE'] else 'OrgOwned'
        content.write(directory/'Entity.xml',encoding='utf-8')
        directory.rename(out/'Entities'/name)
    (out/'Other/Relationships.xml').write_bytes((base['SRC']/'Other/Relationships.xml').read_bytes())
    for item in s.findall('RootComponents/RootComponent'):
        if item.get('schemaName'):item.set('schemaName',item.get('schemaName').replace('td_qasec','td_'))
    for path in (out/'Roles').glob('*.xml'):
        role=ET.parse(path).getroot()
        key='{'+str(uuid5(NAMESPACE_URL,'urn:td:scoped:'+path.stem))+'}'
        s.find("RootComponents/RootComponent[@id='"+role.get('id')+"']").set('id',key)
        role.set('id',key)
        role.set('name','Travel Desk Scoped '+path.stem[3:])
        rules=role.find('RolePrivileges')
        rules.clear()
        grants={'employee':['Read']}
        if path.stem=='qa_Employee':
            grants.update(employee=['Read','AppendTo'],department=['Read','AppendTo'],travelpolicy=['Read','AppendTo'],
                travelrequest=['Create','Read','Append','AppendTo'],expenseitem=['Create','Read','Write','Append'])
        for table,verbs in grants.items():
            for verb in verbs:
                ET.SubElement(rules,'RolePrivilege',name='prv'+verb+'td_'+table,
                    level='Global' if table in base['REFERENCE'] else 'Basic')
        ET.ElementTree(role).write(path,encoding='utf-8')
    tree.write(manifest,encoding='utf-8')

if __name__=='__main__':build(Path(sys.argv[1]))
