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
