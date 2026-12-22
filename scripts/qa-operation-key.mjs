import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

// Stable Dataverse primary IDs for a request/version/operation. A CreateRecord
// collision is a signal to reconcile the existing row, never to overwrite it.
export function operationId(requestId, version, operation) {
  assert.match(requestId, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i)
  assert.ok(Number.isSafeInteger(version) && version > 0)
  assert.ok(['approval-claim', 'manager-history', 'finance-history', 'notification'].includes(operation))
  const bytes = createHash('sha256').update(`travel-desk:v1:${requestId.toLowerCase()}:${version}:${operation}`).digest().subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x80
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

// Recovery is driven by independently read durable evidence. An ambiguous
// approval creation or email send must never automatically create a second one.
export function recoveryDecision({ version, currentVersion, status, claim, approval, history, notification }) {
  if (version !== currentVersion) return 'STALE_VERSION'
  if (['Approved', 'Rejected', 'Returned'].includes(status)) {
    if (!history) return 'MANUAL_RECONCILIATION'
    return notification === 'sent' ? 'COMPLETE' : notification === 'unknown' ? 'RECONCILE_NOTIFICATION' : 'RESUME_NOTIFICATION'
  }
  if (!['Pending Manager', 'Pending Finance'].includes(status)) return 'NOT_ACTIONABLE'
  if (!claim) return 'CLAIM'
  if (history) return 'RESUME_STATE_UPDATE'
  if (approval === 'completed') return 'RESUME_HISTORY'
  if (approval === 'pending') return 'WAIT_EXISTING_APPROVAL'
  return 'RECONCILE_APPROVAL'
}

// State transition for a durable queue row. Persist with the observed Dataverse
// ETag (If-Match) before invoking any side effect. Only a positively established
// pre-send failure is eligible for an automatic retry.
export function queueFailure(row, { error, definitelyNotSent, now = Date.now() }) {
  assert.ok(Number.isSafeInteger(row.failures) && row.failures >= 0)
  const failures = row.failures + 1
  const retry = definitelyNotSent === true && failures < 3
  return { ...row, failures, state: retry ? 'retry' : 'reconcile',
    error: String(error).slice(0, 100),
    nextRetry: retry ? new Date(now + 60_000 * 2 ** (failures - 1)).toISOString() : null }
}

export function queueReady(row, now = Date.now()) {
  return row.state === 'pending' || (row.state === 'retry' && row.failures < 3 &&
    row.nextRetry != null && Date.parse(row.nextRetry) <= now)
}
