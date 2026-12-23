import {start} from './start.mjs'
import {read} from './db.mjs'
import {dispatch} from './service.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'

assert.match(process.env.TD_DATABASE,/^td_rehearsal_/)
const creds=JSON.parse(read((process.env.TD_DATABASE===process.env.TD_NEW_SEED?process.env.TD_DATABASE:'td_lab')+'-accounts.json'))
let service=await start({port:0,worker:false})
const sessions={}
const E='employee',M='manager',F='finance',A='admin',O='other',X='alternate'
async function call(user,path,body,code=200,key=randomUUID()){
 const res=await fetch(service.url+path,{method:'POST',headers:{cookie:sessions[user]||'','idempotency-key':key,
   'X-Travel-Client':'desk','Content-Type':'application/json'},body:JSON.stringify(body)})
 const out=await res.json()
 assert.ok([code].flat().includes(res.status),[user,path,body.command?.slice(0,25),res.status,out.reason].join(' '))
 if(path==='/login'&&res.ok)sessions[user]=res.headers.get('set-cookie').split(';')[0]
 return out.result?JSON.parse(out.result):out
}
const login=(login,code)=>call(login,'/login',{login,password:creds[login]},code)
const cmd=(who,c,...rest)=>call(who,'/travel-qa/command',{command:JSON.stringify(c)},...rest)
const state=(user,code)=>call(user,'/state',{},code)
const trip=async(u,id)=>(await state(u)).trips.find(r=>r.id===id)
const draft=(u,amount,year=2032)=>cmd(u,{op:'draft',destination:'QA Port',purpose:'Independent integration',start:year+'-01-01',end:year+'-01-02',amount})
const submit=(u,id,rev=1,...rest)=>cmd(u,{op:'submit',id,rev},...rest)
async function decide(user,id,outcome){
 const {task,rev}=await trip(user,id)
 return cmd(user,{op:'decide',id,task,rev,outcome,note:'Test decision'})
}
const db=async(sql,args)=>(await service.pool.query(sql,args)).rows
try{
 for(const account of [E,M,F,A,O,X])await login(account)
 assert.equal(new Set(Object.values(sessions)).size,6)
 assert.equal((await state(E)).trips.length,0)
 await call(E,'/login',{login:E,password:'invalid'},401)
 const {id}=await draft(E,50000)
 await cmd(E,{op:'expense',id,rev:1,amount:100,label:'QA train',receipt:Buffer.from('local').toString('base64')})
 const first=await trip(E,id)
 const file={op:'receipt',id,item:first.items[0].id}
 for(const who of [M,X,F,O,A])await cmd(who,file,403)
 await cmd(O,{op:'expense',id,rev:2,amount:10,label:'Blocked'},403)
 assert.equal(await trip(O,id),undefined)
 await cmd(E,{op:'access',id,enabled:true,role:'Administrator'},403)
 await cmd(E,{op:'policy',name:'Blocked'},403)
 console.log('PASS separate sessions, login failure, unauthorized read, write, grant, receipt and policy')
 const [person]=(await state(A)).people.filter(p=>p.login===M)
 await cmd(A,{op:'access',id:person.id,enabled:false})
 await state(M,401)
 await login(M,401)
 await submit(E,id,2,403)
 assert.equal((await trip(E,id)).status,'Draft')
 await cmd(A,{op:'access',id:person.id,enabled:true})
 await state(M,401)
 await login(M)
 assert.deepEqual((await db("SELECT kind FROM audit WHERE kind LIKE 'Access%' ORDER BY at")).map(e=>e.kind),['AccessRevoked','AccessGranted'])
 console.log('PASS role revocation, session invalidation, missing approver rollback, audited grant')
 // High-volume setup only. The UI has separately exercised uploads and edits.
 await db("INSERT INTO expenses SELECT gen_random_uuid(),$1,'Fixture '||n,10,NULL FROM generate_series(1,500)n",[id])
 assert.equal((await trip(E,id)).total,5100)
 const key=randomUUID()
 const outcomes=await Promise.all(Array.from({length:6},()=>submit(E,id,2,200,key)))
 assert.ok(outcomes.every(o=>o.version===1))
 await submit(E,id,3,409,key)
 await submit(E,id,2,409)
 assert.equal((await db('SELECT * FROM tasks WHERE trip=$1',[id])).length,1)
 assert.equal((await trip(M,id)).total,5100)
 assert.equal((await cmd(M,file)).receipt,Buffer.from('local').toString('base64'))
 await cmd(X,file,403)
 assert.equal(await trip(X,id),undefined)
 const row=await trip(M,id)
 const decision={op:'decide',id,task:row.task,rev:row.rev,outcome:'Approve'}
 for(const u of [F,X,O,E])await cmd(u,decision,403)
 const answers=await Promise.all([cmd(M,decision,[200,403]),cmd(M,decision,[200,403])])
 assert.equal(answers.filter(r=>r.ok).length,1)
 assert.equal((await trip(E,id)).status,'Approved')
 await cmd(M,file,403)
 assert.equal((await trip(E,id)).history.length,1)
 console.log('PASS 501 rows USD 51.00, threshold equality, six replays, concurrent single decision, post-decision isolation')
 const low=await draft(O,4000)
 await submit(O,low.id)
 assert.equal(await trip(M,low.id),undefined)
 await decide(X,low.id,'Reject')
 assert.equal((await trip(O,low.id)).status,'Rejected')
 const high=await draft(E,50001)
 await submit(E,high.id)
 await decide(M,high.id,'Approve')
 await decide(F,high.id,'Reject')
 assert.equal((await trip(E,high.id)).status,'Rejected')
 console.log('PASS second manager scope, Manager and Finance rejection, above threshold')
 const cap=await draft(E,500001)
 await submit(E,cap.id,1,422)
 const inactive=await draft(E,1,2023)
 await submit(E,inactive.id,1,422)
 await draft(E,30).then(async r=>{
   await cmd(E,{op:'expense',id:r.id,rev:1,label:'Too high',amount:31})
   await submit(E,r.id,2,422)
 })
 const [policy]=(await state(A)).policies
 const edit={op:'policy',...policy.data,id:policy.id,rev:policy.rev}
 const changed=await Promise.all(['Policy A','Policy B'].map(name=>cmd(A,{...edit,name},[200,409])))
 assert.equal(changed.filter(x=>x.ok).length,1)
 await cmd(A,{...edit,rev:2,active:false})
 const off=await draft(E,2000)
 await submit(E,off.id,1,422)
 await cmd(A,{...edit,rev:3})
 console.log('PASS cap, effective date, invalid aggregate, policy concurrent writes, disable / enable')
 const large=await draft(E,140000)
 await submit(E,large.id)
 const near=await Promise.all([draft(E,7000),draft(E,7000)])
 await Promise.all(near.map(r=>submit(E,r.id)))
 const pair=(await state(M)).trips.filter(r=>near.some(x=>x.id===r.id))
 assert.deepEqual(pair.map(x=>x.snapshot.used).sort(),[190000,197000])
 const over=pair.find(x=>x.snapshot.overBudget)
 assert.ok(over.snapshot.financeRequired)
 await decide(M,over.id,'Approve')
 assert.ok(await trip(F,over.id))
 console.log('PASS serialized budget recheck and below-threshold Finance branch')
 const pending=await db("SELECT id FROM outbox WHERE state='pending'")
 assert.ok(pending.length>0)
 await service.close()
 service=await start({port:0,worker:false})
 assert.ok(await trip(F,over.id))
 assert.ok(await trip(M,large.id))
 const fail=async()=>{throw Error('Controlled offline inbox')}
 for(let attempt=1;attempt<=3;attempt++){
   await dispatch(service.pool,fail)
   if(attempt<3)await db("UPDATE outbox SET due=now() WHERE state='retry'")
 }
 const held=(await state(A)).held
 assert.equal(held.length,pending.length)
 await cmd(E,{op:'retry',id:held[0].id},403)
 for(const item of held)await cmd(A,{op:'retry',id:item.id})
 await Promise.all([dispatch(service.pool),dispatch(service.pool)])
 assert.equal(await dispatch(service.pool),0)
 assert.equal((await db('SELECT id FROM inbox')).length,pending.length)
 assert.ok((await state(M)).inbox.length)
 console.log('PASS service restart, pending tasks and queue, 3 failed deliveries, manual recovery, 2 workers, unique inbox:',pending.length)
 const report=(await state(A)).report
 assert.equal(Number(report.cents),Number((await db('SELECT sum(amount) total FROM trips WHERE version>0'))[0].total))
 assert.equal(Number(report.approved),1)
 assert.equal(Number(report.overbudget),1)
 console.log('PASS department analytics',JSON.stringify(report))
}finally{await service.close()}
