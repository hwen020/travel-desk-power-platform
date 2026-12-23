import {check,uuid,request} from '../scripts/qa-runtime.mjs'
import {operationId} from '../scripts/qa-operation-key.mjs'

// This is the private, authenticated Flow gateway contract, never a public callback.
export function gateway(cfg,identity,http=fetch){
  return async (verb,payload)=>{
    check(['create','lookup'].includes(verb) && cfg.nativeApproved===true &&
      cfg.claimEnforced===true && cfg.notificationsDisabled===true)
    const token=await identity.gateway()
    const r=await http(cfg.gateway+'/approvals/'+verb,{method:'POST',redirect:'error',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':payload.key},
      signal:AbortSignal.timeout(20000),body:JSON.stringify({...payload,notify:false})})
    check(r.ok,'UPSTREAM')
    return r.json()
  }
}
const claim=(id,v,manager)=>operationId(manager?id:operationId(id,v,'approval-claim'),v,'approval-claim')
const decision=['Approve','Reject','Return']
export function approvals({state,save,db,cfg,invoke,log}){
  const jobs=state.jobs
  async function tick(j,manual=false){
    if(j.phase==='done'||(!manual && j.phase==='held'))return
    if(!manual && j.next>Date.now())return
    if(manual && j.phase==='held'){j.failures=0;j.phase=j.attempted?'lookup':'new'}
    const {key,request:id,version,stage,principal,environment,etag}=j
    const payload={key,request:id,version,stage,principal,environment,etag}
    try{
      // Persist intent first. A lost reply is looked up by the immutable key.
      let event
      if(j.phase==='new'){
        check(!j.attempted)
        const current=await request(db,cfg,id)
        check(current.version===version && current.etag===etag && current.status==='Pending '+stage &&
          current.users.find(a=>a.role===stage)?.id===principal)
        j.attempted=true
        j.phase='lookup'
        log('intent',key)
        save()
        event=await invoke('create',payload)
      }else event=await invoke('lookup',payload)
      check(event && Object.entries(payload).every(([k,v])=>event[k]===v))
      check(!j.approval || j.approval===event.approval)
      const aid=uuid(event.approval)
      check(!Object.values(jobs).some(x=>x.key!==key && x.approval===aid))
      if(event.status==='Pending'){
        check(!j.outcome && Number.isSafeInteger(event.expires) && event.expires>Date.now())
        if(!j.approval)log('linked',key)
        Object.assign(j,{approval:aid,phase:'pending',expires:event.expires,failures:0,next:0})
      }else{
        check(decision.includes(event.status) && event.responder===principal &&
          (!j.outcome || j.outcome===event.status))
        const history=operationId(id,version,stage.toLowerCase()+'-history')
        Object.assign(j,{approval:aid,phase:'apply',outcome:event.status,history})
        save()
        // The gateway must read existing history before its atomic conditional write.
        const result=await invoke('apply',{...payload,approval:aid,history,outcome:j.outcome,responder:principal})
        check(result.key===key && result.history===history && result.approval===aid &&
          result.outcome===j.outcome && result.committed===true)
        const row=await request(db,cfg,id)
        const allowed=j.outcome==='Approve'?(stage==='Manager'?['Approved','Pending Finance']:['Approved']):
          [j.outcome==='Return'?'Returned':'Rejected']
        check(row.version===version && allowed.includes(row.status))
        j.phase='done'
        log('confirmed-'+j.outcome,key)
      }
    }catch{
      j.failures++
      j.next=Date.now()+1000*2**j.failures
      if(j.failures>=3)j.phase='held'
      log(j.phase==='held'?'held':'retry-read',key)
    }
    save()
  }
  async function ensure(id,version,key,etag){
    const row=await request(db,cfg,id)
    const stage=row.status==='Pending Manager'?'Manager':'Finance'
    check(row.status==='Pending '+stage && row.version===version && row.etag===etag)
    const expected=claim(id,version,stage==='Manager')
    check(key===expected && cfg.nativeApproved && cfg.claimEnforced)
    const j=jobs[key]??={key,request:id,version,stage,principal:row.users.find(u=>u.role===stage).id,
      environment:cfg.environment,etag,phase:'new',failures:0}
    if(j.phase==='new' && !j.failures)await tick(j,true)
    return {key,accepted:['pending','done'].includes(j.phase)}
  }
  return {ensure,
    async poll(){
      for(const j of Object.values(jobs))await tick(j)
      // Only explicitly enrolled requests can start a new task.
      for(const id of state.enrolled){
        const r=await request(db,cfg,id)
        if(!['Pending Manager','Pending Finance'].includes(r.status))continue
        const manager=r.status==='Pending Manager'
        const key=claim(id,r.version,manager)
        if(!jobs[key])await ensure(id,r.version,key,r.etag)
      }
    },
    async assignments(principal){
      const rows=Object.values(jobs).filter(j=>j.principal===principal && j.phase==='pending' && !j.failures)
      return rows.map(j=>({...j,environment:cfg.org,active:true}))
    },
    async reconcile(key){
      check(Object.hasOwn(jobs,uuid(key)) && jobs[key].phase==='held','CONFLICT')
      await tick(jobs[key],true)
      return {ok:true,phase:jobs[key].phase}
    }}
}
