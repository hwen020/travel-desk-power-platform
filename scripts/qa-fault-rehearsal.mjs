import { conditionalDataverse } from './dataverse-conditional.mjs'
import { processNotification } from './qa-notification-worker.mjs'
// Run only inside the private Dataverse QA web resource built from this module.
// The caller supplies authorized fixture IDs in the private deployment package.
export async function connectRehearsal(config, output, send = fetch) {
  const { user, organization, request, number, intent, test, events } = config
  const requireOk = (ok, reason) => { if (!ok) throw new Error(reason) }
  const base = '/api/data/v9.2/'
  const get = async path => {
    const r = await send(base + path, { headers: { Accept: 'application/json' }, redirect: 'error' })
    requireOk(r.ok, 'Read failed ' + r.status)
    return r.json()
  }
  const who = await get('WhoAmI')
  requireOk(who.UserId === user && who.OrganizationId === organization, 'Unexpected account or environment')
  requireOk(/^TD-QA-EMP-[a-f0-9]+-CLAIM$/.test(number), 'Wrong fixture')
  const queuePath = id => 'td_auditlogs(' + id + ')?$select=td_newvalue,td_action,td_correlationid,_td_travelrequestid_value'
  const original = await get(queuePath(intent))
  requireOk(original.td_action === 'QA_NOTIFICATION_QUEUE' && original._td_travelrequestid_value === request, 'Missing linked intent')
  const check = async () => {
    const r = await get('td_travelrequests(' + request + ')?$select=td_name,td_status,td_submissionversion')
    requireOk(r.td_name === number && r.td_status === 795710003 && r.td_submissionversion === 1, 'Wrong parent')
    return { status: 'Approved', version: 1 }
  }
  await check()
  const keys = new Set([test, ...events])
  requireOk(keys.size === 7 && !keys.has(intent) && !keys.has(request), 'Key collision')
  const transport = conditionalDataverse(async (path, options) => {
    requireOk([...keys].some(id => path === base+'td_auditlogs('+id+')'), 'Write outside test cohort')
    const response = await send(path, { ...options, redirect: 'error' })
    output(Object.hasOwn(options.headers, 'If-Match') ? 'If-Match' : 'If-None-Match', response.status)
    return response
  })
  const create = (id, action, data) => transport.createOnce('td_auditlogs', id, {
    td_name: action, td_action: action, td_newvalue: JSON.stringify(data),
    td_correlationid: test, td_severity: 795710401, td_occurredon: new Date().toISOString()
  })
  const inspect = async () => {
    const value = await get(queuePath(test))
    requireOk(value.td_action === 'QA_FAULT_QUEUE' && value.td_correlationid === test, 'Unknown queue')
    const row = JSON.parse(value.td_newvalue)
    return { row: { ...row, requestId: request, version: 1 }, etag: value['@odata.etag'] }
  }
  const update = (id, etag, row) => {
    const { state, failures, nextRetry, error } = row
    return transport.updateObserved('td_auditlogs', id, etag, { td_newvalue: JSON.stringify({ state, failures, nextRetry, error }) })
  }
  const io = {
    readQueue: inspect, readRequest: check, updateQueue: update,
    verifyRecipient: async () => (await get('WhoAmI')).UserId === user,
    send: async () => {
      // Intentional pre-dispatch exception. No external transport or real recipient.
      throw Object.assign(new Error('Injected pre-dispatch fault'), { definitelyNotSent: true })
    }
  }
  return {
    async initialize() {
      const fields = { state: 'pending', failures: 0 }
      const first = await create(test,'QA_FAULT_QUEUE',fields)
      const second = await create(test,'QA_FAULT_QUEUE',fields)
      requireOk(second === 'EXISTS_RECONCILE', 'Expected duplicate refusal')
      output('Conditional creation',first,second)
      const observed = await inspect()
      requireOk(observed.row.state === 'pending', 'Already initialized')
      const move = () => update(test, observed.etag, {state:'unknown',failures:0})
      const both = await Promise.all([move(),move()])
      requireOk(both.includes('UPDATED') && both.includes('STALE_RECONCILE'), 'Expected ETag conflict')
      output('Competing writes', ...both)
      const blocked = await processNotification(test,io)
      requireOk(blocked === 'NOT_READY','Partial write not fenced')
      await create(events[0],'QA_FAULT_PARTIAL',{state:'unknown',blocked})
      output('Stopped after claim',blocked)
    },
    async resume() {
      const {row,etag} = await inspect()
      requireOk(row.state === 'unknown' && row.failures === 0, 'Manual review required')
      const event = await get(queuePath(events[0]))
      requireOk(event.td_correlationid === test && event.td_action === 'QA_FAULT_PARTIAL', 'No prior stop')
      await create(events[1],'QA_FAULT_RECOVERY',{decision:'no transport configured',state:'resume'})
      requireOk(await update(test,etag,{state:'pending',failures:0}) === 'UPDATED','Recovery conflict')
      output('Manual recovery','pending')
    },
    async attempt() {
      const result = await processNotification(test,io)
      const {row} = await inspect()
      if (['retry','reconcile'].includes(result)) {
        await create(events[row.failures+1],'QA_FAULT_ATTEMPT',{failures:row.failures,state:row.state})
      }
      output('Delivery disabled',result,'failures',row.failures)
    },
    async verify() {
      const {row} = await inspect()
      requireOk(row.failures === 3 && row.state === 'reconcile','Retries incomplete')
      requireOk(await processNotification(test,io) === 'NOT_READY','Unexpected retry')
      const live = await get(queuePath(intent))
      requireOk(original.td_newvalue === live.td_newvalue && original['@odata.etag'] === live['@odata.etag'], 'Original intent changed')
      await create(events[5],'QA_FAULT_STOP',{state:'reconcile',automaticRetry:false})
      output('Reconciliation required','3 failures, no further dispatch, original intent unchanged')
    }
  }
}
