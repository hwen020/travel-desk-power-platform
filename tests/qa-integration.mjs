import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID as id} from 'node:crypto'
import {dispatch,queue,message,reconcile,sweep,action} from '../scripts/qa-dispatch.mjs'
import {command,request} from '../scripts/qa-runtime.mjs'
import {probe,runtime} from '../scripts/qa-host.mjs'

function fixture(){
  const org=id(),currency=id(),department=id(),employee=id(),manager=id(),rid=id()
  const roles=['Employee','Manager','Finance','Administrator']
  const oids=roles.map(()=>id()),users=roles.map(()=>id()),roleIds=roles.map(()=>id())
  const cfg={isolated:true,approved:true,roleReviewComplete:true,org,currency,department,source:id(),environment:id(),
    employees:[employee],requests:[rid],serviceUser:id(),worker:id(),actor:oids[3],adminRole:roleIds[3],defaultDeny:true,
    channel:'shared_outlook',enabled:true,connectionVerified:true,blockedKeys:[],approvedRecipients:['manager@example.invalid'],
    roles:Object.fromEntries(roles.map((k,i)=>[k,roleIds[i]])),
    people:Object.fromEntries(roles.map((role,i)=>[oids[i],{role,department,employee:[employee,manager][i]}]))}
  const rows=new Map()
  let stamp=0
  function put(path,data){rows.set(path,{...rows.get(path),...data,'@odata.etag':'W/"'+(++stamp)+'"'})}
  const event={id:rid,status:'Pending Manager',version:1}
  put('td_travelrequests('+rid+')',{td_name:'TD-QA-PAGES-123456789012345678',td_submissionversion:1,td_status:795710001,
    td_estimatedamount:53.15,_td_departmentid_value:department,_td_employeeid_value:employee,_transactioncurrencyid_value:currency})
  for(const [i,k] of [employee,manager].entries())put('td_employees('+k+')',{td_employeeid:k,td_role:roles[i],statecode:0,
    _td_departmentid_value:department,td_entraidobjectid:oids[i],_td_managerid_value:i?null:manager})
  put('td_departments('+department+')',{td_name:'TD-QA-POLICY-X',statecode:0,td_financeapproverobjectid:oids[2],_transactioncurrencyid_value:currency})
  const identity=i=>({systemuserid:users[i],isdisabled:false,azureactivedirectoryobjectid:oids[i],
    internalemailaddress:roles[i].toLowerCase()+'@example.invalid',systemuserroles_association:[{roleid:roleIds[i]}]})
  const db={
    async get(path){
      const [table,q]=path.split('?')
      const filter=new URLSearchParams(q).get('$filter')||''
      if(path==='WhoAmI')return {OrganizationId:org,UserId:cfg.serviceUser}
      if(table==='systemusers')return {value:[identity(oids.indexOf(filter.split(' ').at(-1)))]}
      if(table==='td_employees')return {value:[...rows.values()].filter(x=>x.td_employeeid && filter.includes(x.td_entraidobjectid))}
      if(table==='td_auditlogs')return {value:[rows.get(table+'('+filter.split(' ').at(-1)+')')].filter(Boolean)}
      if(table==='td_expenseitems' || table==='td_travelrequests')return {value:[]}
      if(table==='td_approvalrecords')return {value:[]}
      if(table==='td_travelpolicys')return {value:[...rows.values()].filter(x=>x.td_travelpolicyid)}
      assert(rows.has(table),table)
      return structuredClone(rows.get(table))
    },
    async batch({body}){
      const updates=body.split('PATCH /api/data/v9.2/').slice(1).map(part=>{
        const path=part.split(' ')[0],value=JSON.parse(part.split('\r\n\r\n')[1].split('\r\n')[0])
        const match=part.match(/If-Match: (.*)\r/),current=rows.get(path)
        const valid=match?current?.['@odata.etag']===match[1]:!current && part.includes('If-None-Match: *')
        const guid=path.split('(')[1].slice(0,-1)
        if(path.startsWith('td_auditlogs'))value.td_auditlogid=guid
        if(path.startsWith('td_travelpolicys'))Object.assign(value,{td_travelpolicyid:guid,_td_departmentid_value:department,_transactioncurrencyid_value:currency})
        return {path,value,valid}
      })
      if(updates.some(u=>!u.valid))return 'HTTP/1.1 412 Conflict'
      updates.forEach(u=>put(u.path,u.value))
      return 'HTTP/1.1 204 OK\r\n'.repeat(updates.length)
    }}
  function context(i){
    return {db,cfg,caller:{get:async path=>path==='WhoAmI'?{OrganizationId:org,UserId:users[i]}:identity(i)},
      assignments:async()=>[]}
  }
  cfg.watch=[event]
  return {cfg,event,db,rows,put,context,oids,employee,manager,users,roles}
}
async function ready(){
  const f=fixture()
  const mail=message(await request(f.db,f.cfg,f.event.id))
  f.cfg.allowedKeys=[mail.key]
  return {...f,mail}
}
test('one event and overlapping sweeps produce one provider invocation and correlated history',async()=>{
  const {cfg,event,db,rows,mail}=await ready()
  const sends=[]
  const deliver=async(channel,m)=>{sends.push(m);return {accepted:true,key:m.key,runId:'run1'}}
  await Promise.all(Array.from({length:6},()=>sweep(db,cfg,deliver)))
  assert.equal(await dispatch(db,cfg,event,deliver),'NOT_READY')
  assert.equal(sends.length,1)
  assert.equal(sends[0].to,'manager@example.invalid')
  assert.match(sends[0].body,/USD 53\.15 \| Pending Manager \| v1/)
  assert.equal((await queue(db,cfg).readQueue(mail.key)).row.receipt,'run1')
  assert.deepEqual([...rows.values()].filter(r=>r.td_action?.startsWith('QA_DISPATCH_')).map(r=>r.td_action),
    ['QA_DISPATCH_PENDING','QA_DISPATCH_UNKNOWN','QA_DISPATCH_SENT'])
})
test('timeout remains ambiguous until reviewed evidence and cannot auto resend',async()=>{
  const {cfg,event,db,mail}=await ready()
  let attempts=0
  const invoke=()=>dispatch(db,cfg,event,async()=>{attempts++;throw Error('timeout')})
  assert.equal(await invoke(),'reconcile')
  assert.equal(await invoke(),'NOT_READY')
  await assert.rejects(reconcile(db,cfg,mail.key,async()=>null))
  assert.equal(await reconcile(db,cfg,mail.key,async(key,fingerprint)=>({key,fingerprint,reviewed:true,accepted:true,matches:1,proof:'a'.repeat(64)})),'UPDATED')
  assert.equal(await invoke(),'NOT_READY')
  assert.equal(attempts,1)
})
test('pre-send outage has bounded backoff and no external side effects',async()=>{
  const {cfg,event,db}=await ready()
  cfg.connectionVerified=false
  const states=[]
  for(const now of [0,1,60000,180000,999999])states.push(await dispatch(db,cfg,event,null,now))
  assert.deepEqual(states,['retry','NOT_READY','retry','reconcile','NOT_READY'])
})
test('held intent, wrong recipient, version drift and protected historical key',async()=>{
  const {cfg,event,db,mail}=await ready()
  cfg.enabled=false
  assert.equal(await dispatch(db,cfg,event),'HELD')
  await assert.rejects(dispatch(db,cfg,{...event,version:2}),/STALE/)
  cfg.blockedKeys=[mail.key]
  await assert.rejects(dispatch(db,cfg,event),/DENIED/)
  cfg.blockedKeys=[]
  cfg.approvedRecipients=[]
  await assert.rejects(dispatch(db,cfg,event),/DENIED/)
})
test('both connector actions disable retries and do not accept arbitrary providers',()=>{
  for(const ch of ['shared_outlook','shared_office365']){
    assert.equal(action(ch).inputs.retryPolicy.type,'none')
    assert.equal(action(ch).inputs.host.connectionName,ch)
  }
  assert.throws(()=>action('smtp'))
})
test('assigned principal and request enforce native approval access without state mutation',async()=>{
  const {context,event,cfg,oids,rows}=fixture(),approval=id()
  const assignments=async()=>[{approval,environment:cfg.org,active:true,principal:oids[1],version:1,stage:'Manager',expires:Date.now()+60000,request:event.id}]
  const open={op:'open',id:event.id,approval}
  assert.equal((await command({...context(1),assignments},open)).ok,true)
  for(const i of [0,2,3])assert.equal((await command({...context(i),assignments},open)).ok,false)
  assert.equal((await command({...context(1),assignments},{...open,id:id()})).ok,false)
  assert.equal(rows.size,4)
})
test('missing finance or self manager stops submission before the policy flow',async()=>{
  const {context,event,cfg,put,oids}=fixture()
  put('td_travelrequests('+event.id+')',{td_submissionversion:0,td_status:795710000})
  let calls=0
  const submit=async requestId=>{calls++;return {submitted:true,requestId}}
  const run=()=>command({...context(0),submit},{op:'submit',id:event.id})
  assert.equal((await run()).ok,true)
  for(const val of [null,oids[0]]){
    put('td_departments('+cfg.department+')',{td_financeapproverobjectid:val})
    assert.equal((await run()).reason,'MAPPING')
  }
  assert.equal(calls,1)
})
test('admin configuration uses employee and department version and blocks replay',async()=>{
  const {context,employee}=fixture()
  const current=await command(context(3),{op:'mapping',id:employee})
  const c={...current,op:'configure'}
  assert.equal((await command(context(0),c)).ok,false)
  assert.ok((await command(context(3),c)).proof)
  assert.equal((await command(context(3),c)).reason,'CONFLICT')
})
test('concurrent recovery makes at most one handoff to conditional approval claim',async()=>{
  const {context,cfg,event}=fixture()
  cfg.claimEnforced=cfg.recoveryApproved=true
  let count=0
  const resume=async(r,v,key)=>{count++;return {key,accepted:true}}
  const run=()=>command({...context(3),resume},{op:'recover',id:event.id})
  const results=await Promise.all([run(),run()])
  assert.equal(count,1)
  assert.equal(results.filter(r=>r.ok).length,1)
})
test('policy creation, read, disable and stale save use the same scoped command',async()=>{
  const {context}=fixture()
  const change={operation:'create',name:'TD-QA-POLICY-W',etag:null,id:null,cap:5000,hotelCap:500,threshold:2000,from:'2026-12-22',until:null,active:true}
  const save=(c,i=3)=>command(context(i),{op:'policy',change:c})
  assert.equal((await save(change,0)).ok,false)
  const result=await save(change)
  assert.ok(result.saved)
  const r=await save({operation:'read',id:result.policyId})
  const update={...r.policy,operation:'update',active:false}
  assert.equal((await save({...update,threshold:6000})).reason,'INVALID')
  assert.equal((await save(update)).saved,true)
  assert.equal((await save(update)).reason,'CONFLICT')
})
test('probe rejects recycled sessions and unexpected access',async()=>{
  const {roles,cfg,users}=fixture()
  const sessions=Object.fromEntries(roles.map((r,i)=>[r,i]))
  const fixtureData={org:cfg.org,users:{},expected:{}}
  const mine=id()
  for(const r of roles){
    fixtureData.users[r]=users[sessions[r]]
    fixtureData.expected[r]=[{table:'td_employees',id:mine,allow:true},{table:'td_employees',id:id(),allow:false}]
  }
  const read=async(i,path)=>{
    if(path==='WhoAmI')return {OrganizationId:cfg.org,UserId:users[i]}
    if(path.includes(mine))return {td_employeeid:mine}
    throw Object.assign(Error(),{status:403})
  }
  assert.equal((await probe(sessions,fixtureData,read)).length,8)
  await assert.rejects(probe({...sessions,Manager:0},fixtureData,read))
})
test('malformed command rejected without invoking credentials or transport',async()=>{
  const host=runtime({origin:'https://fixture.crm.dynamics.com'}, {})
  assert.equal(JSON.parse((await host.execute(null,{})).result).ok,false)
})

