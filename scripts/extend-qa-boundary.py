"""Extend a verified QA solution only for fresh, caller-scoped boundary records."""
import json
from pathlib import Path
from uuid import UUID
from zipfile import ZipFile, ZIP_DEFLATED


def decision(ok, reason, **fields):
    return dict(type='SetVariable', inputs=dict(name='decision', value=dict(passed=ok, reason=reason, **fields)))


def branch(expression, actions, denial=None, after=None):
    result = dict(type='If', expression='@'+expression, actions=actions)
    result['else'] = dict(actions=denial or {})
    if after:
        result['runAfter'] = {after: ['Succeeded']}
    return result


def extend(properties, parents):
    actions = properties['definition']['actions']['Validate']['actions']
    base = actions['Expense_total_authorized']
    parent = base['actions']['Read_expense_total_parent']['inputs']
    connection = properties['connectionReferences'][parent['host']['connectionName']]
    if connection.get('impersonation', {}).get('source') != 'invoker':
        raise ValueError('Expected the verified run-only caller setting')
    if parent['authentication'] != "@parameters('$authentication')" or 'Boundary_authorized' in actions:
        raise ValueError('Unexpected source')
    if len(parents) != 3 or len(set(parents)) != 3 or any(str(UUID(p)) != p or p in base['expression'] for p in parents):
        raise ValueError('Three distinct, fresh QA IDs required')
    guard, sep, _ = base['expression'].partition(',or(equals(triggerBody()')
    if not sep or 'x-ms-user-email' not in guard or not guard.startswith('@and(equals('):
        raise ValueError('Cannot preserve existing caller guard')
    scope = ','.join("equals(triggerBody()?['text'],'expense-total|"+p+"')" for p in parents)
    rid = "last(split(triggerBody()?['text'],'|'))"
    query = ('<fetch aggregate="true"><entity name="td_expenseitem">'
             '<attribute name="transactioncurrencyid" groupby="true" alias="moneyunit"/>'
             '<attribute name="td_expenseitemid" aggregate="count" alias="rowcount"/>'
             '<attribute name="td_amount" aggregate="min" alias="smallest"/>'
             '<attribute name="td_amount" aggregate="sum" alias="amountsum"/>'
             '<filter><condition attribute="td_travelrequestid" operator="eq" value="@{'+rid+'}"/>'
             '</filter></entity></fetch>')

    def read(operation, **parameters):
        return dict(type='OpenApiConnection', inputs=dict(host=dict(parent['host'], operationId=operation),
                    authentication=parent['authentication'], parameters=parameters))

    row = "body('Boundary_parent')"
    values = "body('Boundary_aggregate')?['value']"
    first = 'first('+values+')'
    success = dict(requestId='@'+rid)
    validate = branch(
        "and(equals(length("+values+"),1),"
        "equals(toLower(string("+first+"?['moneyunit'])),toLower(string("+row+"?['_transactioncurrencyid_value']))),"
        "greater(coalesce("+first+"?['smallest'],0),0),not(equals("+first+"?['amountsum'],null)))",
        {'Boundary_result': decision(True, 'Complete server total', count='@'+first+"?['rowcount']",
                                     total='@'+first+"?['amountsum']", **success)},
        {'Boundary_bad_rows': decision(False, 'Invalid, incomplete or mixed currency amounts')})
    complete = branch(
        "and(empty(body('Boundary_aggregate')?['@odata.nextLink']),not(equals("+values+",null)))",
        {'Boundary_empty': branch("empty("+values+")",
            {'Boundary_zero': decision(True, 'Complete server total', count=0, total=0, **success)},
            {'Boundary_valid_rows': validate})},
        {'Boundary_truncated': decision(False, 'Incomplete aggregate')}, 'Boundary_aggregate')
    # Web API cannot serialize countcolumn on Money. Check invalid amounts
    # separately, using a bounded server filter and no client-side counting.
    check = read('ListRecords', entityName='td_expenseitems', **{
        '$filter': '_td_travelrequestid_value eq @{'+rid+'} and (td_amount eq null or td_amount le 0)',
        '$select': 'td_expenseitemid', '$top': 1})
    aggregate = read('ListRecords', entityName='td_expenseitems', fetchXml=query)
    aggregate['runAfter'] = {'Boundary_invalid_rows': ['Succeeded']}
    complete['expression'] = "@and(equals(length(body('Boundary_invalid_rows')?['value']),0)," + complete['expression'][1:] + ")"
    valid = branch(
        "and(startsWith("+row+"?['td_name'],'TD-QA-EXP-'),equals("+row+"?['td_status'],795710000),"
        "equals("+row+"?['td_submissionversion'],0),not(empty("+row+"?['_transactioncurrencyid_value'])))",
        {'Boundary_invalid_rows': check, 'Boundary_aggregate': aggregate,
         'Boundary_complete': complete},
        {'Boundary_bad_parent': decision(False, 'Parent outside QA draft scope')}, 'Boundary_parent')
    actions['Boundary_authorized'] = branch(guard[1:]+',or('+scope+'))', {
        'Boundary_parent': read('GetItem', entityName='td_travelrequests', recordId='@'+rid,
                                **{'$select': 'td_name,td_status,td_submissionversion,_transactioncurrencyid_value'}),
        'Boundary_valid_parent': valid}, after='Expense_total_authorized')


def package(source, manifest, target):
    with ZipFile(source) as z:
        files = {n: z.read(n) for n in z.namelist()}
    flow, = [n for n in files if n.startswith('Workflows/')]
    if not flow.startswith('Workflows/TD-QA-PolicyValidation-'):
        raise ValueError('Wrong QA workflow')
    metadata = files['solution.xml'].decode('utf-8-sig')
    if '<UniqueName>TravelDeskQAPolicyRuntime</UniqueName>' not in metadata or '<Version>1.0.0.9</Version>' not in metadata:
        raise ValueError('Unexpected solution or version')
    data = json.loads(files[flow].decode('utf-8-sig'))
    extend(data['properties'], [f['id'] for f in json.loads(Path(manifest).read_text(encoding='utf8'))])
    files[flow] = json.dumps(data, ensure_ascii=False).encode()
    files['solution.xml'] = metadata.replace('<Version>1.0.0.9</Version>', '<Version>1.0.0.11</Version>').encode()
    with ZipFile(target, 'x', ZIP_DEFLATED) as z:
        for name, content in files.items():
            z.writestr(name, content)


if __name__ == '__main__':
    import sys
    package(*sys.argv[1:])
