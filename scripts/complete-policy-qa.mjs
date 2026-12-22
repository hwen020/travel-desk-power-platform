import assert from 'node:assert/strict'
import fs from 'node:fs'

// Build from the actual exported QA scaffold. Keep the first runtime version
// read-only, exact-record scoped and fail closed until it passes live tests.
const [, , input, output, requestId, mode, previousVersionArg = '0', claimId = requestId] = process.argv
assert.match(requestId ?? '', /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
assert.ok(input && output && input !== output)
const flow = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
const { definition, connectionReferences } = flow.properties
const scaffold = definition.actions.Get_a_row_by_ID
assert.ok(mode === undefined || mode === 'submit')
const submitEnabled = mode === 'submit'
const previousVersion = Number(previousVersionArg)
assert.ok(previousVersion === 0 || previousVersion === 1)
assert.match(claimId, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
assert.ok(previousVersion === 0 || claimId !== requestId, 'Resubmission requires a distinct stable claim ID')
const nextVersion = previousVersion + 1
const editableStatus = previousVersion === 0 ? 795710000 : 795710004
assert.equal(definition.triggers.manual.kind, 'PowerAppV2')
assert.equal(scaffold.inputs.parameters.recordId, requestId)
assert.equal(scaffold.inputs.parameters.entityName, 'td_travelrequests')
assert.equal(Object.keys(definition.actions).length, 1)
const connector = scaffold.inputs.host.connectionName
assert.equal(Object.keys(connectionReferences).length, 1)
connectionReferences[connector].runtimeSource = 'invoker'

const get = (entityName, recordId, select) => ({
  type: 'OpenApiConnection',
  inputs: {
    host: { ...scaffold.inputs.host, operationId: 'GetItem' },
    parameters: { entityName, recordId, '$select': select },
    authentication: scaffold.inputs.authentication
  }
})
const list = (entityName, filter, select, top) => ({
  type: 'OpenApiConnection',
  inputs: {
    host: { ...scaffold.inputs.host, operationId: 'ListRecords' },
    parameters: { entityName, '$filter': filter, '$select': select, '$top': top },
    authentication: scaffold.inputs.authentication
  }
})
const after = (action, name, states = ['Succeeded']) => ({ ...action, runAfter: { [name]: states } })
const initialize = (name, type, value) => ({ type: 'InitializeVariable', inputs: { variables: [{ name, type, value }] } })
const set = (name, value) => ({ type: 'SetVariable', inputs: { name, value } })
const condition = (expression, actions, otherwise) => ({
  type: 'If', expression, actions, else: { actions: otherwise }, runAfter: {}
})
let rejectionNumber = 0
const deny = reason => ({ [`Reject_${++rejectionNumber}`]: set('decision', { passed: false, reason }) })
const field = (action, key) => `body('${action}')?['${key}']`
const rows = action => field(action, 'value')
const req = key => field('Read_request', key)
const policy = key => `first(${rows('List_policies')})?['${key}']`
const amount = req('td_estimatedamount')
const dept = req('_td_departmentid_value')
const budget = field('Read_department', 'td_annualbudget')
const caller = "toLower(coalesce(triggerOutputs()?['headers']?['x-ms-user-email'],''))"
const year = `formatDateTime(${req('td_startdate')},'yyyy')`

const committed = list('td_travelrequests',
  `_td_departmentid_value eq @{${dept}} and td_startdate ge @{${year}}-01-01 and td_startdate le @{${year}}-12-31 and (td_status eq 795710001 or td_status eq 795710002 or td_status eq 795710003)`,
  'td_estimatedamount,_transactioncurrencyid_value', 5000)
const expenses = list('td_expenseitems', `_td_travelrequestid_value eq ${requestId}`, 'td_amount,_transactioncurrencyid_value', 5000)
const sum = (action, variable, column) => ({
  type: 'Foreach', foreach: `@${rows(action)}`,
  runtimeConfiguration: { concurrency: { repetitions: 1 } },
  actions: {
    [`Check_${variable}_row`]: condition(
      `@and(not(equals(item()?['${column}'],null)),greaterOrEquals(coalesce(item()?['${column}'],0),0),equals(item()?['_transactioncurrencyid_value'],${req('_transactioncurrencyid_value')}))`,
      { [`Add_${variable}_amount`]: { type: 'IncrementVariable', inputs: { name: variable, value: `@float(item()?['${column}'])` } } },
      { [`Invalid_${variable}_row`]: set('invalidAmounts', true) })
  }
})
const decide = condition(
  `@and(not(variables('invalidAmounts')),not(equals(${budget},null)),greaterOrEquals(${budget},0),equals(${field('Read_department', '_transactioncurrencyid_value')},${req('_transactioncurrencyid_value')}),equals(${policy('_transactioncurrencyid_value')},${req('_transactioncurrencyid_value')}),not(equals(${policy('td_requestcap')},null)),not(equals(${policy('td_singleapprovalthreshold')},null)),greaterOrEquals(${policy('td_singleapprovalthreshold')},0),greaterOrEquals(${policy('td_requestcap')},${amount}),lessOrEquals(variables('expenseTotal'),${amount}))`,
  { Accept: set('decision', {
    passed: true, reason: 'Eligible',
    requestId, version: `@${req('td_submissionversion')}`,
    policyId: `@${policy('td_travelpolicyid')}`, amount: `@${amount}`,
    policyName: `@${policy('td_name')}`, active: `@${policy('td_active')}`,
    effectiveFrom: `@${policy('td_effectivefrom')}`, effectiveUntil: `@${policy('td_effectiveuntil')}`,
    threshold: `@${policy('td_singleapprovalthreshold')}`, cap: `@${policy('td_requestcap')}`,
    budget: `@${budget}`, committed: "@variables('committed')",
    remaining: `@sub(${budget},variables('committed'))`,
    overBudget: `@greater(add(variables('committed'),${amount}),${budget})`,
    financeRequired: `@or(greater(${amount},${policy('td_singleapprovalthreshold')}),greater(add(variables('committed'),${amount}),${budget}))`,
    expenseTotal: "@variables('expenseTotal')"
  }) }, deny('Missing budget or incompatible amounts, policy cap, currency or expense total'))

const budgetActions = {
  List_committed: committed,
  List_expenses: after(expenses, 'List_committed'),
  Complete_lists: after(condition(
    `@and(empty(${field('List_committed', '@odata.nextLink')}),empty(${field('List_expenses', '@odata.nextLink')}),less(length(${rows('List_committed')}),5000),less(length(${rows('List_expenses')}),5000))`,
    { Sum_committed: sum('List_committed', 'committed', 'td_estimatedamount'),
      Sum_expenses: after(sum('List_expenses', 'expenseTotal', 'td_amount'), 'Sum_committed'),
      Decide: after(decide, 'Sum_expenses') }, deny('Incomplete data page')), 'List_expenses')
}
const policyActions = {
  Read_department: get('td_departments', `@${dept}`, 'td_annualbudget,_transactioncurrencyid_value,modifiedon'),
  List_policies: after(list('td_travelpolicys',
    `_td_departmentid_value eq @{${dept}} and td_active eq true and td_effectivefrom le @{${req('td_startdate')}} and (td_effectiveuntil eq null or td_effectiveuntil ge @{${req('td_enddate')}})`,
    'td_travelpolicyid,td_name,td_active,td_effectivefrom,td_effectiveuntil,td_requestcap,td_singleapprovalthreshold,_transactioncurrencyid_value', 2), 'Read_department'),
  Unique_policy: after(condition(`@equals(length(${rows('List_policies')}),1)`, budgetActions, deny('No unique applicable active policy')), 'List_policies')
}
const requestActions = {
  Read_request: get('td_travelrequests', requestId, 'td_name,td_status,td_submissionversion,td_estimatedamount,td_destination,td_businesspurpose,td_startdate,td_enddate,modifiedon,_td_employeeid_value,_td_departmentid_value,_transactioncurrencyid_value'),
  Request_valid: after(condition(
    `@and(startsWith(${req('td_name')},'TD-QA-EMP-'),equals(${req('td_status')},${editableStatus}),equals(${req('td_submissionversion')},${previousVersion}),not(empty(${req('_td_employeeid_value')})),not(empty(${dept})),not(empty(${req('_transactioncurrencyid_value')})),greater(length(trim(coalesce(${req('td_destination')},''))),0),lessOrEquals(length(trim(coalesce(${req('td_destination')},''))),150),greater(length(trim(coalesce(${req('td_businesspurpose')},''))),0),lessOrEquals(length(trim(coalesce(${req('td_businesspurpose')},''))),500),not(empty(${req('td_startdate')})),not(empty(${req('td_enddate')})),not(equals(${amount},null)),greater(${amount},0),lessOrEquals(${req('td_startdate')},${req('td_enddate')}))`, {
      Read_employee: get('td_employees', `@${req('_td_employeeid_value')}`, 'td_email,_td_departmentid_value'),
      Employee_valid: after(condition(
        `@and(not(empty(${caller})),equals(${caller},toLower(coalesce(${field('Read_employee', 'td_email')},''))),equals(${field('Read_employee', '_td_departmentid_value')},${dept}))`,
        policyActions, deny('Caller or employee department mismatch')), 'Read_employee')
    }, deny('Invalid or stale QA draft')), 'Read_request')
}
definition.actions = {
  Init_decision: initialize('decision', 'Object', { passed: false, reason: 'Validation did not complete' }),
  Init_committed: after(initialize('committed', 'Float', 0), 'Init_decision'),
  Init_expenses: after(initialize('expenseTotal', 'Float', 0), 'Init_committed'),
  Init_invalid: after(initialize('invalidAmounts', 'Boolean', false), 'Init_expenses'),
  Validate: after({ type: 'Scope', actions: {
    Exact_request: condition(`@and(${submitEnabled ? `or(equals(triggerBody()?['text'],'${requestId}'),equals(triggerBody()?['text'],'${requestId}|submit'))` : `equals(triggerBody()?['text'],'${requestId}')`},not(empty(${caller})))`, requestActions, deny('Caller or request outside QA scope'))
  } }, 'Init_invalid'),
  Respond: after({ type: 'Response', kind: 'PowerApp', inputs: {
    statusCode: 200,
    body: { result: "@string(if(equals(actions('Validate')?['status'],'Succeeded'),variables('decision'),json('{\"passed\":false,\"reason\":\"Validation failed\"}')))" },
    schema: { type: 'object', properties: { result: { title: 'result', type: 'string', 'x-ms-content-hint': 'TEXT', 'x-ms-dynamically-added': true } } }
  } }, 'Validate', ['Succeeded', 'Failed', 'TimedOut', 'Skipped'])
}
if (submitEnabled) {
  // A synchronous Power Apps V2 Response cannot use trigger concurrency.
  // Claim the single allowed request/version via the audit primary key.
  // CreateRecord must fail on duplicate key; no retry/upsert is allowed.
  // A failed claim requires explicit reconciliation before resubmission.
  const write = (operationId, parameters) => ({
    type: 'OpenApiConnection',
    inputs: { host: { ...scaffold.inputs.host, operationId }, parameters, authentication: scaffold.inputs.authentication, retryPolicy: { type: 'none' } }
  })
  const snapshot = write('CreateRecord', {
    entityName: 'td_auditlogs',
    'item/td_auditlogid': claimId,
    'item/td_name': 'QA_POLICY_SUBMISSION_SNAPSHOT',
    'item/td_action': 'QA_POLICY_SUBMISSION_SNAPSHOT',
    'item/td_travelrequestid@odata.bind': `td_travelrequests(${requestId})`,
    // Keep each persisted string compact: the deployed database rejected a
    // 445-character JSON value despite the exported 2000-character metadata.
    'item/td_newvalue': `@concat('{"v":${previousVersion},"a":',string(variables('decision')?['amount']),',"t":',string(variables('decision')?['threshold']),',"c":',string(variables('decision')?['cap']),',"b":',string(variables('decision')?['budget']),',"u":',string(variables('decision')?['committed']),',"e":',string(variables('decision')?['expenseTotal']),',"o":',toLower(string(variables('decision')?['overBudget'])),',"f":',toLower(string(variables('decision')?['financeRequired'])),'}')`,
    'item/td_oldvalue': "@concat(variables('decision')?['policyId'],'|',formatDateTime(variables('decision')?['effectiveFrom'],'yyyy-MM-dd'),'|',if(empty(variables('decision')?['effectiveUntil']),'',formatDateTime(variables('decision')?['effectiveUntil'],'yyyy-MM-dd')),'|',toLower(string(variables('decision')?['active'])))",
    'item/td_flowrunid': "@workflow()?['run']?['name']",
    'item/td_correlationid': "@workflow()?['run']?['name']",
    'item/td_occurredon': '@utcNow()', 'item/td_severity': 795710400
  })
  const update = write('UpdateOnlyRecord', {
    entityName: 'td_travelrequests', recordId: requestId,
    'item/td_status': 795710001, 'item/td_submissionversion': nextVersion,
    'item/td_policyid@odata.bind': "@concat('td_travelpolicys(',variables('decision')?['policyId'],')')",
    'item/td_overbudget': "@variables('decision')?['overBudget']",
    'item/td_idempotencykey': `${requestId}-v${nextVersion}`, 'item/td_submittedon': '@utcNow()',
    ...(previousVersion > 0 ? { 'item/td_lastflowrunid': '' } : {})
  })
  definition.actions.Submit_if_requested = after(condition(
    `@and(equals(triggerBody()?['text'],'${requestId}|submit'),equals(actions('Validate')?['status'],'Succeeded'),equals(variables('decision')?['passed'],true))`,
    {
      Read_before_submit: get('td_travelrequests', requestId, 'td_status,td_submissionversion,modifiedon'),
      Read_budget_before_submit: after(get('td_departments', `@${dept}`, 'td_annualbudget,_transactioncurrencyid_value,modifiedon'), 'Read_before_submit'),
      Still_current: after(condition(
        `@and(equals(${field('Read_before_submit','td_status')},${editableStatus}),equals(${field('Read_before_submit','td_submissionversion')},${previousVersion}),equals(${field('Read_before_submit','modifiedon')},${req('modifiedon')}),not(empty(${field('Read_department','modifiedon')})),equals(${field('Read_budget_before_submit','modifiedon')},${field('Read_department','modifiedon')}),equals(${field('Read_budget_before_submit','td_annualbudget')},${budget}))`,
        {
          Save_policy_snapshot: snapshot,
          Submit_request: after(update, 'Save_policy_snapshot'),
          Mark_submitted: after({ type: 'Compose', inputs: { submitted: true, requestId, version: nextVersion } }, 'Submit_request')
        }, deny('Draft or budget changed during validation')), 'Read_budget_before_submit')
    }, {}), 'Validate', ['Succeeded', 'Failed', 'TimedOut', 'Skipped'])
  definition.actions.Respond.runAfter = { Submit_if_requested: ['Succeeded', 'Failed', 'TimedOut', 'Skipped'] }
  definition.actions.Respond.inputs.body.result = `@string(if(equals(triggerBody()?['text'],'${requestId}|submit'),if(equals(actions('Submit_if_requested')?['status'],'Succeeded'),if(equals(actions('Mark_submitted')?['status'],'Succeeded'),setProperty(variables('decision'),'submitted',true),if(and(equals(actions('Validate')?['status'],'Succeeded'),equals(variables('decision')?['passed'],false)),variables('decision'),json('{"passed":false,"reason":"Submit not completed"}'))),json('{"passed":false,"reason":"Submit failed; refresh request before retry"}')),if(equals(actions('Validate')?['status'],'Succeeded'),variables('decision'),json('{"passed":false,"reason":"Validation failed"}'))))`
}
const actionNames = new Set()
function checkActions(actions) {
  for (const [name, action] of Object.entries(actions)) {
    assert.ok(!actionNames.has(name), `Duplicate action name: ${name}`)
    assert.ok(name.length <= 80, `Action name too long: ${name}`)
    actionNames.add(name)
    if (action.actions) checkActions(action.actions)
    if (action.else?.actions) checkActions(action.else.actions)
  }
}
checkActions(definition.actions)
fs.writeFileSync(output, JSON.stringify(flow, null, 2) + '\n', { flag: 'wx' })
