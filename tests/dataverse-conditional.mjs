import test from 'node:test'
import assert from 'node:assert/strict'
import { conditionalDataverse } from '../scripts/dataverse-conditional.mjs'

const id = '00000000-0000-0000-0000-000000000001'
test('create-only and observed-version updates require server preconditions', async () => {
  const calls = []
  const api = conditionalDataverse(async (path, options) => { calls.push({ path, options }); return { status: 412 } })
  assert.equal(await api.createOnce('td_auditlogs', id, { td_action: 'QA_APPROVAL_CLAIM' }), 'EXISTS_RECONCILE')
  assert.equal(calls[0].options.headers['If-None-Match'], '*')
  assert.equal(await api.updateObserved('td_travelrequests', id, 'W/"123"', { td_status: 795710003 }), 'STALE_RECONCILE')
  assert.equal(calls[1].options.headers['If-Match'], 'W/"123"')
  await assert.rejects(api.updateObserved('td_travelrequests', id, '*', {}))
  assert.equal(calls.length, 2)
})

test('ambiguous transport failures are never retried automatically', async () => {
  let count = 0
  const api = conditionalDataverse(async () => { count++; throw Error('timeout') })
  await assert.rejects(api.createOnce('td_auditlogs', id, {}), /timeout/)
  assert.equal(count, 1)
})
