// Trusted native approval lifecycle feed only. Never expose this writer to Canvas.
// The upstream adapter must assert a complete, authenticated feed before projection.
import {uuid,assertHost,request,check,rows,audit,commit} from './qa-runtime.mjs'
import {operationId} from './qa-operation-key.mjs'

export async function syncAssignment(db,cfg,event,now=Date.now()){
  await assertHost(db,cfg)
  check(cfg.assignmentFeedReviewed===true && event.environment===cfg.org)
  const stage=event.stage
  check(stage==='Finance' || stage==='Manager')
  const r=await request(db,cfg,event.request)
  check(r.version===event.version && r.version>0 && r.users[stage==='Manager'?1:2].id===event.principal)
  const approval=uuid(event.approval)
  const key=operationId(operationId(r.id,r.version,stage.toLowerCase()+'-history'),r.version,'approval-claim')
  const [existing]=await rows(db,'td_auditlogs','td_auditlogid eq '+key,'td_action,td_newvalue',1)
  if(event.active===true){
    check(!existing && r.status==='Pending '+stage && Number.isSafeInteger(event.expires) && event.expires>now,'CONFLICT')
  }else{
    check(event.active===false && existing?.td_action==='QA_NATIVE_ASSIGNMENT' &&
      JSON.parse(existing.td_newvalue).approval===approval && JSON.parse(existing.td_newvalue).active===true,'CONFLICT')
  }
  const data={stage,request:r.id,version:r.version,principal:event.principal,approval,environment:cfg.org,
    active:event.active,expires:event.active?event.expires:now}
  return commit(db,[{path:'td_auditlogs('+key+')',match:existing?existing['@odata.etag']:null,
    data:audit('QA_NATIVE_ASSIGNMENT',cfg.worker,r.id,data)}],
    audit(event.active?'QA_ASSIGNED':'QA_UNASSIGNED',cfg.worker,r.id,data))
}
export async function projected(db,cfg,principal){
  check(cfg.assignmentFeedReviewed===true)
  const list=await rows(db,'td_auditlogs',"td_action eq 'QA_NATIVE_ASSIGNMENT' and td_actorobjectid eq '"+uuid(cfg.worker)+"'",
    'td_newvalue,td_correlationid',500)
  return list.map(v=>{
    const a=JSON.parse(v.td_newvalue)
    check(a.request===v.td_correlationid && a.environment===cfg.org)
    return a
  }).filter(a=>a.principal===principal && a.active===true)
}

// Produce item-only REST calls for a NEW private QA library. No tenant permissions,
// anonymous links, role inheritance changes on the library, or automatic execution.
export function receiptPlan(cfg,record,grants) {
  check(cfg.uniqueSiteApproved===true && cfg.org===record.environment && cfg.requests.includes(uuid(record.request)) &&
    cfg.library===uuid(record.library) && Number.isSafeInteger(record.item) && record.item>0)
  const path="_api/web/lists(guid'"+cfg.library+"')/items("+record.item+")"
  const calls=[]
  if(!record.unique)calls.push(path+'/breakroleinheritance(copyRoleAssignments=false,clearSubscopes=false)')
  else check(record.aclReviewed===true)
  const read=cfg.readRole
  check(Number.isSafeInteger(read) && read>0)
  for(const oid of new Set(grants)){
    const person=cfg.people[uuid(oid)]
    check(person && person.department===cfg.department && Number.isSafeInteger(person.sharePointId) && person.sharePointId>0)
    check((person.role==='Employee' && record.employee===oid) ||
      (record.assignment?.principal===oid && record.assignment.request===record.request &&
        record.assignment.active===true && record.assignment.version===record.version &&
        ['Manager','Finance'].includes(person.role) && record.assignment.stage===person.role &&
        record.assignment.environment===cfg.org && record.assignment.expires>Date.now() && record.employee!==oid))
    calls.push(path+'/roleassignments/addroleassignment(principalid='+person.sharePointId+',roledefid='+read+')')
  }
  return calls
}
