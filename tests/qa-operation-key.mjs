import test from 'node:test'
import assert from 'node:assert/strict'
import { operationId, recoveryDecision, queueFailure, queueReady } from '../scripts/qa-operation-key.mjs'

const id = '00000000-0000-0000-0000-000000000001'
test('persistent primary IDs are stable and distinct across stage and version', () => {
  const keys = [1, 2].flatMap(version => ['approval-claim', 'manager-history', 'finance-history', 'notification']
    .map(stage => operationId(id, version, stage)))
  assert.equal(new Set(keys).size, 8)
  assert.equal(keys[0], operationId(id, 1, 'approval-claim'))
  assert.match(keys[0], /^[0-9a-f-]{36}$/)
  assert.throws(() => operationId(id, 0, 'approval-claim'))
})

test('recovery never automatically creates an approval or sends an ambiguous notification twice', () => {
  const pending = { version: 2, currentVersion: 2, status: 'Pending Manager', claim: true }
  assert.equal(recoveryDecision({ ...pending, currentVersion: 3 }), 'STALE_VERSION')
  assert.equal(recoveryDecision({ ...pending, claim: false }), 'CLAIM')
  assert.equal(recoveryDecision(pending), 'RECONCILE_APPROVAL')
  assert.equal(recoveryDecision({ ...pending, approval: 'pending' }), 'WAIT_EXISTING_APPROVAL')
  assert.equal(recoveryDecision({ ...pending, approval: 'completed' }), 'RESUME_HISTORY')
  assert.equal(recoveryDecision({ ...pending, history: true }), 'RESUME_STATE_UPDATE')
  assert.equal(recoveryDecision({ ...pending, status: 'Approved', history: true, notification: 'unknown' }), 'RECONCILE_NOTIFICATION')
  assert.equal(recoveryDecision({ ...pending, status: 'Approved', history: true, notification: 'sent' }), 'COMPLETE')
})

test('notification retry is bounded and ambiguous sends require reconciliation', () => {
  const now = Date.parse('2027-01-01T00:00:00Z')
  const initial = { state: 'pending', failures: 0 }
  const first = queueFailure(initial, { error: 'pre-send configuration error', definitelyNotSent: true, now })
  assert.equal(first.state, 'retry')
  assert.equal(queueReady(first, now), false)
  assert.equal(queueReady(first, now + 60_000), true)
  const ambiguous = queueFailure(first, { error: 'timeout', definitelyNotSent: false, now })
  assert.equal(ambiguous.state, 'reconcile')
  assert.equal(queueReady(ambiguous, now + 600_000), false)
  const third = queueFailure({ ...first, failures: 2 }, { error: 'failed', definitelyNotSent: true, now })
  assert.equal(third.state, 'reconcile')
  assert.equal(third.nextRetry, null)
})
