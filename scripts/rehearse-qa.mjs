import { strict as assert } from 'node:assert'

// Offline contract only. No tenant data, connectors or default grants.
export async function rehearse(row, io, grants = []) {
  const { id, version, run, amount, threshold, overBudget } = row
  const link = { id, version, run }
  const matches = grants.filter(g => g.id === id && g.version === version)
  assert.equal(matches.length, 1)
  const grant = matches[0]
  assert.ok(id && run && Number.isSafeInteger(version) && version > 0)
  assert.equal(row.status, 'Pending Manager')
  assert.ok([amount, threshold].every(n => Number.isFinite(n) && n >= 0))
  assert.equal(typeof overBudget, 'boolean')
  for (const role of ['manager', 'finance', 'requestor']) {
    assert.match(grant[role], /^[^\s,;<>@]+@[^\s,;<>@]+$/)
    assert.equal(row[role], grant[role])
  }
  const routes = { ...grant }
  if (!await io.claim(id, version)) return 'Duplicate'
  let step = 'manager'
  try {
    for (const stage of amount > threshold || overBudget ? ['manager', 'finance'] : ['manager']) {
      if (stage === 'finance') {
        step = 'pending finance'
        await io.status(link, 'Pending Finance')
      }
      step = stage
      const reply = await io.wait(link, stage, routes[stage])
      assert.deepEqual(reply.link, link)
      assert.equal(reply.stage, stage)
      assert.equal(reply.actor, routes[stage])
      assert.ok(['Approve', 'Reject'].includes(reply.outcome))
      step = 'history'
      await io.history(link, stage, reply.actor, reply.outcome, reply.comments)
      if (reply.outcome === 'Reject') {
        return await finish(reply.comments?.startsWith('RETURN:') ? 'Returned' : 'Rejected')
      }
    }
    return await finish('Approved')
  } catch (error) {
    await io.audit(link, step)
    throw error
  }
  async function finish(status) {
    step = 'final status'
    await io.status(link, status)
    step = 'Outlook'
    await io.notify(link, routes.requestor, status)
    return status
  }
}
