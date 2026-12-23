import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {once} from 'node:events'
import {create} from './app.mjs'
import {server} from './server.mjs'
import {schemas} from './contract.mjs'
import {gateway} from './approvals.mjs'
import {entra} from './identity.mjs'

async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'travel-api-'))
  const env={TD_MODE:'synthetic',TD_STATE:join(dir,'lab.json')}
  let app,http,url
  const start=async()=>{
    app=await create(env)
    http=server(app).listen(0,'127.0.0.1')
    await once(http,'listening')
    url='http://127.0.0.1:'+http.address().port+'/travel-qa'
  }
  const stop=async()=>{await new Promise(done=>http.close(done));app.close()}
  await start()
  t.after(async()=>{await stop();rmSync(dir,{recursive:true})})
  const {ids,cfg}=app.state
  async function send(who,data,expected=200,path='/command',more={}){
    const token=who?await app.issue(ids[who]):''
    const headers={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...more}
    const opt=data===undefined?{headers}:{method:'POST',headers,body:typeof data==='string'?data:
      JSON.stringify(path==='/command'?{command:JSON.stringify(data)}:data)}
    const r=await fetch(url+path,opt)
    const body=await r.json()
    const out=body.result?JSON.parse(body.result):body
    assert.match(r.headers.get('X-Correlation-ID'),/^[a-f0-9-]{36}$/)
    if(Array.isArray(expected)){
      assert.ok(expected.includes(r.status))
      expected=r.status
    }
    assert.equal(r.status,expected,JSON.stringify([path,data?.op,r.status,out.reason]))
    assert.equal(out.ok,expected===200)
    if(expected===200 && path==='/command'){
      const valid=new Ajv({allowUnionTypes:true}).compile(replies[data.op])
      assert.ok(valid(out),JSON.stringify(valid.errors))
    }
    return out
  }
  return {send,ids,cfg,app,env,restart:async()=>{await stop();await start();return app}}
}
const A='Administrator',E='Employee'
const createPolicy={operation:'create',name:'TD-QA-POLICY-DEMO',active:false,from:'2032-01-01',
  until:null,cap:9000,threshold:4000,hotelCap:2000,id:'',etag:''}
