import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { completeLinkedQa } from '../scripts/complete-linked-qa.mjs'

const id = '00000000-0000-0000-0000-000000000001'
const name = 'TD-QA-TEST'
const mailbox = 'owner@example.invalid'
const filter = `td_travelrequestid eq ${id} and td_name eq '${name}' and td_status eq 795710001 and td_submissionversion eq 1 and td_submissionversion eq 0`
const action = (operationId, parameters) => ({
  type: 'OpenApiConnection', inputs: { host: { operationId }, parameters }
})
const baseline = () => ({
  properties: { connectionReferences: {}, definition: {
    triggers: { changed: { runtimeConfiguration: { concurrency: { runs: 1 } },
      inputs: { parameters: { 'subscriptionRequest/entityname': 'td_travelrequest',
        'subscriptionRequest/message': 3, 'subscriptionRequest/filterexpression': filter } } } },
    actions: {
      Get_a_row_by_ID: action('GetItem', { recordId: id }),
      Condition: { actions: {
        Update_a_row: action('UpdateOnlyRecord', { recordId: id }),
        Start_and_wait_for_an_approval: action('StartAndWaitForAnApproval', {
          'WebhookApprovalCreationInput/assignedTo': mailbox,
          'WebhookApprovalCreationInput/enableReassignment': true
        }),
        Add_a_new_row: action('CreateRecord', { 'item/td_travelrequestid@odata.bind': `td_travelrequests(${id})` })
      } }
    }
  } }
})
function flatten(object, items = []) {
  if (!object || typeof object !== 'object') return items
  if (object.inputs?.host?.operationId) items.push(object)
  for (const value of Object.values(object)) flatten(value, items)
  return items
}

