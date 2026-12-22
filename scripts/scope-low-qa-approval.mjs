import assert from 'node:assert/strict'
import fs from 'node:fs'
import { operationId } from './qa-operation-key.mjs'

const [, , input, output, recordId, requestNumber, versionArg = '1', claimId = recordId] = process.argv
assert.match(recordId ?? '', /^[0-9a-f-]{36}$/i)
assert.match(requestNumber ?? '', /^TD-QA-EMP-[a-z0-9-]+$/i)
const version = Number(versionArg)
assert.ok(version === 1 || version === 2)
assert.match(claimId, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i)
assert.ok(version === 1 || claimId !== recordId, 'Resubmission requires a distinct snapshot ID')
const original = fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, '')
const flow = JSON.parse(original)
const definition = flow.properties.definition
const trigger = Object.values(definition.triggers)[0]
const filter = trigger.inputs.parameters['subscriptionRequest/filterexpression']
const scope = /^td_travelrequestid eq ([0-9a-f-]{36}) and td_name eq '(TD-QA-[a-z0-9-]+)' and td_status eq 795710001 and td_submissionversion eq 1$/i.exec(filter)
assert.ok(scope)
assert.equal(trigger.runtimeConfiguration.concurrency.runs, 1)
const scoped = original.replaceAll(scope[1], recordId).replaceAll(scope[2], requestNumber)
const candidate = JSON.parse(version === 1 ? scoped : scoped
  .replaceAll('td_submissionversion eq 1', `td_submissionversion eq ${version}`)
  .replaceAll("?['td_submissionversion'],1)", `?['td_submissionversion'],${version})`)
  .replaceAll('submission version 1.', `submission version ${version}.`)
  .replaceAll('-V1-', `-V${version}-`)
  .replaceAll('approval (synthetic)', `approval v${version} (synthetic)`))
const def = candidate.properties.definition
const newTrigger = Object.values(def.triggers)[0]
newTrigger.inputs.parameters['subscriptionRequest/filterexpression'] += ' and td_submissionversion eq 0'
const get = def.actions.Get_a_row_by_ID
const guard = def.actions.Condition
const snapshot = "json(toLower(first(body('Read_snapshot')?['value'])?['td_newvalue']))"
const policySnapshot = "split(first(body('Read_snapshot')?['value'])?['td_oldvalue'],'|')"
const request = key => `body('Get_a_row_by_ID')?['${key}']`
def.actions.Read_snapshot = {
  type: 'OpenApiConnection',
  runAfter: { Get_a_row_by_ID: ['Succeeded'] },
  inputs: {
    ...get.inputs,
    host: { ...get.inputs.host, operationId: 'ListRecords' },
    parameters: {
      entityName: 'td_auditlogs',
      '$filter': `td_auditlogid eq ${claimId} and _td_travelrequestid_value eq ${recordId} and td_action eq 'QA_POLICY_SUBMISSION_SNAPSHOT'`,
      '$select': 'td_newvalue,td_oldvalue', '$top': 2
    }
  }
}
guard.runAfter = { Read_snapshot: ['Succeeded'] }
const oldGuard = guard.expression.equals[0]
assert.ok(oldGuard.startsWith('@and('))
guard.expression.equals[0] = `@and(${oldGuard.slice(1)},equals(length(body('Read_snapshot')?['value']),1),equals(${snapshot}?['v'],${version - 1}),equals(${snapshot}?['a'],${request('td_estimatedamount')}),equals(first(${policySnapshot}),${request('_td_policyid_value')}),equals(toLower(last(${policySnapshot})),'true'),equals(${snapshot}?['o'],${request('td_overbudget')}))`
const steps = guard.actions.QA_process.actions
const claim = steps.Update_a_row
const claimKey = operationId(recordId, version, 'approval-claim')
steps.Claim_approval = {
  type: 'OpenApiConnection', runAfter: {}, inputs: {
    ...get.inputs, host: { ...get.inputs.host, operationId: 'CreateRecord' },
    retryPolicy: { type: 'none' }, parameters: {
      entityName: 'td_auditlogs', 'item/td_auditlogid': claimKey,
      'item/td_name': 'QA_APPROVAL_CLAIM', 'item/td_action': 'QA_APPROVAL_CLAIM',
      'item/td_newvalue': '{"state":"claimed","failures":0}',
      'item/td_travelrequestid@odata.bind': `td_travelrequests(${recordId})`,
      'item/td_flowrunid': "@workflow()?['run']?['name']",
      'item/td_correlationid': `${recordId}-v${version}`,
      'item/td_occurredon': '@utcNow()', 'item/td_severity': 795710400
    }
  }
}
claim.runAfter = { Claim_approval: ['Succeeded'] }
const managerGuard = steps.Manager_verified.expression.equals[0]
steps.Manager_verified.expression.equals[0] = `@and(${managerGuard.slice(1)},equals(body('Manager_readback')?['td_estimatedamount'],${snapshot}?['a']),equals(body('Manager_readback')?['_td_policyid_value'],first(${policySnapshot})))`
steps.Manager_verified.actions.Manager_decision.actions.Finance_required.expression.equals[0] =
  `@or(greater(body('Manager_readback')?['td_estimatedamount'],${snapshot}?['t']),equals(body('Manager_readback')?['td_overbudget'],true))`