test('16 Canvas call sites, nine commands over loopback HTTP',async t=>{
  const {send,cfg,ids,app}=await fixture(t)
  const seen=[]
  async function hit(role,control,op,values={}){
    const r=await send(role,{op,...values})
    seen.push([control,op])
    return r
  }
  const [draft,pending]=cfg.requests
  const result=await hit(E,'btnSendDraft','submit',{id:draft})
  assert.equal(result.requestId,draft)
  const id=cfg.employees[0]
  const {ok,...route}=await hit(A,'btnQALoad','mapping',{id})
  assert.equal(route.employeeOid,ids.Employee)
  assert.ok((await hit(A,'btnQAMap','configure',route)).proof)
  assert.ok((await hit(A,'btnQARecover','recover',{id:pending})).key)
  for(const role of ['Manager','Finance']){
    const page=role+'Approval'
    await hit(role,page,'inbox')
    const {items}=await hit(role,'btn'+page+'Refresh','inbox')
    assert.equal(items.length,role==='Finance'?1:2)
    const {id,approval}=items[0]
    assert.ok((await hit(role,'btnOpen'+role+'Approvals','open',{id,approval})).url.endsWith(approval))
  }
  await hit(A,'PolicyAdministration','policies')
  const {items}=await hit(A,'btnPolicyAdministrationRefresh','policies')
  const {policy}=await hit(A,'btnQAEdit','policy',{change:{operation:'read',id:items[0].id}})
  assert.equal(policy.currency,'USD')
  const saved=await hit(A,'btnQASave','policy',{change:createPolicy})
  assert.ok(saved.saved)
  const change={...createPolicy,operation:'update',id:saved.policyId,etag:saved.etag,active:true,until:'2032-12-31'}
  await send(A,{op:'policy',change},409)
  change.from='2028-01-01'
  change.until='2028-12-31'
  assert.ok((await send(A,{op:'policy',change})).saved)
  await send(A,{op:'policy',change:{...change,active:false}},409)
  await hit(A,'AuditHistory','audit')
  const refreshed=await hit(A,'btnAuditHistoryRefresh','audit')
  assert.ok(refreshed.items.some(event=>event.id===saved.policyId && event.title==='QA_POLICY_UPDATE'))
  assert.equal(new Set(seen.map(([s])=>s)).size,16)
  assert.deepEqual([...new Set(seen.map(([,op])=>op))].sort(),Object.keys(schemas).sort())
  if(process.env.TD_MATRIX){
    const pairs=JSON.parse(readFileSync(process.env.TD_MATRIX)).calls.map(([,c,,op])=>[c,op.split(' ')[0]])
    assert.deepEqual(seen.sort(),pairs.sort())
  }
  assert.ok(app.state.log.filter(e=>e.event==='http').length>=18)
})
test('HTTP health, JWT lifetime, scope, tenant, signature and invalid envelopes',async t=>{
  const {send,app,ids}=await fixture(t)
  assert.equal((await send(null,undefined,200,'/health')).mode,'synthetic')
  await send(null,{},401)
  for(const claims of [{exp:1},{tid:ids.Employee},{scp:'read'},{azp:ids.Manager},{idtyp:'app'}]){
    await send(null,{op:'audit'},401,'/command',{Authorization:'Bearer '+await app.issue(ids.Administrator,claims)})
  }
  await send(null,{},401,'/command',{Authorization:'Bearer not.a.signature'})
  for(const bad of ['{','{}',{op:'audit',role:A},{op:'open',id:1},{op:'unknown'},{op:'policy',change:{}}])
    await send(E,bad,400)
  await send(E,'A'.repeat(17000),413)
  await send(E,{},415,'/command',{'Content-Type':'text/plain'})
  await send(E,undefined,405,'/command')
  await send(E,{},404,'/no-route')
  await send(E,{op:'audit'},403)
  await send(E,{op:'policy',change:createPolicy},403)
  await send('Manager',{op:'open',id:ids.Manager,approval:ids.Employee},403)
  assert.doesNotMatch(JSON.stringify(app.state.log),/Bearer|signature|TD-QA-POLICY/)
})
test('Concurrent replays, changed payload and durable restart',async t=>{
  const {send,cfg,app,restart,env}=await fixture(t)
  await assert.rejects(create(env))
  const headers={'Idempotency-Key':'case-0001'}
  const data={op:'submit',id:cfg.requests[0]}
  const results=await Promise.all(Array.from({length:8},()=>send(E,data,200,'/command',headers)))
  assert.equal(new Set(results.map(JSON.stringify)).size,1)
  await send(E,{...data,id:cfg.requests[1]},409,'/command',headers)
  assert.equal(app.state.log.filter(e=>e.event==='replay').length,7)
  const resumed=await restart()
  await send(E,data,200,'/command',headers)
  assert.equal(Object.keys(resumed.state.native).length,2)
  assert.equal(Object.values(resumed.state.tables.td_auditlogs).filter(e=>e.td_action==='QA_SUBMITTED').length,1)
})
test('Role request requires existing approved actor, scoped entitlement and change audit',async t=>{
  const {send,ids,app}=await fixture(t)
  await send(E,{role:A},400,'/roles/request')
  await send(E,{role:'Manager'},403,'/roles/request')
  const {id}=await send('Trainee',{role:'Manager'},200,'/roles/request')
  await send('Trainee',{id,approve:true},403,'/roles/decide')
  assert.equal((await send(E,undefined,200,'/roles')).requests.length,0)
  await send(A,{id,approve:true},200,'/roles/decide')
  assert.equal((await send('Trainee',undefined,200,'/roles')).role,'Manager')
  assert.equal((await send(E,undefined,200,'/roles')).role,E)
  assert.equal(app.state.tables.td_auditlogs[app.state.roles[id].proof].td_actorobjectid,ids.Administrator)
  const revoke=await send('Trainee',{role:E},200,'/roles/request')
  assert.equal((await send(A,{id:revoke.id,approve:false},200,'/roles/decide')).status,'Rejected')
})
test('Lost native creation and apply responses, polling and single history',async t=>{
  const {app,send,cfg}=await fixture(t)
  const original=app.services.invoke
  let creates=0,applies=0
  app.services.invoke=async (method,p)=>{
    const r=await original(method,p)
    if(p.request===cfg.requests[0] && ((method==='create' && ++creates===1)||(method==='apply' && ++applies===1)))throw Error()
    return r
  }
  await send(E,{op:'submit',id:cfg.requests[0]})
  const j=Object.values(app.state.jobs).find(x=>x.request===cfg.requests[0])
  assert.equal(j.phase,'lookup')
  j.next=0;await app.poll()
  assert.equal(j.phase,'pending')
  Object.assign(app.state.native[j.key],{status:'Approve',responder:j.principal})
  await app.poll()
  assert.equal(j.phase,'apply')
  j.next=0;await app.poll()
  assert.equal(j.phase,'done')
  assert.equal(creates,1)
  assert.equal(applies,2)
  assert.equal(Object.keys(app.state.tables.td_approvalrecords).length,1)
})
test('Invalid responder held after bounded retries, authorized reconciliation',async t=>{
  const {app,send,ids}=await fixture(t)
  await app.poll()
  const j=Object.values(app.state.jobs)[0]
  Object.assign(app.state.native[j.key],{status:'Reject',responder:ids.Employee})
  for(let i=0;i<4;i++){j.next=0;await app.poll()}
  assert.equal(j.phase,'held')
  assert.equal(j.failures,3)
  await send(E,{id:j.key},403,'/approvals/reconcile')
  app.state.native[j.key].responder=j.principal
  await send(A,{id:j.key},200,'/approvals/reconcile')
  assert.equal(j.phase,'done')
})

