import test from 'node:test'
import assert from 'node:assert/strict'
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
