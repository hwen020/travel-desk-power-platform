import test from 'node:test'
import assert from 'node:assert/strict'
import { authorizeCase, authorizeReceipt, validatePolicyWrite } from '../scripts/qa-access-contract.mjs'

const emp = { active:true, id:'e', department:'d', environment:'qa', role:'Employee', allowedLibrary:'l' }
const draft = { employee:'e', department:'d', environment:'qa', version:0, id:'r', status:'Draft' }
test('draft checks include owner, department, version and environment', () => {
  assert.ok(authorizeCase(emp,draft,null,'editDraft'))
  for (const patch of [{employee:'x'},{environment:'p'},{department:'x'},{status:'Approved'},{version:1}])
    assert.equal(authorizeCase(emp,{...draft,...patch},null,'editDraft'),false)
  assert.equal(authorizeCase(emp,draft,null,'changeStatus'),false)
  assert.equal(authorizeCase({...emp,role:'Administrator'},draft,null,'editDraft'),false)
  assert.equal(authorizeCase({}, {}, null, 'read'),false)
})
for (const role of ['Manager','Finance']) test(role+' assignment expires and never authorizes direct decision writes', () => {
  const subject={...emp,id:'a',role}
  const row={...draft,version:1,status:'Pending '+role}
  const grant={request:'r',stage:role,principal:'a',version:1,active:true,environment:'qa',approval:'n',expires:10}
  assert.ok(authorizeCase(subject,row,grant,'openNativeApproval',9))
  assert.equal(authorizeCase(subject,row,grant,'read',10),false)
  assert.equal(authorizeCase(subject,row,grant,'approve',9),false)
  assert.equal(authorizeCase(subject,{...row,employee:'a'},grant,'read',9),false)
  for (const patch of [{principal:'x'},{version:2},{stage:'wrong'},{request:'x'},{active:false},{approval:null}])
    assert.equal(authorizeCase(subject,row,{...grant,...patch},'read',9),false)
})
test('receipt requires independent file authorization', () => {
  const file={itemId:1,request:'r',environment:'qa',library:'l',itemGrantFor:'e',anonymous:false}
  assert.ok(authorizeReceipt(emp,draft,null,file,1))
  for (const patch of [{itemId:0},{request:'b'},{anonymous:true},{library:'x'},{itemGrantFor:'x'}])
    assert.equal(authorizeReceipt(emp,draft,null,{...file,...patch},1),false)
})
const admin={...emp,id:'a',role:'Administrator',policyDepartments:['d']}
const dep={environment:'qa',id:'d',currency:'USD'}
const policy={id:null,department:'d',name:'QA',currency:'USD',active:true,from:'2026-01-01',
  until:'2026-02-01',threshold:100,cap:100,hotelCap:80}
const all={complete:true,rows:[]}
test('administration requires trusted scope and a current ETag', () => {
  assert.equal(validatePolicyWrite(emp,dep,null,null,policy,all),'DENIED')
  assert.equal(validatePolicyWrite(admin,dep,null,null,policy,all),'VALIDATED')
  const row={...policy,id:'p',etag:'v2'}
  assert.equal(validatePolicyWrite(admin,dep,row,'v1',row,all),'CONFLICT')
  assert.equal(validatePolicyWrite(admin,dep,row,'v2',row,{complete:true,rows:[row]}),'VALIDATED')
  assert.equal(validatePolicyWrite(admin,dep,null,null,policy,{...all,complete:false}),'INCOMPLETE')
})
test('policy overlap uses inclusive dates, open ends and minor units', () => {
  const check=(patch,list=all)=>validatePolicyWrite(admin,dep,null,null,{...policy,...patch},list)
  for (const patch of [{name:' '},{threshold:101},{cap:10.02},{hotelCap:-1},{from:'2026-02-29'},{until:'2025-12-31'}])
    assert.equal(check(patch),'INVALID')
  const other={...policy,id:'another',from:'2026-02-01',until:null}
  const next={complete:true,rows:[other]}
  assert.equal(check({},next),'OVERLAP')
  assert.equal(check({until:'2026-01-31'},next),'VALIDATED')
  assert.equal(check({active:false},next),'VALIDATED')
  assert.equal(check({currency:'other'}),'SCOPE')
})