import Ajv from 'ajv'
import {spec,replies,settings,properties} from './connector.mjs'
test('Connector candidates, inner schemas and Microsoft OAuth adapter contracts',async t=>{
  const {cfg,ids}=await fixture(t)
  assert.equal(spec.paths['/command'].post.operationId,'Execute')
  assert.equal(Object.keys(spec.paths).length,6)
  assert.deepEqual(Object.keys(replies).sort(),Object.keys(schemas).sort())
  for(const [file,data] of Object.entries({apiDefinition:spec,apiProperties:properties,'settings.template':settings})){
    assert.deepEqual(JSON.parse(readFileSync(new URL('./connector/'+file+'.json',import.meta.url))),data)
  }
  assert.doesNotMatch(JSON.stringify(settings),/office365|outlook/i)
  const calls=[]
  const adapter=entra({...cfg,origin:'https://lab.crm.dynamics.com',gateway:'https://lab.azure-api.net/travel-qa'},
    {TD_TENANT:cfg.org,TD_WORKER_ID:ids.Finance,TD_API_ID:cfg.actor,TD_CONNECTOR_ID:ids.Manager,
     TD_GATEWAY_ID:cfg.department,TD_API_SECRET:cfg.serviceUser,TD_WORKER_SECRET:ids.Trainee},
    async(url,opt)=>{
      calls.push(Object.fromEntries(opt.body))
      assert.equal(opt.redirect,'error')
      return Response.json({token_type:'Bearer',access_token:ids.Employee})
    })
  await adapter.delegated(ids.Employee)
  await adapter.service()
  await adapter.gateway()
  assert.equal(calls[0].requested_token_use,'on_behalf_of')
  assert.equal(calls[0].assertion,ids.Employee)
  assert.equal(calls[1].grant_type,'client_credentials')
  assert.ok(!calls[2].assertion && calls[2].scope.startsWith('api://'))
})
test('Private approval gateway HTTP contract, notifications off and lookup after uncertainty',async t=>{
  const {cfg,ids}=await fixture(t)
  const contract=JSON.parse(readFileSync(new URL('./connector/gateway.json',import.meta.url)))
  const ajv=new Ajv()
  const api=gateway({...cfg,notificationsDisabled:true,gateway:'https://example.invalid/travel-qa'},
    {gateway:async()=>ids.Employee},async(url,opt)=>{
      const payload=JSON.parse(opt.body)
      assert.ok(ajv.validate(contract.request,payload))
      assert.equal(opt.headers['Idempotency-Key'],payload.key)
      assert.match(url,/approvals\/(create|lookup)$/)
      return Response.json({...payload,approval:cfg.currency,status:'Pending',expires:Date.now()+50000})
    })
  for(const method of ['create','lookup']){
    const event=await api(method,{key:cfg.department,request:cfg.requests[1],version:1,stage:'Manager',
      principal:ids.Manager,environment:cfg.environment,etag:'W/"1"'})
    assert.ok(ajv.validate(contract.response,event))
  }
  await assert.rejects(api('approve',{}))
})
test('Manager decision uses frozen submission snapshot to route Finance, final audit once',async t=>{
  const {cfg,send,app}=await fixture(t)
  const id=cfg.requests[0]
  app.state.tables.td_travelrequests[id].td_estimatedamount=100
  await send(E,{op:'submit',id})
  for(const stage of ['Manager','Finance']){
    const task=Object.values(app.state.native).find(x=>x.request===id&&x.stage===stage)
    Object.assign(task,{status:'Approve',responder:task.principal})
    await app.poll()
  }
  assert.equal(app.state.tables.td_travelrequests[id].td_status,795710003)
  assert.equal(Object.keys(app.state.tables.td_approvalrecords).length,2)
  assert.equal(Object.values(app.state.tables.td_auditlogs).filter(e=>e.td_action==='QA_NATIVE_DECISION').length,2)
})
test('Synthetic state cannot be reused as an Entra target',async t=>{
  const {env}=await fixture(t)
  await assert.rejects(create({...env,TD_MODE:'entra',TD_SCOPE:env.TD_STATE}))
})

test('Independent concurrent writers with the same ETag commit exactly one policy version',async t=>{
  const {send,app}=await fixture(t)
  const saved=await send(A,{op:'policy',change:createPolicy})
  const run=cap=>send(A,{op:'policy',change:{...createPolicy,id:saved.policyId,etag:saved.etag,operation:'update',cap}},[200,409])
  const outcomes=await Promise.all([run(10000),run(11000)])
  assert.equal(outcomes.filter(o=>o.saved).length,1)
  assert.equal(outcomes.filter(o=>o.reason==='CONFLICT').length,1)
  assert.equal(Object.values(app.state.tables.td_auditlogs).filter(e=>e.td_action==='QA_POLICY_UPDATE').length,1)
})
test('Missing notification-off approval prevents even gateway token acquisition',async t=>{
  const {cfg}=await fixture(t)
  let attempts=0
  await assert.rejects(gateway(cfg,{gateway:async()=>{attempts++}})('create',{}))
  assert.equal(attempts,0)
})
