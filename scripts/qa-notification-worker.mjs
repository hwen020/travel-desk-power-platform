import { queueFailure, queueReady } from './qa-operation-key.mjs'

// Adapter contract: readQueue returns { row, etag }; updateQueue must use the
// observed ETag and return UPDATED only on a confirmed server write. readRequest
// and verifyRecipient are independently authorized reads. The actual transport
// and scheduled trigger are supplied at deployment, never inferred here.
export async function processNotification(id, io, now = Date.now()) {
  const entry = await io.readQueue(id)
  if (!entry || !queueReady(entry.row, now)) return 'NOT_READY'
  const { row, etag } = entry
  const request = await io.readRequest(row.requestId)
  if (!request || request.version !== row.version || !(io.eligible ? io.eligible(row, request) : ['Approved', 'Rejected', 'Returned'].includes(request.status))) return 'STALE'
  if (!await io.verifyRecipient(row, request)) return 'UNAUTHORIZED'
  // Persist an ambiguous/in-flight state BEFORE sending. A crash after this
  // write requires inspection, even if the transport was never called.
  if (await io.updateQueue(id, etag, { ...row, state: 'unknown', nextRetry: null }) !== 'UPDATED') return 'CONFLICT'
  const claimed = await io.readQueue(id)
  if (!claimed || claimed.row.state !== 'unknown') return 'RECONCILE'
  const current = await io.readRequest(row.requestId)
  if (!current || current.version !== row.version || current.status !== request.status || !await io.verifyRecipient(row, current)) return 'RECONCILE'
  let receipt
  try {
    receipt = await io.send(row, current)
  } catch (error) {
    // A transport exception is ambiguous by default. Only a transport that
    // explicitly establishes that sending never started may mark it retryable.
    const failed = queueFailure(claimed.row, { error: error.message, definitelyNotSent: error.definitelyNotSent === true, now })
    return await io.updateQueue(id, claimed.etag, failed) === 'UPDATED' ? failed.state : 'RECONCILE'
  }
  return await io.updateQueue(id, claimed.etag, { ...claimed.row, state: 'sent', nextRetry: null, ...(receipt ? {receipt} : {}) }) === 'UPDATED' ? 'SENT' : 'RECONCILE'
}
