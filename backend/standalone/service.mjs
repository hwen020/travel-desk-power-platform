import {randomUUID as uid} from 'node:crypto'
import {check,uuid} from '../../scripts/qa-runtime.mjs'
import {authorizeCase,validatePolicyWrite} from '../../scripts/qa-access-contract.mjs'
import {evaluatePolicy} from '../../scripts/qa-policy-contract.mjs'
import {operationId,queueFailure} from '../../scripts/qa-operation-key.mjs'
import {transaction,hash} from './db.mjs'
export async function event(q,actor,kind,subject,detail={}){
 return (await q('INSERT INTO audit(actor,kind,subject,detail) VALUES ($1,$2,$3,$4) RETURNING id',actor,kind,subject,detail))[0].id
}
const text=(s,max=120)=>{check(typeof s==='string'&&s.trim()&&s.length<=max,'INVALID');return s.trim()}
const money=n=>{check(Number.isSafeInteger(n)&&n>0&&n<100000000,'INVALID');return n}
const day=s=>{check(typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s),'INVALID');return s}
const status={Approve:'Approved',Return:'Returned',Reject:'Rejected'}
const env='standalone'
const allowed=(a,r,t)=>a.dept===r.dept&&authorizeCase({...a,environment:env,active:a.enabled,department:a.dept},
 {...r,environment:env,employee:r.owner_id,department:r.dept},t&&{active:!t.outcome,principal:t.assignee,approval:t.id,stage:t.stage,
 version:t.version,request:t.trip,environment:env,expires:Number.MAX_SAFE_INTEGER},'read',Date.now())
