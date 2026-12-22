"""Exercise the offline solution transformation with synthetic records only."""
import copy
import json
import runpy
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from uuid import uuid4
from zipfile import ZipFile

scripts = Path(__file__).resolve().parents[1] / 'scripts'
build = runpy.run_path(str(scripts / 'build-expense-fixtures.py'))['build']
extend = runpy.run_path(str(scripts / 'extend-qa-boundary.py'))['extend']


class Boundary(unittest.TestCase):
    def setUp(self):
        self.ids = [str(uuid4()) for _ in range(3)]
        self.original = {
            'expression': "@and(equals(toLower(triggerOutputs()?['headers']?['x-ms-user-email']),'qa@example.invalid'),or(equals(triggerBody()?['text'],'original'),false))",
            'actions': {'Read_expense_total_parent': {'inputs': {
                'host': {'connectionName': 'dataverse'}, 'authentication': "@parameters('$authentication')"}}}}
        self.actions = {'Expense_total_authorized': copy.deepcopy(self.original)}
        self.flow = {'connectionReferences': {'dataverse': {'impersonation': {'source': 'invoker'}}},
                     'definition': {'actions': {'Validate': {'actions': self.actions}}}}

    def test_fixture_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'fixtures'
            build(folder)
            manifest = json.loads((folder/'manifest.json').read_text())
            with ZipFile(folder/'fixtures.zip') as z:
                data = ET.fromstring(z.read('data.xml'))
            self.assertEqual(len(data.findall('.//record')), 505)
            actual = {item['id']: [] for item in manifest}
            for row in data.findall("./entity[@name='td_expenseitem']/records/record"):
                fields = {f.get('name'): f.get('value') for f in row}
                actual[fields['td_travelrequestid']].append(int(fields['td_amount'].replace('.', '')))
            self.assertEqual([(len(v), sum(v)) for v in actual.values()], [(501, 63231), (1, 98765), (0, 0)])

    def test_original_unchanged_and_no_writes(self):
        extend(self.flow, self.ids)
        self.assertEqual(self.original, self.actions['Expense_total_authorized'])
        node = self.actions['Boundary_authorized']
        self.assertIn('qa@example.invalid', node['expression'])
        for key in self.ids:
            self.assertEqual(node['expression'].count('expense-total|'+key), 1)
        self.assertEqual(node['runAfter'], {'Expense_total_authorized': ['Succeeded']})
        def inspect(action, depth):
            self.assertLessEqual(depth, 8)
            if action['type'] == 'OpenApiConnection':
                self.assertIn(action['inputs']['host']['operationId'], ['GetItem', 'ListRecords'])
            for branch in (action, action.get('else', {})):
                for inner in branch.get('actions', {}).values():
                    inspect(inner, depth+1)
        inspect(node, 1)

    def test_money_and_paging(self):
        extend(self.flow, self.ids)
        branch = self.actions['Boundary_authorized']['actions']['Boundary_valid_parent']['actions']
        self.assertIn('td_amount eq null', branch['Boundary_invalid_rows']['inputs']['parameters']['$filter'])
        query = branch['Boundary_aggregate']['inputs']['parameters']['fetchXml']
        self.assertNotIn('countcolumn', query)
        attrs = ET.fromstring(query).findall('.//attribute')
        self.assertEqual({a.get('aggregate') for a in attrs}, {None, 'min', 'count', 'sum'})
        self.assertIn('td_travelrequestid', query)
        self.assertIn('@odata.nextLink', branch['Boundary_complete']['expression'])

    def test_denies_untrusted_metadata(self):
        with self.assertRaises(ValueError):
            extend(self.flow, [self.ids[0]]*3)
        self.flow['connectionReferences']['dataverse']['impersonation']['source'] = 'embedded'
        with self.assertRaises(ValueError):
            extend(self.flow, self.ids)



class SubmissionCohort(unittest.TestCase):
    def test_reject_duplicate_or_nonfresh_ids(self):
        package = runpy.run_path(str(scripts / 'build-qa-submit.py'))['build']
        with tempfile.TemporaryDirectory() as directory:
            d = Path(directory)
            scope = {label: str(uuid4()) for label in ['ZERO','END','MAP','CAP','RACE','CLAIM']}
            scope['ZERO'] = scope['CLAIM']
            (d/'scope.json').write_text(json.dumps(dict(ids=scope)),encoding='utf8')
            with self.assertRaisesRegex(ValueError, 'six isolated'):
                package(d/'never-opened.zip',d/'scope.json',d/'output.zip')
            self.assertFalse((d/'output.zip').exists())



class SecurityPilot(unittest.TestCase):
    def test_role_scope(self):
        pilot = runpy.run_path(str(scripts / 'build-qa-security.py'))
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'pilot'
            pilot['create'](output)
            entities = list(output.glob('Entities/*/Entity.xml'))
            self.assertEqual(len(entities), 7)
            for file in entities:
                name = ET.parse(file).findtext('Name')
                self.assertTrue(name.startswith('td_qasec'))
                expected = 'OrgOwned' if name in ('td_qasecdepartment','td_qasectravelpolicy') else 'UserOwned'
                self.assertEqual(ET.parse(file).findtext('EntityInfo/entity/OwnershipTypeMask'), expected)
            roles = list(output.glob('Roles/*.xml'))
            self.assertEqual(len(roles), 4)
            for file in roles:
                for grant in ET.parse(file).findall('.//RolePrivilege'):
                    name = grant.get('name')
                    self.assertIn('td_qasec', name)
                    if not name.endswith(('td_qasecdepartment','td_qasectravelpolicy')):
                        self.assertEqual(grant.get('level'), 'Basic')
                    if file.stem in ('qa_Manager','qa_Finance'):
                        self.assertTrue(name.startswith('prvRead'))


if __name__ == '__main__':
    unittest.main()
