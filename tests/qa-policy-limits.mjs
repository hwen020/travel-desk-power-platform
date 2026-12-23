import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {editLimits} from '../scripts/qa-policy-limits.mjs'
const id=randomUUID(),modified='2026-12-22T12:00:00.000Z'
const cmd='policy-limits|'+id+'|'+modified+'|15000|5000'
const current={id,modified,department:'d',currency:'USD',active:true,from:'2026-01-01',
  until:null,name:'Isolated policy',cap:10000,threshold:3000,hotelCap:3000,etag:'v1'}
function fixture({role='Administrator',version='v1',rows=[current],audit=true,success=true}={}){
  const committed=[]
  return {committed,transaction:async work=>{
    const pending=[]
    const result=await work({
      principal:()=>({id:'a',objectId:'a',active:true,role,approvedBusinessRole:true,
        environment:'qa',policyDepartments:['d']}),
      lockPolicyAndDepartment:()=>({current,department:{environment:'qa',id:'d',currency:'USD'},
        observedVersion:version,policies:{complete:true,rows}}),
      updateIfMatch:(key,etag,changes)=>{
        assert.equal(key,id); assert.equal(etag,'v1')
        if(success)pending.push(changes)
        return success
      },
      audit:event=>{pending.push(event);return audit}
    })
    if(result.saved)committed.push(...pending)
    return result
  }}
}
test('writes only limits with the matching audit',async()=>{
  const s=fixture()
  assert.deepEqual(await editLimits(cmd,s),{saved:true,policyId:id})
  assert.deepEqual(s.committed[0],{cap:15000,threshold:5000})
  assert.deepEqual(s.committed[1].changes,s.committed[0])
})
test('denies wrong role, overlap, stale server version and missed conditional write',async()=>{
  for(const opts of [{role:'Employee'},{version:'v0'},{success:false},{rows:[current,{...current,id:randomUUID()}]}]){
    const s=fixture(opts)
    assert.equal((await editLimits(cmd,s)).saved,false)
    assert.equal(s.committed.length,0)
  }
})
test('invalid fields, stale date and excess precision fail closed',async()=>{
  for(const input of [cmd+'|admin',cmd.replace('15000','1.5'),cmd.replace('15000','5'),cmd.replace('2026','2024')]){
    const s=fixture()
    assert.equal((await editLimits(input,s)).saved,false)
    assert.equal(s.committed.length,0)
  }
})
test('failed audit rolls back changes',async()=>{
  const s=fixture({audit:false})
  await assert.rejects(editLimits(cmd,s),/audit failed/)
  assert.equal(s.committed.length,0)
})
