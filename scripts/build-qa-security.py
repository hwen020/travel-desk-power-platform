"""Stage an isolated security pilot. No assignments, user creation or existing table changes."""
from pathlib import Path
import re
import sys
from uuid import NAMESPACE_URL, uuid5
import xml.etree.ElementTree as ET

SRC = Path(__file__).resolve().parents[1] / 'src/solution/src'
SENSITIVE = {'employee', 'travelrequest', 'expenseitem', 'auditlog', 'approvalrecord'}
REFERENCE = {'department', 'travelpolicy'}
RULES = {
    'Employee': {'employee': ['Read','AppendTo'], 'travelrequest': ['Create','Read','Write','Append','AppendTo'],
                 'expenseitem': ['Create','Read','Write','Append'], 'approvalrecord': ['Read']},
    'Manager': {'travelrequest': ['Read'], 'expenseitem': ['Read'], 'approvalrecord': ['Read']},
    'Finance': {'travelrequest': ['Read'], 'expenseitem': ['Read'], 'approvalrecord': ['Read']},
    'Admin': {'auditlog': ['Read'], 'employee': ['Read'], 'travelpolicy': ['Create','Read','Write','Append']}
}


def qualify(text):
    return re.sub(r'\btd_', 'td_qasec', text)


def create(output):
    ET.register_namespace('xsi', 'http://www.w3.org/2001/XMLSchema-instance')
    output.mkdir()
    for name in ['Other','Entities','Roles']:
        (output/name).mkdir()
    def save(el, name):
        ET.ElementTree(el).write(output/name, encoding='utf-8', xml_declaration=True)
    manifest = ET.parse(SRC/'Other/Solution.xml').getroot()
    m = manifest.find('SolutionManifest')
    m.find('UniqueName').text = 'TravelDeskQASecurityPilot'
    m.find('LocalizedNames/LocalizedName').set('description','Travel Desk QA Security Pilot')
    m.find('Version').text = '1.0.0.1'
    roots = m.find('RootComponents')
    roots.clear()
    custom = ET.parse(SRC/'Other/Customizations.xml').getroot()
    for node in custom:
        if node.tag != 'Languages':
            node.clear()
    save(custom, 'Other/Customizations.xml')
    for table in sorted(SENSITIVE | REFERENCE):
        name = 'td_qasec'+table
        source = (SRC/'Entities'/('td_'+table)/'Entity.xml').read_text(encoding='utf-8-sig')
        item = ET.fromstring(qualify(source))
        if item.findtext('Name') != name:
            raise ValueError(name)
        entity = item.find('EntityInfo/entity')
        entity.find('OwnershipTypeMask').text = 'UserOwned' if table in SENSITIVE else 'OrgOwned'
        for key in ('LocalizedName','OriginalName'):
            item.find('Name').set(key, 'QA Security '+item.find('Name').get(key))
        for label in entity.findall('LocalizedNames/LocalizedName')+entity.findall('LocalizedCollectionNames/LocalizedCollectionName'):
            label.set('description','QA Security '+label.get('description'))
        (output/'Entities'/name).mkdir()
        save(item,'Entities/'+name+'/Entity.xml')
        ET.SubElement(roots,'RootComponent',type='1',schemaName=name,behavior='0')
    relations=ET.fromstring(qualify((SRC/'Other/Relationships.xml').read_text(encoding='utf-8-sig')))
    for relation in relations:
        if any(not relation.findtext(k).startswith('td_qasec') for k in ('ReferencedEntityName','ReferencingEntityName')):
            raise ValueError('Cross-solution relationship')
    save(relations,'Other/Relationships.xml')
    for role, rules in RULES.items():
        key='{'+str(uuid5(NAMESPACE_URL,'urn:travel-desk:qa-security:'+role))+'}'
        element=ET.Element('Role',id=key,name='Travel Desk QA Security '+role,isinherited='1')
        ET.SubElement(element,'IsCustomizable').text='1'
        grants=ET.SubElement(element,'RolePrivileges')
        for table in sorted(SENSITIVE | REFERENCE):
            verbs=rules.get(table, ['Read','AppendTo'] if table in REFERENCE else [])
            if table == 'department' and role in ('Manager','Finance'):
                verbs=['Read']
            if table=='travelpolicy' and role!='Admin':
                verbs=['Read']
            for verb in verbs:
                ET.SubElement(grants,'RolePrivilege',name='prv'+verb+'td_qasec'+table,
                              level='Basic' if table in SENSITIVE else 'Global')
        save(element,'Roles/qa_'+role+'.xml')
        ET.SubElement(roots,'RootComponent',type='20',id=key,behavior='0')
    save(manifest,'Other/Solution.xml')


if __name__=='__main__':
    create(Path(sys.argv[1]))
