"""Reconcile locally exported Desktop DAX output with every source row."""
from collections import Counter
from csv import DictReader
from decimal import Decimal
from pathlib import Path
import sys


def rows(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(DictReader(f))


def reconcile(proof):
    base = Path(__file__).resolve().parents[1] / 'src/power-bi/data'
    requests, costs, decisions, departments, dates = [
        rows(base / (name+'.csv')) for name in ['TravelRequest', 'ExpenseItem', 'ApprovalRecord', 'Department', 'Date']]
    lookup = {r['RequestId']: r for r in requests}
    department = {r['DepartmentId']: r['Department'] for r in departments}
    months = {r['Date']: r['YearMonth'] for r in dates}
    result, = rows(proof/'report-result.csv')
    for key, table in zip(['Requests', 'Expenses', 'Approvals', 'Departments', 'Dates'],
                          [requests, costs, decisions, departments, dates]):
        assert int(result['['+key+']']) == len(table)
    total = sum(Decimal(r['Amount']) for r in costs)
    assert total == Decimal(result['[Total]'])
    assert sum(Decimal(r['AnnualBudget']) for r in departments)-total == Decimal(result['[Variance]'])
    assert sum(r['Status'] in ('Pending Finance', 'Pending Manager') for r in requests) == int(result['[Pending]'])
    assert abs(sum(int(r['DurationMinutes']) for r in decisions)/len(decisions)/60-float(result['[Hours]'])) < 1e-8
    assert abs(sum(r['OverBudget'].lower() == 'false' for r in requests)/len(requests)-float(result['[Compliance]'])) < 1e-8
    for dimension, label, key in [
        ('DateYearMonth', 'Date[YearMonth]', lambda r: months[r['StartDate']]),
        ('DepartmentDepartment', 'Department[Department]', lambda r: department[r['DepartmentId']]),
        ('TravelRequestDataScope', 'TravelRequest[DataScope]', lambda r: r['DataScope'])]:
        actual = rows(proof/('report-'+dimension+'.csv'))
        expected = {key(r): Counter() for r in requests}
        for table, name in [(requests, 'Requests'), (costs, 'Expenses'), (decisions, 'Approvals')]:
            for r in table:
                group = expected[key(lookup[r['RequestId']])]
                group[name] += 1
                if name == 'Expenses':
                    group['Total'] += Decimal(r['Amount'])
        assert len(actual) == len(expected)
        for row in actual:
            group = expected.pop(row[label])
            for name in ['Requests', 'Expenses', 'Approvals', 'Total']:
                assert group[name] == Decimal(row['['+name+']'] or '0'), (dimension, row[label], name)
        assert not expected
        print(dimension, len(actual), 'verified')
    print('Grand total', total, 'pending', result['[Pending]'])


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run without Python optimization')
    reconcile(Path(sys.argv[1]))