async function visible(q,a,id,lock=false){
 const [r]=await q('SELECT * FROM trips WHERE id=$1 AND dept=$2'+(lock?' FOR UPDATE':''),uuid(id),a.dept)
 check(r)
 const [t]=await q('SELECT * FROM tasks WHERE trip=$1 AND assignee=$2 AND outcome IS NULL',id,a.id)
 check(allowed(a,r,t))
 return {r,t}
}
export async function view(q,a){
 const admin=a.role==='Administrator'
 const trips=admin?[]:await q(`SELECT r.*,t.id task FROM trips r LEFT JOIN tasks t ON t.trip=r.id AND t.assignee=$1
 AND t.outcome IS NULL AND t.version=r.version AND r.status='Pending '||t.stage AND t.stage=$3
 WHERE r.dept=$2 AND (($3='Employee' AND owner_id=$1) OR (t.id IS NOT NULL AND owner_id<>$1)) ORDER BY updated DESC`,a.id,a.dept,a.role)
 for(const r of trips){
   r.items=await q('SELECT id,label,amount,receipt IS NOT NULL AS attached FROM expenses WHERE trip=$1 ORDER BY label',r.id)
   r.total=Number((await q('SELECT coalesce(sum(amount),0) n FROM expenses WHERE trip=$1',r.id))[0].n)
   r.history=await q('SELECT version,stage,outcome,note,decided FROM tasks WHERE trip=$1 AND outcome IS NOT NULL ORDER BY decided',r.id)
 }
 const inbox=await q('SELECT body,delivered FROM inbox WHERE recipient=$1 ORDER BY delivered DESC LIMIT 30',a.id)
 const result={login:a.login,role:a.role,trips,inbox}
 if(admin){
   result.policies=await q('SELECT * FROM policies WHERE dept=$1 ORDER BY data->>\'name\'',a.dept)
   result.people=await q('SELECT id,login,role,role_enabled AS enabled FROM accounts WHERE dept=$1 AND role<>$2 ORDER BY login',a.dept,a.role)
   result.audit=await q(`SELECT e.kind,e.subject,e.at,e.detail,u.login FROM audit e LEFT JOIN accounts u ON e.actor=u.id
     WHERE u.dept=$1 OR (e.actor IS NULL AND e.detail->>'dept'=$1) ORDER BY e.at DESC LIMIT 200`,a.dept)
   result.held=await q("SELECT o.id,o.failures FROM outbox o JOIN accounts a ON a.id=o.recipient WHERE a.dept=$1 AND o.state='reconcile'",a.dept)
   result.trends=await q("SELECT to_char(starts,'YYYY-MM') AS month,sum(amount) AS amount,count(*) AS requests FROM trips WHERE dept=$1 AND version>0 GROUP BY 1 ORDER BY 1 DESC",a.dept)
   result.report=(await q(`SELECT count(*) requests,coalesce(sum(amount),0) cents,
    (SELECT budget FROM departments WHERE id=$1) budget,
    (SELECT round(avg(extract(epoch from (t.decided-t.assigned))/60),2) FROM tasks t JOIN trips b ON b.id=t.trip WHERE b.dept=$1 AND t.outcome='Approve') minutes,
    count(*) FILTER(WHERE status LIKE 'Pending %') pending,
    count(*) FILTER(WHERE status='Approved') approved,
    count(*) FILTER(WHERE (snapshot->>'overBudget')::boolean) overbudget,
    round(avg((NOT (snapshot->>'overBudget')::boolean)::int)*100,2) compliance,
    (SELECT coalesce(sum(x.amount),0) FROM expenses x JOIN trips b ON b.id=x.trip WHERE b.dept=$1 AND b.version>0) expenses
    FROM trips WHERE dept=$1 AND version>0`,a.dept))[0]
 }
 return result
}
async function task(q,r,stage,assignee){
 const id=operationId(r.id,r.version,stage.toLowerCase()+'-history')
 await q('INSERT INTO tasks(id,trip,version,stage,assignee) VALUES($1,$2,$3,$4,$5)',id,r.id,r.version,stage,assignee)
}
async function notify(q,a,r,kind,recipients,extra={}){
 const detail={version:r.version,status:r.status,amount:r.amount,...extra}
 const key=await event(q,a.id,kind,r.id,detail)
 for(const person of new Set(recipients)){
   await q('INSERT INTO outbox(recipient,event,body) VALUES ($1,$2,$3)',person,key,
    'TD-'+r.id.slice(0,8)+' · USD '+(r.amount/100).toFixed(2)+' · '+r.status+' · v'+r.version)
 }
}
async function change(q,a,c){
 const admin=a.role==='Administrator'
 if(c.op==='retry'){
   check(admin)
   const [row]=await q("UPDATE outbox SET state='pending',failures=0,due=now() WHERE id=$1 AND state='reconcile' AND recipient IN (SELECT id FROM accounts WHERE dept=$2) RETURNING id",uuid(c.id),a.dept)
   check(row,'CONFLICT')
   await event(q,a.id,'ManualRecovery',row.id)
   return row
 }
 if(c.op==='access'){
   check(admin&&typeof c.enabled==='boolean'&&c.id!==a.id)
   const [person]=await q(`UPDATE accounts SET role_enabled=$1 WHERE id=$2 AND dept=$3 AND role<>'Administrator'
     AND role_enabled<>$1 RETURNING login,role`,c.enabled,uuid(c.id),a.dept)
   check(person,'CONFLICT')
   await q('DELETE FROM sessions WHERE person=$1',c.id)
   await event(q,a.id,c.enabled?'AccessGranted':'AccessRevoked',c.id,person)
   return {id:c.id}
 }
 if(c.op==='policy'){
   check(admin)
   const all=await q('SELECT * FROM policies WHERE dept=$1 FOR UPDATE',a.dept)
   const list=all.map(x=>({...x.data,id:x.id,etag:String(x.rev)}))
   const id=c.id?uuid(c.id):null,current=id?list.find(x=>x.id===id):null
   check(!id||current,'CONFLICT')
   const data={name:text(c.name),department:a.dept,currency:'USD',active:c.active,cap:money(c.cap),hotelCap:money(c.hotelCap),
     threshold:c.threshold,from:day(c.from),until:c.until?day(c.until):null}
   const verdict=validatePolicyWrite({...a,active:true,environment:env,policyDepartments:[a.dept]},
     {id:a.dept,currency:'USD',environment:env},current,id?String(c.rev):null,{...data,id},{complete:true,rows:list})
   check(verdict==='VALIDATED',verdict)
   const key=id||uid()
   if(id)await q('UPDATE policies SET data=$1,rev=rev+1 WHERE id=$2',data,id)
   else await q('INSERT INTO policies(id,dept,data) VALUES($1,$2,$3)',key,a.dept,data)
   await event(q,a.id,id?'PolicyUpdated':'PolicyCreated',key,{before:current,after:data})
   return {id:key}
 }
 if(c.op==='receipt'){
   const {r}=await visible(q,a,c.id)
   const [file]=await q('SELECT receipt FROM expenses WHERE trip=$1 AND id=$2',r.id,uuid(c.item))
   check(file?.receipt)
   return file
 }
 if(c.op==='draft'&&!c.id){
   check(a.role==='Employee')
   const id=uid()
   await q('INSERT INTO trips(id,owner_id,dept,destination,purpose,starts,ends,amount) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    id,a.id,a.dept,text(c.destination),text(c.purpose,500),day(c.start),day(c.end),money(c.amount))
   await event(q,a.id,'Draft',id)
   return {id}
 }
 const {r,t}=await visible(q,a,c.id,true)
 check(r.rev===c.rev,'CONFLICT')
 if(c.op==='decide'){
   check(t && t.id===c.task && Object.hasOwn(status,c.outcome))
   const note=c.outcome==='Approve'?'':text(c.note,250)
   const [done]=await q('UPDATE tasks SET outcome=$1,note=$2,decided=now() WHERE id=$3 AND outcome IS NULL RETURNING id',c.outcome,note,t.id)
   check(done,'CONFLICT')
   r.status=status[c.outcome]
   const recipients=[r.owner_id]
   if(t.stage==='Manager'&&r.status==='Approved'&&r.snapshot.financeRequired){
     const [f]=await q("SELECT id FROM accounts WHERE id=$1 AND role='Finance' AND enabled AND role_enabled AND dept=$2",r.snapshot.finance,a.dept)
     check(f,'MAPPING')
     r.status='Pending Finance'
     await task(q,r,'Finance',f.id)
     recipients.push(f.id)
   }
   await notify(q,a,r,t.stage+c.outcome,recipients,{note,task:t.id})
 }else{
   check(a.role==='Employee'&&['Returned','Draft'].includes(r.status))
   if(c.op==='draft'){
     await q('UPDATE trips SET destination=$1,purpose=$2,starts=$3,ends=$4,amount=$5 WHERE id=$6',
      text(c.destination),text(c.purpose,500),day(c.start),day(c.end),money(c.amount),r.id)
     await event(q,a.id,'DraftEdited',r.id)
   }else if(c.op==='expense'){
     const receipt=c.receipt||null
     check(!receipt||typeof receipt==='string'&&receipt.length<=1000000&&/^[A-Za-z0-9+/]+={0,2}$/.test(receipt)&&Buffer.from(receipt,'base64').toString('base64')===receipt,'INVALID')
     const item=c.item?uuid(c.item):uid()
     if(c.item){
       const [row]=await q('UPDATE expenses SET amount=$1,label=$2,receipt=coalesce($3,receipt) WHERE trip=$4 AND id=$5 RETURNING id',money(c.amount),text(c.label),receipt,r.id,item)
       check(row)
     }else await q('INSERT INTO expenses VALUES($1,$2,$3,$4,$5)',item,r.id,text(c.label),money(c.amount),receipt)
     await event(q,a.id,'ExpenseSaved',r.id,{item,amount:c.amount})
   }else if(c.op==='submit'){
     const [dep]=await q('SELECT * FROM departments WHERE id=$1',a.dept)
     const actors=await q('SELECT id,role FROM accounts WHERE id=ANY($1) AND enabled AND role_enabled AND dept=$2',[a.manager,dep.finance],a.dept)
     check(actors.some(p=>p.role==='Manager'&&p.id===a.manager)&&actors.some(p=>p.role==='Finance'&&p.id===dep.finance),'MAPPING')
     const policies=(await q('SELECT * FROM policies WHERE dept=$1',a.dept)).map(x=>({...x.data,id:x.id,revision:x.rev}))
     const sum=Number((await q('SELECT coalesce(sum(amount),0) n FROM expenses WHERE trip=$1',r.id))[0].n)
     const used=Number((await q(`SELECT coalesce(sum(amount),0) n FROM trips WHERE dept=$1 AND id<>$2
       AND extract(year from starts)=extract(year from $3::date) AND status IN ('Pending Manager','Pending Finance','Approved')`,a.dept,r.id,r.starts))[0].n)
     const decision=evaluatePolicy({request:{department:a.dept,amount:r.amount,start:r.starts,end:r.ends,destination:r.destination,purpose:r.purpose},
       employee:{department:a.dept},department:dep,policies,committed:used,expenses:sum,budgetRevision:used,currentBudgetRevision:used})
     check(decision.passed,decision.reason)
     r.version++
     r.status='Pending Manager'
     r.snapshot={...decision,finance:dep.finance,policy:policies.find(p=>p.id===decision.policyId),used,budget:dep.budget,expenses:sum}
     await task(q,r,'Manager',a.manager)
     await notify(q,a,r,'Submitted',[r.owner_id,a.manager],{snapshot:r.snapshot})
   }else check(false,'INVALID')
 }
 await q('UPDATE trips SET status=$1,version=$2,rev=rev+1,snapshot=$3,updated=now() WHERE id=$4',r.status,r.version,r.snapshot,r.id)
 return {id:r.id,status:r.status,version:r.version}
}
export async function execute(q,a,c,key){
 if(c.op==='receipt')return change(q,a,c)
 check(typeof key==='string'&&/^[a-z0-9-]{16,80}$/i.test(key),'INVALID')
 // One department writer at a time, including budget, version and role changes.
 await q('SELECT id FROM departments WHERE id=$1 FOR UPDATE',a.dept)
 const [active]=await q('SELECT enabled AND role_enabled AS enabled FROM accounts WHERE id=$1',a.id)
 check(active.enabled)
 const digest=hash(JSON.stringify(c))
 const [old]=await q('SELECT * FROM replay WHERE actor=$1 AND key=$2',a.id,key)
 if(old){check(old.digest===digest,'CONFLICT');return old.result}
 const result=await change(q,a,c)
 await q('INSERT INTO replay VALUES($1,$2,$3,$4)',a.id,key,digest,result)
 return result
}
export async function deliver(q,row){
 await q('INSERT INTO inbox(id,recipient,body) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',row.id,row.recipient,row.body)
}
export const dispatch=(pool,channel=deliver,scope=null)=>transaction(pool,async q=>{
 if(scope){
   check(/^visit_[1-6]$/.test(scope),'INVALID')
   await q('SET LOCAL search_path='+scope+',pg_catalog')
 }
 const jobs=await q("SELECT * FROM outbox WHERE state IN ('pending','retry') AND due<=now() ORDER BY due LIMIT 32 FOR UPDATE SKIP LOCKED")
 for(const row of jobs){
   await q('SAVEPOINT delivery')
   try{
     await channel(q,row)
     await q("UPDATE outbox SET state='sent' WHERE id=$1",row.id)
     await event(q,row.recipient,'InboxDelivered',row.id)
   }catch{
     await q('ROLLBACK TO SAVEPOINT delivery')
     const failure=queueFailure(row,{error:'Inbox unavailable',definitelyNotSent:true})
     await q('UPDATE outbox SET failures=$1,state=$2,due=$3 WHERE id=$4',failure.failures,failure.state,failure.nextRetry,row.id)
     await event(q,row.recipient,'DeliveryDeferred',row.id,{count:failure.failures})
   }
 }
 return jobs.length
})
