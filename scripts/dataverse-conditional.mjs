import assert from 'node:assert/strict'

// Caller supplies an authenticated request transport. This adapter is not
// wired into the cloud Flow yet. It deliberately never retries a write.
export function conditionalDataverse(send) {
  const recordPath = (table, id) => {
    assert.ok(['td_auditlogs', 'td_approvalrecords', 'td_travelrequests'].includes(table))
    assert.match(id, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i)
    return `/api/data/v9.2/${table}(${id})`
  }
  return {
    async createOnce(table, id, fields) {
      const result = await send(recordPath(table, id), {
        method: 'PATCH', headers: { 'If-None-Match': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(fields)
      })
      if (result.status === 412) return 'EXISTS_RECONCILE'
      if (result.status === 204 || result.status === 201) return 'CREATED'
      throw new Error(`Create outcome requires reconciliation: HTTP ${result.status}`)
    },
    async updateObserved(table, id, etag, fields) {
      assert.match(etag, /^W\/"[^"\r\n]+"$/)
      const result = await send(recordPath(table, id), {
        method: 'PATCH', headers: { 'If-Match': etag, 'Content-Type': 'application/json' }, body: JSON.stringify(fields)
      })
      if (result.status === 412 || result.status === 404) return 'STALE_RECONCILE'
      if (result.status === 204 || result.status === 200) return 'UPDATED'
      throw new Error(`Update outcome requires reconciliation: HTTP ${result.status}`)
    }
  }
}
