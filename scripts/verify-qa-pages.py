"""Inspect the private Studio download without printing tenant metadata."""
import json
from pathlib import Path
import sys
from zipfile import ZipFile

SCREENS = {'EmployeeDashboard', 'NewTravelRequest', 'ExpenseItems', 'RequestHistory',
           'ManagerApproval', 'FinanceApproval', 'PolicyAdministration', 'AuditHistory'}
TABLES = {'Employees', 'Travel Requests', 'Departments', 'Travel Policies',
          'Expense Items', 'Approval Records', 'Audit Logs'}


def verify(filename):
    with ZipFile(filename) as package:
        if json.loads(package.read('Properties.json'))['Name'] != 'Travel Desk Business QA':
            raise ValueError('Unexpected app')
        files = {Path(n).name for n in package.namelist() if n.startswith('Src/') and n.endswith('.pa.yaml')}
        if files != {screen + '.pa.yaml' for screen in SCREENS | {'App', '_EditorState'}}:
            raise ValueError('Screen inventory mismatch')
        sources = json.loads(package.read('References/DataSources.json'))['DataSources']
        if not TABLES.issubset({d['Name'] for d in sources}):
            raise ValueError('Missing Dataverse binding')
        formula = package.read('Src/ExpenseItems.pa.yaml').decode()
        if 'Set(varEditingExpense,ThisItem)' not in formula or 'Set(varEditingExpense,Self.Selected)' in formula:
            raise ValueError('Stale gallery formula')
        for screen in SCREENS:
            if not package.read('Src/' + screen + '.pa.yaml').strip():
                raise ValueError('Empty screen')
    print('Business QA download verified. Eight screens, seven table names and repaired formula. Player untested.')


if __name__ == '__main__':
    verify(sys.argv[1])
