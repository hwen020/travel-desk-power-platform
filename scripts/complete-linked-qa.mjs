import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

// Apply only to the exported, disabled synthetic QA flow. No tenant identities
// or record identifiers are embedded in this source.
export function completeLinkedQa(original, { outlookReference, threshold = 1000, target } = {}) {
  const flow = structuredClone(original)
  const definition = flow.properties.definition
  const trigger = Object.values(definition.triggers)[0]
  assert.equal(Object.keys(definition.triggers).length, 1)
  const filter = trigger.inputs.parameters['subscriptionRequest/filterexpression']
  const scope = /^td_travelrequestid eq ([\da-f-]{36}) and td_name eq '(TD-QA-[A-Z0-9-]+)' and td_status eq 795710001 and td_submissionversion eq 1 and td_submissionversion eq 0$/i.exec(filter)
  assert.ok(scope, 'Expected the exact disabled QA checkpoint filter')
  const [, sourceRecordId, sourceRequestNumber] = scope
  const { recordId, requestNumber } = target ?? { recordId: sourceRecordId, requestNumber: sourceRequestNumber }
  assert.match(recordId, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i)
  assert.match(requestNumber, /^TD-QA-[A-Za-z0-9-]+$/)
  assert.equal(trigger.runtimeConfiguration.concurrency.runs, 1)
  assert.equal(trigger.inputs.parameters['subscriptionRequest/entityname'], 'td_travelrequest')
  assert.equal(trigger.inputs.parameters['subscriptionRequest/message'], 3)
  assert.ok(Number.isFinite(threshold) && threshold >= 0)
  const get = definition.actions.Get_a_row_by_ID
  const existing = definition.actions.Condition.actions
  const claim = existing.Update_a_row
  const approval = existing.Start_and_wait_for_an_approval
  const history = existing.Add_a_new_row
  assert.equal(get.inputs.parameters.recordId, sourceRecordId)
  assert.equal(claim.inputs.parameters.recordId, sourceRecordId)
  assert.equal(history.inputs.parameters['item/td_travelrequestid@odata.bind'], `td_travelrequests(${sourceRecordId})`)
  get.inputs.parameters.recordId = recordId
  trigger.inputs.parameters['subscriptionRequest/filterexpression'] = filter
    .replace(sourceRecordId, recordId).replace(sourceRequestNumber, requestNumber)
  const assigned = approval.inputs.parameters['WebhookApprovalCreationInput/assignedTo']
  assert.match(assigned, /^[^\s,;@<>']+@[^\s,;@<>']+$/)
  const run = "@workflow()?['run']?['name']"
  const field = (action, key) => `body('${action}')?['${key}']`
  const reply = (action, key) => `first(body('${action}')?['responses'])?['${key}']`
  const responder = action => `${reply(action, 'responder')}?['email']`
  const outcome = action => field(action, 'outcome')
  const comment = action => `coalesce(${reply(action, 'comments')},'')`
  const returned = action => `startsWith(${comment(action)},'RETURN:')`
  const after = (name, states = ['Succeeded']) => name ? { [name]: states } : {}
  const bind = `td_travelrequests(${recordId})`
  const connector = (template, dependency, parameters) => ({
    ...structuredClone(template),
    runAfter: after(dependency),
    inputs: { ...structuredClone(template.inputs), parameters }
  })
  const getRow = dependency => connector(get, dependency, get.inputs.parameters)
  const update = (dependency, fields) => connector(claim, dependency, {
    entityName: 'td_travelrequests', recordId, accept: 'application/json;odata.metadata=minimal',
    ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`item/${key}`, value]))
  })
  const create = (dependency, table, fields) => connector(history, dependency, {
    entityName: table, accept: 'application/json;odata.metadata=minimal',
    ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`item/${key}`, value]))
  })
  const condition = (dependency, expression, actions, otherwise = {}) => ({
    type: 'If', runAfter: after(dependency), expression: { equals: [`@${expression}`, '@true'] },
    actions, else: { actions: otherwise }
  })
  const audit = (dependency, action, correlation, severity = 795710400) => create(dependency, 'td_auditlogs', {
    td_name: action, td_action: action, 'td_travelrequestid@odata.bind': bind,
    td_flowrunid: run, td_correlationid: correlation, td_occurredon: '@utcNow()', td_severity: severity
  })
  const terminate = dependency => ({
    type: 'Terminate', runAfter: after(dependency),
    inputs: { runStatus: 'Failed', runError: { code: 'QAApprovalValidation', message: 'QA request or response validation failed' } }
  })
  const responseValid = (action, read, status) => [
    `equals(${field(read, 'td_status')},${status})`,
    `equals(${field(read, 'td_submissionversion')},1)`,
    `equals(${field(read, 'td_name')},'${requestNumber}')`,
    `equals(${field(read, 'td_lastflowrunid')},workflow()?['run']?['name'])`,
    `equals(length(body('${action}')?['responses']),1)`,
    `equals(toLower(coalesce(${responder(action)},'')),'${assigned.toLowerCase()}')`,
    `or(equals(${outcome(action)},'Approve'),equals(${outcome(action)},'Reject'))`
  ].join(',')
  const approvalAction = (dependency, stage) => {
    const params = structuredClone(approval.inputs.parameters)
    params['WebhookApprovalCreationInput/title'] = `${requestNumber} - ${stage} approval (synthetic)`
    params['WebhookApprovalCreationInput/details'] = `Synthetic QA only. Record ${recordId}, submission version 1. No real travel or cost.`
    params['WebhookApprovalCreationInput/enableReassignment'] = false
    return { ...connector(approval, dependency, params), limit: { timeout: 'P1D' } }
  }
  const approvalHistory = (dependency, stage, action) => create(dependency, 'td_approvalrecords', {
    td_name: `${requestNumber}-V1-${stage.toUpperCase()}`,
    td_stage: stage === 'Manager' ? 795710200 : 795710201,
    td_decision: `@if(equals(${outcome(action)},'Approve'),795710301,if(${returned(action)},795710302,795710303))`,
    td_approvedat: `@${reply(action, 'responseDate')}`,
    td_approverobjectid: `@${reply(action, 'responder')}?['id']`,
    td_comment: `@${comment(action)}`,
    'td_travelrequestid@odata.bind': bind
  })
  const notify = (dependency, status) => {
    if (!outlookReference) return {}
    return {
      type: 'OpenApiConnection', runAfter: after(dependency),
      inputs: {
        host: { apiId: '/providers/Microsoft.PowerApps/apis/shared_office365', connectionName: 'shared_office365', operationId: 'SendEmailV2' },
        parameters: { 'emailMessage/To': assigned, 'emailMessage/Subject': `${requestNumber} - ${status}`,
          'emailMessage/Body': `Synthetic QA request ${recordId}. Outcome: ${status}. No real travel or expense.` },
        authentication: "@parameters('$authentication')", retryPolicy: { type: 'none' }
      }
    }
  }
  function finish(prefix, dependency, status, action) {
    const statusValue = status === 'Approved' ? 795710003 : `@if(${returned(action)},795710004,795710005)`
    const updateName = `${prefix}_final_status`
    const logName = `${prefix}_audit`
    const outcomeName = status === 'Approved' ? 'Approved' : 'Rejected or Returned'
    const actions = {
      [updateName]: update(dependency, { td_status: statusValue, ...(status === 'Approved' ? {} : { td_returnreason: `@${comment(action)}` }) }),
      [logName]: audit(updateName, `QA_${prefix}_FINAL`, `@${field(action, 'name')}`)
    }
    if (outlookReference) {
      actions[`${prefix}_notify`] = notify(logName, outcomeName)
    } else {
      actions[`${prefix}_notification_deferred`] = audit(
        logName, 'QA_NOTIFICATION_DEFERRED', run, 795710401
      )
    }
    return actions
  }
  function invalid(stage, approvalName) {
    const name = `${stage}_invalid_response`
    return { [name]: audit(null, `QA_${stage}_INVALID_RESPONSE`, `@${field(approvalName, 'name')}`, 795710403),
      [`${stage}_stop`]: terminate(name) }
  }
  const financeActions = {
    Pending_finance: update(null, { td_status: 795710002 }),
    Finance_approval: approvalAction('Pending_finance', 'Finance'),
    Finance_readback: getRow('Finance_approval'),
    Finance_verified: condition('Finance_readback', `and(${responseValid('Finance_approval', 'Finance_readback', 795710002)})`, {
      Finance_history: approvalHistory(null, 'Finance', 'Finance_approval'),
      Finance_approval_id: audit('Finance_history', 'QA_FINANCE_DECISION', `@${field('Finance_approval', 'name')}`),
      Finance_decision: condition('Finance_approval_id', `equals(${outcome('Finance_approval')},'Approve')`,
        finish('Finance_approve', null, 'Approved', 'Finance_approval'),
        finish('Finance_reject', null, 'Rejected', 'Finance_approval'))
    }, invalid('Finance', 'Finance_approval'))
  }
  const manager = 'Start_and_wait_for_an_approval'
  const main = {
    Update_a_row: update(null, { td_lastflowrunid: run }),
    [manager]: approvalAction('Update_a_row', 'Manager'),
    Manager_readback: getRow(manager),
    Manager_verified: condition('Manager_readback', `and(${responseValid(manager, 'Manager_readback', 795710001)})`, {
      Add_a_new_row: approvalHistory(null, 'Manager', manager),
      Manager_approval_id: audit('Add_a_new_row', 'QA_MANAGER_DECISION', `@${field(manager, 'name')}`),
      Manager_decision: condition('Manager_approval_id', `equals(${outcome(manager)},'Approve')`, {
        Finance_required: condition(null, `or(greater(${field('Manager_readback', 'td_estimatedamount')},${threshold}),equals(${field('Manager_readback', 'td_overbudget')},true))`,
          financeActions, finish('Manager_approve', null, 'Approved', manager))
      }, finish('Manager_reject', null, 'Rejected', manager))
    }, invalid('Manager', manager))
  }
  const guard = definition.actions.Condition
  guard.expression = { equals: [
    `@and(equals(${field('Get_a_row_by_ID', 'td_status')},795710001),equals(${field('Get_a_row_by_ID', 'td_submissionversion')},1),equals(${field('Get_a_row_by_ID', 'td_name')},'${requestNumber}'),empty(${field('Get_a_row_by_ID', 'td_lastflowrunid')}),greater(coalesce(${field('Get_a_row_by_ID', 'td_estimatedamount')},0),0),not(empty(${field('Get_a_row_by_ID', 'td_destination')})),not(empty(${field('Get_a_row_by_ID', 'td_businesspurpose')})),not(empty(${field('Get_a_row_by_ID', 'td_startdate')})),not(empty(${field('Get_a_row_by_ID', 'td_enddate')})),lessOrEquals(ticks(coalesce(${field('Get_a_row_by_ID', 'td_startdate')},'9999-12-31T00:00:00Z')),ticks(coalesce(${field('Get_a_row_by_ID', 'td_enddate')},'0001-01-01T00:00:00Z'))))`,
    '@true'
  ] }
  guard.actions = {
    QA_process: { type: 'Scope', actions: main, runAfter: {} },
    QA_failure: { type: 'Scope', runAfter: after('QA_process', ['Failed', 'TimedOut']), actions: {
      Failure_audit: audit(null, 'QA_FLOW_FAILED', run, 795710402),
      Failure_stop: terminate('Failure_audit')
    } }
  }
  // Preserve the disabled trigger. A separate reviewed deployment must remove
  // the deliberately contradictory clause after connector validation.
  if (outlookReference) {
    assert.match(outlookReference, /^\w+$/)
    flow.properties.connectionReferences.shared_office365 = {
      connection: { connectionReferenceLogicalName: outlookReference },
      api: { name: 'shared_office365' }, runtimeSource: 'embedded'
    }
  }
  return flow
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , input, output, outlookReference, recordId, requestNumber] = process.argv
  assert.ok(input && output && input !== output, 'Provide original and distinct candidate paths')
  const original = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
  assert.equal(Boolean(recordId), Boolean(requestNumber), 'Provide both target GUID and request number')
  const candidate = completeLinkedQa(original, {
    outlookReference: outlookReference === '-' ? undefined : outlookReference,
    target: recordId ? { recordId, requestNumber } : undefined
  })
  fs.writeFileSync(output, JSON.stringify(candidate, null, 2) + '\n', { flag: 'wx' })
}