import {submitDraft} from '../scripts/qa-submit-transaction.mjs'
test('scoped draft transaction to durable notification, one concurrent winner',async()=>{
  const {cfg,context,db,event,users,put,rows,mail}=await ready()
  const rid=event.id,policy=id()
  cfg.guardVerified=cfg.writersReviewed=true
  put('td_travelrequests('+rid+')',{td_submissionversion:0,td_status:795710000,_ownerid_value:users[0],
    td_startdate:'2026-12-20',td_enddate:'2026-12-21',td_destination:'QA',td_businesspurpose:'Training'})
  put('td_departments('+cfg.department+')',{td_annualbudget:40})
  put('td_travelpolicys('+policy+')',{td_travelpolicyid:policy,td_effectivefrom:'2026-01-01',td_effectiveuntil:null,
    td_requestcap:100,td_singleapprovalthreshold:70,_transactioncurrencyid_value:cfg.currency})
  const submit=(...args)=>submitDraft(db,cfg,...args)
  const run=()=>command({...context(0),submit},{op:'submit',id:rid})
  const results=await Promise.all([run(),run()])
  assert.equal(results.filter(v=>v.submitted).length,1)
  assert.equal(JSON.parse(rows.get('td_auditlogs('+rid+')').td_newvalue).f,true)
  cfg.watch=[{...event,status:'observe'}]
  const report=await sweep(db,cfg,async()=>({key:mail.key,accepted:true,runId:'synthetic'}))
  assert.equal(report[0].state,'SENT')
  assert.equal((await run()).ok,false)
})

