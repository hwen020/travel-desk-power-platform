import assert from 'node:assert/strict'
import fs from 'node:fs'

// Extend the isolated caller-connected policy service. The expense fixtures
// predate employee mapping, so the only permitted scope is an explicit QA
// parent allowlist and the authorized test caller, both supplied at packaging.
const [, , input, output, caller, ...parentIds] = process.argv
assert.ok(input && output && input !== output)
assert.match(caller ?? '', /^[^\s@'<>;,]+@[^\s@'<>;,]+$/)
assert.ok(parentIds.length > 0 && parentIds.length <= 10)
for (const id of parentIds) assert.match(id, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
assert.equal(new Set(parentIds).size, parentIds.length)

const flow = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
const definition = flow.properties.definition
assert.equal(definition.triggers.manual.kind, 'PowerAppV2')
const validate = definition.actions.Validate.actions
assert.deepEqual(Object.keys(validate), ['Exact_request'])
const policy = validate.Exact_request
const get = policy.actions.Read_request
const connector = get.inputs.host.connectionName
assert.equal(flow.properties.connectionReferences[connector].runtimeSource, 'invoker')
assert.equal(definition.parameters?.$authentication?.type, 'SecureObject', 'Missing secure authentication parameter')
assert.equal(get.inputs.authentication, "@parameters('$authentication')", 'Unexpected Dataverse authentication expression')
const parent = "last(split(triggerBody()?['text'],'|'))"
const callerExpression = "toLower(coalesce(triggerOutputs()?['headers']?['x-ms-user-email'],''))"
const scope = parentIds.map(id => `equals(triggerBody()?['text'],'expense-total|${id}')`).join(',')
const list = "body('Read_expense_total_rows')?['value']"
const row = "body('Read_expense_total_parent')"
const condition = (expression, actions, otherwise = {}) => ({ type: 'If', expression, actions, else: { actions: otherwise } })
const set = value => ({ type: 'SetVariable', inputs: { name: 'decision', value } })
const read = (operationId, parameters) => ({ type: 'OpenApiConnection', inputs: {
  host: { ...get.inputs.host, operationId }, parameters, authentication: get.inputs.authentication
} })
const after = (action, name) => ({ ...action, runAfter: { [name]: ['Succeeded'] } })

validate.Expense_total_authorized = after(condition(`@and(equals(${callerExpression},'${caller.toLowerCase()}'),or(${scope},false))`, {
    Read_expense_total_parent: read('GetItem', {
      entityName: 'td_travelrequests', recordId: `@${parent}`, '$select': 'td_name,td_status,td_submissionversion,_transactioncurrencyid_value'
    }),
    Expense_total_parent_valid: after(condition(`@and(startsWith(${row}?['td_name'],'TD-QA-EXP-'),equals(${row}?['td_status'],795710000),equals(${row}?['td_submissionversion'],0),not(empty(${row}?['_transactioncurrencyid_value'])))`, {
      Read_expense_total_rows: read('ListRecords', {
        entityName: 'td_expenseitems', '$filter': `_td_travelrequestid_value eq @{${parent}}`,
        '$select': 'td_expenseitemid,td_amount,_transactioncurrencyid_value', '$top': 5000
      }),
      Expense_total_complete: after(condition(`@and(empty(body('Read_expense_total_rows')?['@odata.nextLink']),less(length(${list}),5000))`, {
        Sum_expense_total_rows: {
          type: 'Foreach', foreach: `@${list}`, runtimeConfiguration: { concurrency: { repetitions: 1 } },
          actions: {
            Expense_total_currency_valid: condition(`@and(not(equals(item()?['td_amount'],null)),greater(coalesce(item()?['td_amount'],0),0),not(empty(item()?['_transactioncurrencyid_value'])),equals(item()?['_transactioncurrencyid_value'],${row}?['_transactioncurrencyid_value']))`, {
              Add_expense_total_amount: { type: 'IncrementVariable', inputs: { name: 'expenseTotal', value: "@float(item()?['td_amount'])" } }
            }, { Flag_expense_total_amount: { type: 'SetVariable', inputs: { name: 'invalidAmounts', value: true } } })
          }
        },
        Expense_total_result: after(condition("@not(variables('invalidAmounts'))", {
          Return_expense_total: set({ passed: true, reason: 'Complete server total', requestId: `@${parent}`, count: `@length(${list})`, total: "@variables('expenseTotal')" })
        }, { Deny_expense_total_currency: set({ passed: false, reason: 'Incomplete amount or mixed currency' }) }), 'Sum_expense_total_rows')
      }, { Deny_expense_total_page: set({ passed: false, reason: 'Expense total exceeds supported query boundary' }) }), 'Read_expense_total_rows')
    }, { Deny_expense_total_parent: set({ passed: false, reason: 'Parent is outside editable QA scope' }) }), 'Read_expense_total_parent')
  }, {}), 'Exact_request')
// The original policy guard denies every non-policy input. Run the exact
// expense allowlist afterward so a permitted expense request can replace that
// denial, without adding another nesting level to either branch.
function verifyDepth(actions, depth = 0) {
  for (const [name, action] of Object.entries(actions)) {
    assert.ok(depth <= 8, `Action ${name} exceeds nesting limit: ${depth}`)
    if (action.actions) verifyDepth(action.actions, depth + 1)
    if (action.else?.actions) verifyDepth(action.else.actions, depth + 1)
  }
}
verifyDepth(definition.actions)

fs.writeFileSync(output, JSON.stringify(flow, null, 2) + '\n', { flag: 'wx' })