// The actual Dataverse Approval Record primary name is limited to 40 chars.
// Keep the full request number on its parent lookup and title.
function shortenHistory(actions) {
  for (const action of Object.values(actions)) {
    const parameters = action.inputs?.parameters
    if (parameters?.entityName === 'td_approvalrecords') {
      const name = parameters['item/td_name']
      assert.ok(typeof name === 'string' && name.startsWith(requestNumber))
      parameters['item/td_name'] = name.replace(requestNumber, `QA-${recordId.slice(0, 8)}`)
      assert.ok(parameters['item/td_name'].length <= 40)
      const stage = parameters['item/td_stage']
      assert.ok(stage === 795710200 || stage === 795710201)
      parameters['item/td_approvalrecordid'] = operationId(recordId, version,
        stage === 795710200 ? 'manager-history' : 'finance-history')
      action.inputs.retryPolicy = { type: 'none' }
    }
    if (action.actions) shortenHistory(action.actions)
    if (action.else?.actions) shortenHistory(action.else.actions)
  }
}
shortenHistory(def.actions)

// A terminal transition persists a single notification intent. Retain the
// existing deferred audit as evidence; no email is sent by this candidate.
const notificationKey = operationId(recordId, version, 'notification')
function addOutbox(actions) {
  for (const [name, action] of Object.entries(actions)) {
    if (name.endsWith('_notification_deferred')) {
      const parameters = action.inputs.parameters
      assert.equal(parameters['item/td_action'], 'QA_NOTIFICATION_DEFERRED')
      const queueName = name.replace('_notification_deferred', '_notification_queue')
      actions[queueName] = {
        ...structuredClone(action), inputs: {
          ...action.inputs, retryPolicy: { type: 'none' }, parameters: {
            ...parameters, 'item/td_auditlogid': notificationKey,
            'item/td_name': 'QA_NOTIFICATION_QUEUE', 'item/td_action': 'QA_NOTIFICATION_QUEUE',
            'item/td_newvalue': '{"state":"pending","failures":0}',
            'item/td_correlationid': `${recordId}-v${version}`
          }
        }
      }
      action.runAfter = { [queueName]: ['Succeeded'] }
    }
    if (action.actions) addOutbox(action.actions)
    if (action.else?.actions) addOutbox(action.else.actions)
  }
}
addOutbox(guard.actions.QA_process.actions)

// Record failure separately, never rewrite the winning claim from a losing
// duplicate run. The native approval/history must be reconciled before retry.
const failure = guard.actions.QA_failure.actions.Failure_audit
failure.inputs.parameters['item/td_newvalue'] = '{"state":"reconcile","failures":1,"error":"workflow failed or timed out","nextRetry":null}'
fs.writeFileSync(output, JSON.stringify(candidate, null, 2) + '\n', { flag: 'wx' })
