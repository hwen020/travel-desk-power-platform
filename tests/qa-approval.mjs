import test from 'node:test'
import assert from 'node:assert/strict'
import { rehearse } from '../scripts/rehearse-qa.mjs'

const grant = { id:'fictional', version:1, manager:'m@example.invalid',
  finance:'f@example.invalid', requestor:'r@example.invalid' }
const row = { ...grant, run:'mock', status:'Pending Manager', amount:10, threshold:10, overBudget:false }
const link = { id:row.id, version:1, run:row.run }
function mock(replies = {}, fail) {
  const events = []
  const claims = new Set()
  function record(name, key, ...args) {
    assert.deepEqual(key, link)
    events.push([name, ...args])
    if (fail === name) throw Error(name)
  }
  return { events,
    claim(id, version) {
      const key = JSON.stringify([id, version])
      if (claims.has(key)) return false
      claims.add(key)
      return true
    },
    wait(key, stage, actor) {
      record(stage, key, actor)
      return { link:key, stage, actor, outcome:'Approve', ...replies[stage] }
    },
    ...Object.fromEntries(['history','status','notify','audit'].map(name =>
      [name, (...args) => record(name, ...args)]))
  }
}

test('default deny and exact scope before any side effect', async () => {
  const io = {}
  await assert.rejects(rehearse(row, io), {code:'ERR_ASSERTION'})
  for (const change of [{id:'other'}, {version:2}, {status:'Draft'}, {manager:'x'},
    {finance:'x'}, {requestor:'x'}, {overBudget:null}, {threshold:NaN}]) {
    await assert.rejects(rehearse({...row,...change}, io, [grant]), {code:'ERR_ASSERTION'})
  }
})
for (const [name, change, replies, stages, outcome] of [
  ['at threshold', {}, {}, ['manager'], 'Approved'],
  ['above threshold', {amount:11}, {}, ['manager','finance'], 'Approved'],
  ['over budget', {overBudget:true}, {finance:{outcome:'Reject'}}, ['manager','finance'], 'Rejected'],
  ['manager stops finance', {amount:11}, {manager:{outcome:'Reject'}}, ['manager'], 'Rejected'],
  ['return', {}, {manager:{outcome:'Reject',comments:'RETURN: edit'}}, ['manager'], 'Returned']
]) test(name, async () => {
  const io = mock(replies)
  assert.equal(await rehearse({...row,...change}, io, [grant]), outcome)
  const expected = []
  for (const stage of stages) {
    if (stage === 'finance') expected.push(['status','Pending Finance'])
    expected.push([stage, grant[stage]], ['history',stage,grant[stage],
      replies[stage]?.outcome ?? 'Approve', replies[stage]?.comments])
  }
  assert.deepEqual(io.events, [...expected,['status',outcome],['notify',grant.requestor,outcome]])
})
for (const reply of [{actor:'other'}, {link:{...link,run:'other'}}, {stage:'finance'}, {outcome:'Timeout'}])
  test('invalid reply ' + Object.keys(reply)[0], async () => {
    const io = mock({manager:reply})
    await assert.rejects(rehearse(row,io,[grant]))
    assert.deepEqual(io.events, [['manager',grant.manager],['audit','manager']])
  })
for (const fail of ['manager','history','status','notify']) test('failure at '+fail, async () => {
  const io = mock({},fail)
  await assert.rejects(rehearse(row,io,[grant]), {message:fail})
  assert.deepEqual(io.events.at(-1), ['audit',({notify:'Outlook',status:'final status'})[fail] ?? fail])
  assert.equal(await rehearse({...row,run:'retry'},io,[grant]), 'Duplicate')
  assert.equal(io.events.filter(e=>e[0]==='notify').length, Number(fail==='notify'))
})
