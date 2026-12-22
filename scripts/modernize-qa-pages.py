"""Create modern PA YAML for the isolated QA document using the existing screen tree."""
import json
from pathlib import Path
import sys
from zipfile import ZipFile
from shutil import copyfile
import yaml

TYPES = {'label':'Label@2.5.1','button':'Classic/Button@2.2.0','datepicker':'Classic/DatePicker@2.6.0',
         'text':'Classic/TextInput@2.3.2','gallery':'Gallery@2.15.0'}


def authored_rules():
    result = {}
    def visit(tree):
        for name, fields in tree.items():
            if isinstance(fields, dict):
                key = name.split(' As ')[0]
                if key in result:
                    raise ValueError('Duplicate name '+key)
                result[key] = {k: v for k, v in fields.items() if isinstance(v, str) and k not in ('ZIndex','Layout')}
                visit(fields)
    for screen in (Path(__file__).resolve().parents[1]/'src/canvas-app/TravelDesk/Src').glob('*.fx.yaml'):
        visit(yaml.safe_load(screen.read_text(encoding='utf-8-sig')))
    return result


RULES = authored_rules()


def properties(node):
    return RULES[node['Name']]


def controls(parent):
    result=[]
    for node in parent.get('Children') or []:
        kind=node['Template']['Name'].lower()
        if kind=='gallerytemplate':
            continue
        value={'Control':TYPES[kind]}
        if kind=='gallery':
            value['Variant']='BrowseLayout_Vertical_TwoTextVariant_ver5.0'
        value['Properties']=properties(node)
        children=controls(node)
        if children:
            value['Children']=children
        result.append({node['Name']:value})
    return result


def migrate(base, reference, dest):
    dest=Path(dest).resolve()
    if Path(__file__).resolve().parents[1] in [dest, *dest.parents]:
        raise ValueError('Native resources must remain outside the repository')
    src=dest/'Src'
    src.mkdir(parents=True)
    def emit(key,value):
        (src/(key+'.pa.yaml')).write_text(yaml.safe_dump(value,sort_keys=False,allow_unicode=True,width=100000),encoding='utf8')
    with ZipFile(base) as z:
        items={n:z.read(n) for n in z.namelist()}
    with ZipFile(reference) as z:
        cached=json.loads(z.read('msapp/Properties.json'))
    if cached['Name']!='Travel Desk Studio QA 20261213':
        raise ValueError('Only the QA Studio scaffold is supported')
    packed=json.loads(items['Properties.json'])
    if packed['Name']!='Travel Desk Pages QA':
        raise ValueError('Expected isolated app')
    pages={}
    for n,data in items.items():
        if not n.startswith('Controls/'):
            continue
        node=json.loads(data)['TopParent']
        if node['Name']=='App':
            emit('App',{'App':{'Properties':properties(node)}})
        else:
            pages[node['Name']]=node
    if len(pages)!=8:
        raise ValueError('Eight screens required')
    order=['EmployeeDashboard']+sorted(set(pages)-{'EmployeeDashboard'})
    emit('_EditorState',{'EditorState':{'ScreensOrder':order}})
    for key in order:
        emit(key,{'Screens':{key:{'Properties':properties(pages[key]),'Children':controls(pages[key])}}})
    # Keep Studio's complete native metadata. Replacing the internal resource
    # cache made the document unreadable even when PAC accepted the solution.
    copyfile(reference, dest/'qa-rebound.msapr')


if __name__ == '__main__':
    migrate(*sys.argv[1:])
