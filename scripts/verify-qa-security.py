"""Compare isolated role readback and direct/team assignment queries to the pilot."""
import sys
import runpy
import tempfile
from pathlib import Path
import xml.etree.ElementTree as ET


def verify(export, assignment_files):
    with tempfile.TemporaryDirectory() as tmp:
        baseline=Path(tmp)/'baseline'
        runpy.run_path(str(Path(__file__).with_name('build-qa-security.py')))['create'](baseline)
        expected={f.parent.name:ET.parse(f).findtext('EntityInfo/entity/OwnershipTypeMask') for f in baseline.glob('Entities/*/Entity.xml')}
        actual={f.parent.name:ET.parse(f).findtext('EntityInfo/entity/OwnershipTypeMask') for f in export.glob('Entities/*/Entity.xml')}
        issues=[]
        if actual!=expected:
            issues.append('entity ownership or inventory mismatch')
        if len(list(export.glob('Roles/*.xml')))!=4:
            issues.append('role inventory mismatch')
        for f in sorted(baseline.glob('Roles/*.xml')):
            r=ET.parse(f).getroot()
            live=ET.parse(export/'Roles'/(r.get('name')+'.xml')).getroot()
            if live.get('id').lower()!=r.get('id').lower() or live.findtext('IsAutoAssigned')!='0':
                issues.append('identity or auto-assignment mismatch')
            def grants(role):
                return {(g.get('name'),g.get('level')) for g in role.findall('.//RolePrivilege')}
            delta=grants(r)^grants(live)
            if delta:
                print(f.stem,len(delta),'differences',sorted(delta))
                issues.append(f.stem+' privilege drift')
        if {name.stem for name in assignment_files}!={'systemuserroles','teamroles'} or len(assignment_files)!=2:
            issues.append('missing user or team query')
        for name in assignment_files:
            raw=name.read_bytes()
            lines=raw.decode('utf16' if raw.startswith(b'\xff\xfe') else 'utf-8-sig').splitlines()
            if lines[1:]!=['Connected to... TravelDesk-Dev','No results returned.']:
                issues.append('assignments or inconclusive query')
        return issues


if __name__=='__main__':
    errors=verify(Path(sys.argv[1]),[Path(p) for p in sys.argv[2:]])
    print('HOLD' if errors else 'Static checks passed. Independent access validation still required.',errors)
    sys.exit(1 if errors else 0)
