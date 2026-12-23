import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID as uid,randomBytes} from 'node:crypto'
import {handoff,pendingNotice,assignedRows} from '../scripts/qa-handoff.mjs'
import {protect,recover} from '../scripts/protect-qa-backup.mjs'
const r={id:uid(),environment:uid(),employee:uid(),manager:uid(),department:uid(),cents:5315,currency:'USD',version:1,created:5,synthetic:true,status:'Pending Manager',etag:'v2'}
const snapshot={...r,event:'QA_POLICY_SUBMISSION_SNAPSHOT'}
function setup(patch={}){
  const claims=new Set(),created=[]
  const io={
    approvedScope:async()=>({isolated:true,enabled:true,environment:r.environment,start:4}),
    load:async()=>({complete:true,request:joined,managerActive:true,authorizedManager:r.manager,...patch}),
    claimIfAbsent:async k=>{if(claims.has(k))return 'EXISTS';claims.add(k);return 'CREATED'},
    createNativeOnce:async a=>{created.push(a);return uid()},
    bindApproval:async()=>true
  }
  return {io,claims,created}
}
test('status fields derive from matching snapshots only',()=>{
  for(const cents of [5315,4825,101]){
    const n=pendingNotice({...r,cents},{...snapshot,cents})
    assert.equal(n.body,'USD '+(cents/100).toFixed(2)+' | Pending Manager | v1 | No action required.')
  }
  for(const x of [{id:uid()},{version:2},{employee:uid()},{environment:uid()},{cents:4}])
    assert.throws(()=>pendingNotice(r,{...snapshot,...x}))
})
test('deny old event, wrong environment, incomplete evidence, self approval, existing or stale case',async()=>{
  for(const e of [{created:1},{environment:uid()},{version:2}]){
    const h=setup()
    await handoff({...r,...e},h.io)
    assert.equal(h.claims.size,0)
  }
  for(const patch of [{complete:false},{nativeApproval:uid()},{history:true},{managerActive:false},{authorizedManager:uid()},{request:{...r,manager:r.employee},authorizedManager:r.employee}]){
    const h=setup(patch)
    assert.equal(await handoff(r,h.io),'HOLD')
    assert.equal(h.created.length,0)
  }
})
test('simultaneous delivery and event replay share one claim',async()=>{
  const h=setup()
  const attempt=()=>handoff(r,h.io)
  assert.deepEqual((await Promise.all([attempt(),attempt()])).sort(),['RECONCILE','WAIT_EXISTING_APPROVAL'])
  assert.equal(await attempt(),'RECONCILE')
  assert.equal(h.created.length,1)
})
test('changed request after claim and uncertain native dispatch never cause a retry',async()=>{
  const h=setup(),read=h.io.load
  h.io.load=async()=>({...await read(),request:{...joined,etag:h.claims.size?'v3':'v2'}})
  assert.equal(await handoff(r,h.io),'RECONCILE')
  assert.equal(h.created.length,0)
  const k=setup()
  k.io.bindApproval=async()=>{throw Error('timeout')}
  for(let i=0;i<2;i++)assert.equal(await handoff(r,k.io),'RECONCILE')
  assert.equal(k.created.length,1)
})
test('no workbench projection for the wrong role, inactive assignment, wrong request or expired grant',()=>{
  for(const role of ['Manager','Finance']){
    const subject={active:true,role,id:uid(),environment:r.environment}
    const request={...r,status:'Pending '+role}
    const assignment={active:true,principal:subject.id,request:r.id,environment:r.environment,version:1,stage:role,approval:uid(),expires:50}
    const pairs=[{request,assignment}]
    assert.equal(assignedRows(subject,pairs,49).length,1)
    assert.equal(assignedRows(subject,pairs,50).length,0)
    for(const other of ['Employee','Administrator',role==='Finance'?'Manager':'Finance'])assert.deepEqual(assignedRows({...subject,role:other},pairs,1),[])
    for(const a of [{principal:uid()},{active:false},{request:uid()},{version:2}])
      assert.deepEqual(assignedRows(subject,[{request,assignment:{...assignment,...a}}],1),[])
  }
})
test('authenticated backup round trip and wrong key refusal',()=>{
  const key=randomBytes(32),data=randomBytes(512)
  const blob=protect(data,key)
  assert.deepEqual(recover(blob,key),data)
  assert.throws(()=>recover(blob,randomBytes(32)))
  assert.throws(()=>recover(blob.subarray(0,-1),key))
})
import {wrapKey,unwrapKey} from '../scripts/portable-qa-key.mjs'
test('offline key transfer uses separate passphrase and authenticated key file',()=>{
  const key=randomBytes(32),pass=randomBytes(48)
  const wrapped=wrapKey(key,pass)
  assert.deepEqual(unwrapKey(wrapped,pass),key)
  assert.throws(()=>unwrapKey(wrapped,randomBytes(48)))
  assert.throws(()=>wrapKey(key,Buffer.alloc(0)))
})
import {reconcilePending} from '../scripts/qa-handoff.mjs'
const joined={...r,policyId:uid(),auditId:r.id,auditRequest:r.id,operation:r.id+'-v1',
  event:snapshot.event,active:true,start:'2026-12-22',end:'2026-12-23',fromDate:'2026-12-01',until:null,
  employeeObject:uid(),managerObject:uid(),managerActive:true,
  snapshot:{v:0,a:53.15,t:1000,c:5000,b:1500,u:268.75,e:0,o:false,f:false}}
joined.auditPolicy=joined.policyId
test('v19 draft snapshot is promoted only for the matching v1 request',()=>{
  const result=reconcilePending(joined)
  assert.equal(result.routable,true)
  assert.match(pendingNotice(joined,result.snapshot).body,/53\.15/)
  for(const patch of [{auditId:uid()},{auditRequest:uid()},{auditPolicy:uid()},{active:false},{operation:'other'},
    {until:'2026-12-22'},{version:2},{start:'2026-02-30'},{cents:5316}]){
    assert.equal(reconcilePending({...joined,...patch}).valid,false)
  }
})
test('reject changed decision, invalid amounts or budget flags',()=>{
  for(const patch of [{a:53.151},{e:56},{f:true},{u:1500},{t:50},{v:1},{b:null},{o:0}])
    assert.equal(reconcilePending({...joined,snapshot:{...joined.snapshot,...patch}}).valid,false)
})
test('valid snapshot cannot substitute for independent routing identities',()=>{
  const blocked=reconcilePending({...joined,employeeObject:null,manager:null})
  assert.equal(blocked.valid,true)
  assert.deepEqual(blocked.missing,['EMPLOYEE_OBJECT','MANAGER'])
  const finance={...joined,snapshot:{...joined.snapshot,u:1500,o:true,f:true}}
  assert.deepEqual(reconcilePending(finance).missing,['FINANCE'])
  assert.equal(reconcilePending({...finance,financeObject:joined.managerObject,financeActive:true}).routable,false)
  assert.equal(reconcilePending({...finance,financeObject:uid(),financeActive:true}).routable,true)
})
test('a pending event cannot claim if resource identity is absent or changes before native routing',async()=>{
  const a=setup({request:{...joined,employeeObject:null}})
  assert.equal(await handoff(r,a.io),'HOLD')
  assert.equal(a.claims.size,0)
  for(const changed of [{managerObject:uid()},{snapshot:{...joined.snapshot,u:25}}]){
    const h=setup(),read=h.io.load
    h.io.load=async()=>({...await read(),request:h.claims.size?{...joined,...changed}:joined})
    assert.equal(await handoff(r,h.io),'RECONCILE')
    assert.equal(h.created.length,0)
  }
})
