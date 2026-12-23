import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {saveSyntheticPolicy,delegatedDataverse} from '../scripts/qa-policy-service.mjs'
const cfg={org:uuid(),department:uuid(),actor:uuid(),adminRole:uuid(),currency:uuid(),isolated:true,roleReviewComplete:true,approved:true}
const record=uuid()
const command={operation:'create',id:null,etag:null,name:'TD-QA-POLICY-fixture',cap:20000,threshold:10000,hotelCap:8000,active:true,from:'2027-01-01',until:'2027-01-31'}
function harness(opts={}){
  const writes=[]
  const client={
    get:async path=>{
      if(path==='WhoAmI')return {OrganizationId:cfg.org,UserId:uuid()}
      if(path.startsWith('systemusers('))return {isdisabled:false,azureactivedirectoryobjectid:cfg.actor,systemuserroles_association:opts.denied?[]:[{roleid:cfg.adminRole}]}
      if(writes.length) {
        const b=writes.at(-1).body
        const [,fields,event]=b.split('\r\n').filter(x=>x.startsWith('{')).map(x=>JSON.parse(x))
        if(path.startsWith('td_travelpolicys('))return {...fields,td_travelpolicyid:event.td_correlationid,
          _td_departmentid_value:cfg.department,_transactioncurrencyid_value:cfg.currency,
          '@odata.etag':opts.stale?'W/"7"':'W/"9"',...opts.readback}
        if(path.startsWith('td_auditlogs(')){
          if(opts.noAudit)throw Error('unavailable')
          return {...event,td_auditlogid:event.td_name.slice('QA_POLICY_'.length),...opts.evidence}
        }
        if(path.startsWith('td_departments(') && !opts.noAdvance)return {td_name:'TD-QA-POLICY-isolated','@odata.etag':'W/"8"'}
        if(!path.startsWith('td_departments('))throw Error('unexpected verification query')
      }
      if(path.startsWith('td_departments('))return {td_name:'TD-QA-POLICY-isolated','@odata.etag':'W/"4"',_transactioncurrencyid_value:cfg.currency}
      if(!path.startsWith('td_travelpolicys?'))throw new Error('scope')
      return {value:opts.existing?[{td_name:command.name,td_travelpolicyid:record,'@odata.etag':'W/"7"',td_active:true,td_requestcap:100,td_dailyhotelcap:80,td_singleapprovalthreshold:90,td_effectivefrom:command.from,td_effectiveuntil:command.until,_td_departmentid_value:cfg.department,_transactioncurrencyid_value:cfg.currency}]:[]}
    },
    batch:async b=>{writes.push(b);if(opts.timeout)throw new Error('uncertain');return opts.result??'HTTP/1.1 204 No Content\r\n'.repeat(3)}
  }
  return {writes,run:patch=>saveSyntheticPolicy(client,cfg,{...command,...patch})}
}
test('synthetic creation, department lock and independent audit in a single changeset',async()=>{
  const h=harness()
  assert.ok((await h.run({})).saved)
  const [b]=h.writes
  assert.equal((b.body.match(/If-None-Match: \*/g)||[]).length,2)
  assert.match(b.body,/If-Match: W\/"4"/)
  assert.match(b.body,/QA_POLICY_CREATE/)
  assert.match(b.body,/"td_singleapprovalthreshold":100/)
})
const update={operation:'update',id:record,etag:'W/"7"'}
test('update, disable and enable preserve policy ETag and audit',async()=>{
  for(const active of [false,true]){
    const h=harness({existing:true})
    assert.ok((await h.run({...update,active})).saved)
    assert.match(h.writes[0].body,/If-Match: W\/"7"/)
    assert.ok(h.writes[0].body.includes('"td_active":'+active))
    assert.match(h.writes[0].body,/QA_POLICY_UPDATE/)
  }
})
test('denies invalid cap, dates, money and non-QA names without dispatch',async()=>{
  const h=harness()
  for(const patch of [{threshold:20001},{cap:0},{hotelCap:-1},{cap:1.2},{until:'2026-12-31'},{from:'2027-02-29'},{name:'Other'}])
    assert.equal((await h.run(patch)).saved,false)
  assert.equal(h.writes.length,0)
})
test('wrong principal and overlap fail closed',async()=>{
  const h=harness({denied:true})
  assert.equal((await h.run({role:'Administrator'})).reason,'DENIED')
  assert.equal(h.writes.length,0)
  assert.equal((await harness({existing:true}).run({})).reason,'OVERLAP')
})
test('version conflict before and during dispatch, no retry on timeout',async()=>{
  const h=harness({existing:true})
  assert.equal((await h.run({...update,etag:'W/"6"'})).reason,'CONFLICT')
  assert.equal(h.writes.length,0)
  assert.equal((await harness({result:'HTTP/1.1 412 Precondition Failed'}).run({})).reason,'CONFLICT')
  const timed=harness({timeout:true})
  assert.equal((await timed.run({})).reason,'RECONCILE')
  assert.equal(timed.writes.length,1)
})
test('refuse unapproved origins and missing caller credentials',async()=>{
  assert.throws(()=>delegatedDataverse('http://example.invalid',()=>null))
  await assert.rejects(delegatedDataverse('https://fixture.crm.dynamics.com',()=>null).get('WhoAmI'))
})
test('exported money ceiling and synthetic audit identity',async()=>{
  const h=harness()
  for(const patch of [{cap:100000000001},{hotelCap:100000000001},{name:command.name+' '}])
    assert.equal((await h.run(patch)).reason,'INVALID')
  assert.equal(h.writes.length,0)
  const result=await h.run({cap:100000000000})
  assert.ok(result.saved)
  const event=JSON.parse(h.writes[0].body.split('\r\n').find(l=>l.startsWith('{"td_name":"QA_POLICY_')))
  assert.equal(JSON.parse(event.td_newvalue).id,result.policyId)
  assert.equal((await harness({existing:true}).run({active:false})).reason,'DUPLICATE')
})
test('scoped read then limits edit preserves server fields and rejects stale versions',async()=>{
  const h=harness({existing:true})
  const read=await h.run({operation:'read',id:record})
  assert.equal(read.policy.id,record)
  assert.equal(h.writes.length,0)
  const patch={operation:'limits',id:record,cap:23000,threshold:8000,active:false,name:'ignored'}
  assert.equal((await h.run({...patch,etag:'W/"3"'})).reason,'CONFLICT')
  assert.equal(h.writes.length,0)
  assert.equal((await h.run({...patch,etag:read.policy.etag})).saved,true)
  assert.match(h.writes[0].body,/"td_active":true/)
  assert.match(h.writes[0].body,/"td_requestcap":230/)
  assert.doesNotMatch(h.writes[0].body,/ignored/)
  assert.equal((await harness({denied:true}).run({operation:'read',id:record})).reason,'DENIED')
})
test('a successful batch alone cannot confirm the policy, audit or department lock',async()=>{
  for(const opts of [{stale:true},{noAudit:true},{noAdvance:true},{readback:{td_requestcap:1}},
                     {evidence:{td_newvalue:'{}'}},{evidence:{td_actorobjectid:uuid()}}]){
    const h=harness({existing:true,...opts})
    const x=await h.run(update)
    assert.equal(x.saved,false)
    assert.equal(x.reason,'RECONCILE')
    assert.equal(h.writes.length,1)
  }
})
