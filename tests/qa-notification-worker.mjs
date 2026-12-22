import test from 'node:test'
import assert from 'node:assert/strict'
import { processNotification } from '../scripts/qa-notification-worker.mjs'

function fixture(send) {
  let row = { requestId: 'synthetic', version: 2, state: 'pending', failures: 0 }, revision = 0, sends = 0
  return { async readQueue() { return { row: { ...row }, etag: revision } },
    async updateQueue(id, observed, next) { if (observed !== revision) return 'STALE_RECONCILE'; row = next; revision++; return 'UPDATED' },
    async readRequest() { return { version: 2, status: 'Approved' } },
    async verifyRecipient() { return true },
    async send() { sends++; await send?.() },
    count() { return sends }
  }
}
test('concurrent workers claim once and deliver once', async () => {
  const io = fixture()
  const outcomes = await Promise.all([processNotification('same', io), processNotification('same', io)])
  assert.ok(outcomes.includes('SENT'))
  assert.equal(io.count(), 1)
  assert.equal((await io.readQueue()).row.state, 'sent')
})
test('ambiguous send cannot be automatically replayed', async () => {
  const io = fixture(() => { throw Error('timeout') })
  assert.equal(await processNotification('same', io), 'reconcile')
  assert.equal(await processNotification('same', io), 'NOT_READY')
  assert.equal(io.count(), 1)
})

test('pre-dispatch faults back off twice and then stop', async () => {
  const io = fixture(() => { throw Object.assign(Error('offline'), { definitelyNotSent: true }) })
  assert.equal(await processNotification('test', io, 0), 'retry')
  assert.equal(await processNotification('test', io, 59999), 'NOT_READY')
  assert.equal(await processNotification('test', io, 60000), 'retry')
  assert.equal(await processNotification('test', io, 179999), 'NOT_READY')
  assert.equal(await processNotification('test', io, 180000), 'reconcile')
  assert.equal(await processNotification('test', io, 999999), 'NOT_READY')
  assert.equal(io.count(), 3)
})

test('stale or unauthorized queue entries cannot dispatch', async () => {
  const io = fixture()
  assert.equal(await processNotification('test', { ...io, readRequest: async () => ({version: 1, status: 'Approved'}) }), 'STALE')
  assert.equal(await processNotification('test', { ...io, verifyRecipient: async () => false }), 'UNAUTHORIZED')
  assert.equal(io.count(), 0)
})