test('stopped worker and definite pre-send evidence required to reopen unknown delivery',async()=>{
  const {db,cfg,mail,event}=await ready()
  const io=queue(db,cfg)
  cfg.enabled=false
  await dispatch(db,cfg,event)
  const {row,etag}=await io.readQueue(mail.key)
  await io.updateQueue(mail.key,etag,{...row,state:'unknown'})
  const proof={key:mail.key,fingerprint:row.fingerprint,proof:'b'.repeat(64),accepted:false,reviewed:true,neverStarted:true,matches:0}
  await assert.rejects(reconcile(db,cfg,mail.key,async()=>proof))
  await reconcile(db,cfg,mail.key,async()=>({...proof,workerStopped:true}))
  assert.equal((await io.readQueue(mail.key)).row.state,'retry')
})


import {syncAssignment,receiptPlan} from '../scripts/qa-assignments.mjs'
test('native assignment feed is versioned, stage scoped and revocation cannot reopen',async()=>{
  const {db,cfg,event,oids}=fixture()
  cfg.assignmentFeedReviewed=true
  const a={request:event.id,version:1,principal:oids[1],stage:'Manager',environment:cfg.org,
    active:true,approval:id(),expires:Date.now()+60000}
  await syncAssignment(db,cfg,a)
  await assert.rejects(syncAssignment(db,cfg,a))
  await assert.rejects(syncAssignment(db,cfg,{...a,principal:oids[2]}))
  await syncAssignment(db,cfg,{...a,active:false})
  await assert.rejects(syncAssignment(db,cfg,a))
})
test('item ACL candidate denies unassigned approver and business administrator',()=>{
  const {cfg,event,oids}=fixture()
  cfg.library=id()
  cfg.uniqueSiteApproved=true
  cfg.readRole=3
  oids.forEach((v,i)=>cfg.people[v].sharePointId=i+1)
  const record={library:cfg.library,item:1,environment:cfg.org,request:event.id,employee:oids[0]}
  assert.equal(receiptPlan(cfg,record,[oids[0]]).length,2)
  for(const role of [1,2,3])assert.throws(()=>receiptPlan(cfg,record,[oids[role]]))
})
