import {request,check,assertHost,rows,commit,audit,uuid} from '../scripts/qa-runtime.mjs'
import {operationId} from '../scripts/qa-operation-key.mjs'

// Internal only. The verified gateway feed is the sole source of decisions.
export async function applyDecision(db,cfg,p){
  await assertHost(db,cfg)
  const id=uuid(p.request),aid=uuid(p.approval)
  const r=await request(db,cfg,id)
  const manager=p.stage==='Manager'
  check((manager||p.stage==='Finance') && r.version===p.version && p.environment===cfg.environment &&
    r.users[manager?1:2].id===p.principal && p.responder===p.principal &&
    operationId(id,r.version,p.stage.toLowerCase()+'-history')===p.history)
  const decision={Approve:795710301,Reject:795710303,Return:795710302}[p.outcome]
  check(Number.isInteger(decision))
  const path='td_travelrequests('+id+')'
  const history={td_name:'QA-'+p.history,td_decision:decision,td_stage:manager?795710200:795710201,
    td_approverobjectid:p.principal,td_comment:'Native '+aid+' v'+p.version}
  async function exists(){
    const [previous]=await rows(db,'td_approvalrecords','td_approvalrecordid eq '+p.history,
      Object.keys(history).join(',')+',_td_travelrequestid_value',1)
    if(!previous)return false
    check(previous._td_travelrequestid_value===id && Object.entries(history).every(([k,v])=>previous[k]===v),'CONFLICT')
    return true
  }
  if(!await exists()){
    check(r.status==='Pending '+p.stage && r.etag===p.etag,'CONFLICT')
    let status=p.outcome==='Approve'?795710003:p.outcome==='Return'?795710004:795710005
    if(manager && p.outcome==='Approve'){
      const s=await db.get('td_auditlogs('+id+')?$select=td_action,td_correlationid,td_newvalue')
      const snapshot=JSON.parse(s.td_newvalue)
      check(s.td_action==='QA_POLICY_SUBMISSION_SNAPSHOT' && s.td_correlationid===id &&
        snapshot.v===r.version-1 && typeof snapshot.f==='boolean' && snapshot.a===r.cents/100)
      if(snapshot.f)status=795710002
    }
    await commit(db,[
      {path,match:r.etag,data:{td_status:status}},
      {path:'td_approvalrecords('+p.history+')',match:null,data:{...history,td_approvedat:new Date().toISOString(),
        'td_travelrequestid@odata.bind':'/'+path}}
    ],audit('QA_NATIVE_DECISION',p.principal,id,{key:p.key,history:p.history,approval:aid,version:r.version,outcome:p.outcome}))
    check(await exists(),'RECONCILE')
  }
  return {...p,committed:true}
}