test('preserves exact hold filter and maps approval stages and actual response fields', () => {
  const original = baseline()
  const result = completeLinkedQa(original)
  assert.equal(result.properties.definition.triggers.changed.inputs.parameters['subscriptionRequest/filterexpression'], filter)
  const actions = flatten(result)
  const approvals = actions.filter(a => a.inputs.host.operationId === 'StartAndWaitForAnApproval')
  assert.equal(approvals.length, 2)
  for (const a of approvals) {
    assert.equal(a.inputs.parameters['WebhookApprovalCreationInput/assignedTo'], mailbox)
    assert.equal(a.inputs.parameters['WebhookApprovalCreationInput/enableReassignment'], false)
  }
  const history = actions.filter(a => a.inputs.parameters.entityName === 'td_approvalrecords')
  assert.deepEqual(history.map(a => a.inputs.parameters['item/td_stage']), [795710200, 795710201])
  for (const a of history) {
    const p = a.inputs.parameters
    assert.match(p['item/td_decision'], /^@if\(/)
    assert.match(p['item/td_approvedat'], /responseDate/)
    assert.match(p['item/td_approverobjectid'], /responder.*id/)
    assert.equal(p['item/td_travelrequestid@odata.bind'], `td_travelrequests(${id})`)
  }
  assert.equal(actions.filter(a => a.inputs.host.operationId === 'SendEmailV2').length, 0)
  assert.equal(actions.filter(a => a.inputs.parameters['item/td_action'] === 'QA_NOTIFICATION_DEFERRED').length, 4)
  assert.equal(original.properties.definition.actions.Condition.actions.Start_and_wait_for_an_approval.inputs.parameters['WebhookApprovalCreationInput/enableReassignment'], true)
})

test('conditional mail is confined to the previously approved mailbox and stages have final updates', () => {
  const result = completeLinkedQa(baseline(), { outlookReference: 'qa_outlook' })
  const actions = flatten(result)
  const emails = actions.filter(a => a.inputs.host.operationId === 'SendEmailV2')
  assert.equal(emails.length, 4)
  for (const a of emails) assert.equal(a.inputs.parameters['emailMessage/To'], mailbox)
  assert.ok(actions.some(a => a.inputs.parameters['item/td_status'] === 795710002))
  assert.ok(actions.some(a => a.inputs.parameters['item/td_status'] === 795710003))
  assert.ok(actions.some(a => typeof a.inputs.parameters['item/td_status'] === 'string' && a.inputs.parameters['item/td_status'].includes('795710005')))
})

test('refuses widened scope, wrong record and multiple approval recipients', () => {
  const changed = baseline()
  changed.properties.definition.triggers.changed.inputs.parameters['subscriptionRequest/filterexpression'] = filter.replace(' and td_submissionversion eq 0', '')
  assert.throws(() => completeLinkedQa(changed))
  const wrong = baseline()
  wrong.properties.definition.actions.Get_a_row_by_ID.inputs.parameters.recordId = 'other'
  assert.throws(() => completeLinkedQa(wrong))
  const recipients = baseline()
  recipients.properties.definition.actions.Condition.actions.Start_and_wait_for_an_approval.inputs.parameters['WebhookApprovalCreationInput/assignedTo'] += ';other@example.invalid'
  assert.throws(() => completeLinkedQa(recipients))
})

test('retargets every record operation to one separate QA request', () => {
  const target = { recordId: '00000000-0000-0000-0000-000000000002', requestNumber: 'TD-QA-REJECTION' }
  const result = completeLinkedQa(baseline(), { target })
  const serialized = JSON.stringify(result)
  assert.ok(!serialized.includes(id))
  assert.ok(!serialized.includes(name))
  assert.match(serialized, /td_submissionversion eq 1 and td_submissionversion eq 0/)
  assert.match(serialized, /TD-QA-REJECTION - Finance approval/)
})

test('accepts a generated employee request number without widening the exact filter', () => {
  const target = { recordId: '00000000-0000-0000-0000-000000000003', requestNumber: 'TD-QA-EMP-a1b2c3d4e5f6' }
  const result = completeLinkedQa(baseline(), { target })
  const actual = result.properties.definition.triggers.changed.inputs.parameters['subscriptionRequest/filterexpression']
  assert.equal(actual, `td_travelrequestid eq ${target.recordId} and td_name eq '${target.requestNumber}' and td_status eq 795710001 and td_submissionversion eq 1 and td_submissionversion eq 0`)
  assert.throws(() => completeLinkedQa(baseline(), { target: { ...target, requestNumber: "TD-QA-EMP-' or true" } }))
})

test('version two isolates the original approval and binds a distinct policy snapshot', () => {
  const original = completeLinkedQa(baseline())
  original.properties.definition.triggers.changed.inputs.parameters['subscriptionRequest/filterexpression'] =
    filter.replace(' and td_submissionversion eq 0', '')
  const target = '00000000-0000-0000-0000-000000000002'
  const claim = '00000000-0000-0000-0000-000000000003'
  const number = 'TD-QA-EMP-abcdef0123456789'
  const directory = mkdtempSync(join(tmpdir(), 'travel-approval-test-'))
  const input = join(directory, 'input.json')
  const output = join(directory, 'output.json')
  try {
    writeFileSync(input, JSON.stringify(original))
    execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/scope-low-qa-approval.mjs', import.meta.url)),
      input, output, target, number, '2', claim])
    const definition = JSON.parse(readFileSync(output, 'utf8')).properties.definition
    assert.equal(definition.triggers.changed.inputs.parameters['subscriptionRequest/filterexpression'],
      `td_travelrequestid eq ${target} and td_name eq '${number}' and td_status eq 795710001 and td_submissionversion eq 2 and td_submissionversion eq 0`)
    assert.match(definition.actions.Read_snapshot.inputs.parameters.$filter, new RegExp(`td_auditlogid eq ${claim} and _td_travelrequestid_value eq ${target}`))
    const guard = definition.actions.Condition
    assert.match(guard.expression.equals[0], /td_submissionversion'\],2\)/)
    assert.match(guard.expression.equals[0], /\?\['v'\],1\)/)
    const manager = guard.actions.QA_process.actions.Manager_verified
    const processActions = guard.actions.QA_process.actions
    assert.equal(processActions.Claim_approval.inputs.host.operationId, 'CreateRecord')
    assert.ok(processActions.Claim_approval.inputs.parameters['item/td_auditlogid'])
    assert.deepEqual(processActions.Update_a_row.runAfter, { Claim_approval: ['Succeeded'] })
    const historyKeys = flatten(definition).filter(a => a.inputs.parameters.entityName === 'td_approvalrecords')
      .map(a => a.inputs.parameters['item/td_approvalrecordid'])
    assert.equal(new Set(historyKeys).size, 2)
    assert.ok(historyKeys.every(Boolean))
    const outbox = flatten(definition).filter(a => a.inputs.parameters['item/td_action'] === 'QA_NOTIFICATION_QUEUE')
    assert.equal(outbox.length, 4)
    assert.equal(new Set(outbox.map(a => a.inputs.parameters['item/td_auditlogid'])).size, 1)
    assert.ok(outbox.every(a => a.inputs.retryPolicy.type === 'none'))
    assert.match(manager.expression.equals[0], /td_submissionversion'\],2\)/)
    const finance = manager.actions.Manager_decision.actions.Finance_required.actions.Finance_verified
    assert.match(finance.expression.equals[0], /td_submissionversion'\],2\)/)
    assert.ok(flatten(definition).filter(a => a.inputs.parameters.entityName === 'td_approvalrecords')
      .every(a => a.inputs.parameters['item/td_name'].includes('-V2-')))
  } finally {
    for (const file of [input, output]) {
      try { unlinkSync(file) } catch (error) { if (error.code !== 'ENOENT') throw error }
    }
    rmdirSync(directory)
  }
})
