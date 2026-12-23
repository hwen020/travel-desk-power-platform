// Host-only bindings. Never deserialize scope, service or caller from the command.
import { randomUUID } from 'node:crypto'
import { changeSet, saveSyntheticPolicy } from './qa-policy-service.mjs'
import { authorizeCase } from './qa-access-contract.mjs'
import { operationId } from './qa-operation-key.mjs'

export function check(ok, code='DENIED') {
  if (!ok) throw Object.assign(new Error(code), {reason:code})
}
export function uuid(s) {
  check(typeof s==='string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(s) && !/^0[-0]+$/.test(s))
  return s
}
const tag = row => {
  const v=row?.['@odata.etag']
  check(/^W\/"\d+"$/.test(v),'CONFLICT')
  return v
}
export async function rows(db,table,filter,fields,limit=50,order='') {
  const r=await db.get(table+'?$select='+fields+'&$filter='+encodeURIComponent(filter)+'&$top='+(limit+1)+order)
  check(Array.isArray(r.value) && !r['@odata.nextLink'] && r.value.length<=limit,'INCOMPLETE')
  return r.value
}
export function audit(action,actor,key,data) {
  const td_newvalue=JSON.stringify(data)
  check(td_newvalue.length<=2000,'AUDIT_LIMIT')
  return {td_action:action,td_actorobjectid:uuid(actor),td_correlationid:uuid(key),
    td_name:action+' '+key,td_occurredon:new Date().toISOString(),td_newvalue,td_severity:795710400}
}
export async function commit(db,ops,event) {
  const proof=randomUUID()
  for (const op of ops) if(op.match!==null)tag({'@odata.etag':op.match})
  const batch=changeSet([...ops,{path:'td_auditlogs('+proof+')',match:null,data:event}])
  let result
  try { result=await db.batch(batch) } catch { check(false,'RECONCILE') }
  const codes=[...String(result).matchAll(/^HTTP\/1\.1 (\d{3})\b/gm)].map(m=>m[1])
  check(!codes.includes('412'),'CONFLICT')
  check(codes.length===ops.length+1 && codes.every(c=>['200','201','204'].includes(c)),'RECONCILE')
  return proof
}
export async function principal(db,cfg,role,oid) {
  const grant=cfg.people[uuid(oid)]
  check(["Employee","Manager","Finance","Administrator"].includes(role) && grant?.role===role && grant.department===cfg.department,'MAPPING')
  const [u]=await rows(db,'systemusers','azureactivedirectoryobjectid eq '+oid,
    'systemuserid,isdisabled,internalemailaddress',1,'&$expand=systemuserroles_association($select=roleid)')
  check(u?.isdisabled===false && u.systemuserroles_association?.some(r=>r.roleid===uuid(cfg.roles[role])),'MAPPING')
  return {id:oid,role,active:true,environment:cfg.org,department:cfg.department,user:uuid(u.systemuserid),email:u.internalemailaddress}
}
export async function assertHost(db,cfg) {
  check(cfg.isolated===true && cfg.approved===true && cfg.roleReviewComplete===true &&
    cfg.source!==cfg.org && uuid(cfg.source) && uuid(cfg.department) && cfg.defaultDeny===true)
  const who=await db.get('WhoAmI')
  check(who.OrganizationId===uuid(cfg.org) && who.UserId===uuid(cfg.serviceUser))
}
const employeeFields='td_employeeid,td_role,td_entraidobjectid,_td_managerid_value,_td_departmentid_value,statecode'
async function employee(db,id,role) {
  const r=await db.get('td_employees('+uuid(id)+')?$select='+employeeFields)
  check(r.td_employeeid===id && r.statecode===0 && r.td_role===role,'MAPPING')
  return r
}
async function department(db,cfg) {
  const d=await db.get('td_departments('+uuid(cfg.department)+')?$select=td_name,td_financeapproverobjectid,statecode')
  check(d.statecode===0 && d.td_name?.startsWith('TD-QA-'),'SCOPE')
  return d
}
export async function mappings(db,cfg,id,edit=null) {
  check(cfg.employees.includes(uuid(id)))
  const e=await employee(db,id,'Employee'), d=await department(db,cfg)
  const manager=edit?edit.manager:e._td_managerid_value
  check(manager && (edit || e._td_departmentid_value===cfg.department),'MAPPING')
  const m=await employee(db,manager,'Manager')
  const ids=[edit?edit.employeeOid:e.td_entraidobjectid,m.td_entraidobjectid,
    edit?edit.financeOid:d.td_financeapproverobjectid]
  check(m._td_departmentid_value===cfg.department && ids.every(Boolean) &&
    new Set([...ids,cfg.actor]).size===4 && cfg.people[ids[0]]?.employee===id &&
    cfg.people[ids[1]]?.employee===manager,'MAPPING')
  const users=await Promise.all(['Employee','Manager','Finance'].map((role,i)=>principal(db,cfg,role,ids[i])))
  for(const i of [0,1]){
    const matches=await rows(db,'td_employees',"td_entraidobjectid eq '"+ids[i]+"' and statecode eq 0",'td_employeeid',1)
    check((i===0 && edit && !matches.length) || matches[0]?.td_employeeid===[id,manager][i],'MAPPING')
  }
  return {users,e,d,m}
}
const statuses=['Draft','Pending Manager','Pending Finance','Approved','Returned','Rejected']
export async function request(db,cfg,id) {
  check(cfg.requests.includes(uuid(id)))
  const r=await db.get('td_travelrequests('+id+')?$select=td_name,td_submissionversion,td_status,td_estimatedamount,_td_departmentid_value,_td_employeeid_value,_transactioncurrencyid_value')
  const status=statuses[r.td_status-795710000],version=r.td_submissionversion
  check(/^TD-QA-[A-Za-z0-9-]{1,24}$/.test(r.td_name) && r._td_departmentid_value===cfg.department &&
    r._transactioncurrencyid_value===uuid(cfg.currency) && status && Number.isSafeInteger(version) &&
    (status==='Draft'?version===0:version>0) && Number.isFinite(r.td_estimatedamount) && r.td_estimatedamount>0 && Math.round(r.td_estimatedamount*100)/100===r.td_estimatedamount,'SCOPE')
  const {users}=await mappings(db,cfg,r._td_employeeid_value)
  return {id,status,version,employee:users[0].id,users,department:cfg.department,environment:cfg.org,
    name:r.td_name,cents:Math.round(r.td_estimatedamount*100),etag:tag(r)}
}
async function admin(db,cfg,actor,c) {
  check(actor.id===cfg.actor)
  if(c.op==='audit'){
    const filter=cfg.requests.concat(cfg.department).map(id=>"td_correlationid eq '"+uuid(id)+"'").join(' or ')
    const r=await db.get('td_auditlogs?$select=td_action,td_occurredon,td_correlationid&$top=40&$orderby=td_occurredon desc&$filter='+encodeURIComponent(filter))
    return {items:r.value.map(a=>({title:a.td_action,detail:a.td_occurredon,id:a.td_correlationid}))}
  }
  if(c.op==='policies'){
    await department(db,cfg)
    const list=await rows(db,'td_travelpolicys','_td_departmentid_value eq '+cfg.department,'td_name,td_travelpolicyid,td_active')
    return {items:list.filter(p=>p.td_name?.startsWith('TD-QA-POLICY-')).map(p=>({id:p.td_travelpolicyid,title:p.td_name,detail:p.td_active?'Enabled':'Disabled'}))}
  }
  if(c.op==='mapping' || c.op==='configure'){
    check(cfg.employees.includes(uuid(c.id)))
    const e=await employee(db,c.id,'Employee'),d=await department(db,cfg)
    if(c.op==='mapping')return {id:c.id,employeeOid:e.td_entraidobjectid,manager:e._td_managerid_value,
      financeOid:d.td_financeapproverobjectid,department:cfg.department,etag:tag(e),deptTag:tag(d)}
    check(c.etag===tag(e) && c.deptTag===tag(d) && c.department===cfg.department,'CONFLICT')
    const {m}=await mappings(db,cfg,c.id,c)
    const ops=[
      {path:'td_employees('+c.id+')',match:c.etag,data:{td_entraidobjectid:c.employeeOid,
        'td_managerid@odata.bind':'/td_employees('+c.manager+')','td_departmentid@odata.bind':'/td_departments('+cfg.department+')'}},
      {path:'td_employees('+c.manager+')',match:tag(m),data:{td_entraidobjectid:m.td_entraidobjectid}},
      {path:'td_departments('+cfg.department+')',match:c.deptTag,data:{td_financeapproverobjectid:c.financeOid}}]
    const proof=await commit(db,ops,audit('QA_ROUTE_UPDATE',actor.id,cfg.department,
      {employee:c.id,oid:c.employeeOid,manager:c.manager,finance:c.financeOid,previous:[e.td_entraidobjectid,e._td_managerid_value,d.td_financeapproverobjectid]}))
    const after=await mappings(db,cfg,c.id)
    check(after.e.td_entraidobjectid===c.employeeOid && after.m.td_employeeid===c.manager &&
      after.d.td_financeapproverobjectid===c.financeOid,'RECONCILE')
    return {proof}
  }
  check(false)
}
export async function command({db,caller,cfg,submit,assignments,resume},c) {
  try {
    await assertHost(db,cfg)
    const who=await caller.get('WhoAmI')
    check(who.OrganizationId===cfg.org)
    const u=await caller.get('systemusers('+uuid(who.UserId)+')?$select=azureactivedirectoryobjectid,isdisabled')
    const oid=uuid(u.azureactivedirectoryobjectid)
    check(u.isdisabled===false)
    const actor=await principal(db,cfg,cfg.people[oid]?.role,oid)
    check(actor.user===who.UserId)
    if(actor.role==='Administrator'){
      if(c.op==='policy'){
        // Caller proves identity. Only the scoped service has write privileges.
        const client={get:p=>p==='WhoAmI'||p.startsWith('systemusers(')?caller.get(p):db.get(p),batch:b=>db.batch(b)}
        const change={...c.change}
        if(change.operation==='create'){
          if(change.id==='' || change.id===undefined)change.id=null
          if(change.etag==='' || change.etag===undefined)change.etag=null
        }
        if(change.until==='')change.until=null
        const result=await saveSyntheticPolicy(client,cfg,change)
        return {...result,ok:!!(result.saved || result.policy)}
      }
      if(c.op!=='recover')return {...await admin(db,cfg,actor,c),ok:true}
    }
    if(c.op==='inbox' || c.op==='open'){
      check(['Manager','Finance'].includes(actor.role))
      const items=[]
      for(const a of await assignments(actor.id)){
        if(a.principal!==actor.id || !cfg.requests.includes(a.request) || (c.op==='open' && c.id!==a.request))continue
        const r=await request(db,cfg,a.request)
        if(r.users.find(v=>v.role===actor.role)?.id===actor.id &&
          authorizeCase(actor,r,a,'openNativeApproval',Date.now()))items.push({id:r.id,title:r.name,
            detail:'USD '+(r.cents/100).toFixed(2)+' | v'+r.version,approval:uuid(a.approval)})
      }
      if(c.op==='open'){
        check(items.length===1 && items[0].approval===c.approval)
        return {ok:true,url:'https://make.powerautomate.com/environments/'+uuid(cfg.environment)+'/approvals/received/'+items[0].approval}
      }
      return {ok:true,items}
    }
    const r=await request(db,cfg,c.id)
    if(c.op==='submit'){
      check(authorizeCase(actor,r,null,'editDraft',Date.now()))
      const outcome=await submit(r.id,r.etag,actor.id)
      check(outcome?.submitted===true && outcome.requestId===r.id,'RECONCILE')
      return {ok:true,submitted:true,requestId:r.id}
    }
    check(actor.role==='Administrator' && actor.id===cfg.actor && c.op==='recover' && r.status==='Pending Manager')
    const key=operationId(r.id,r.version,'approval-claim')
    const prior=await rows(db,'td_auditlogs','td_auditlogid eq '+key,'td_auditlogid',1)
    const history=await rows(db,'td_approvalrecords','td_approvalrecordid eq '+operationId(r.id,r.version,'manager-history'),'td_approvalrecordid',1)
    check(!prior.length && !history.length && (await assignments(r.users[1].id)).every(a=>a.request!==r.id),'RECONCILE')
    // The original approval Flow owns the conditional claim. Never create an approval here.
    check(cfg.recoveryApproved===true && cfg.claimEnforced===true && cfg.projectedFeed!==true)
    const lock=operationId(key,r.version,'approval-claim')
    const payload={key,version:r.version,etag:r.etag,stage:'Manager'}
    const proof=await commit(db,[{path:'td_auditlogs('+lock+')',match:null,
      data:audit('QA_RESUME_CLAIM',oid,r.id,payload)}],audit('QA_RESUME_REQUEST',oid,r.id,payload))
    const outcome=await resume(r.id,r.version,key,r.etag)
    check(outcome?.key===key && outcome.accepted===true,'RECONCILE')
    await commit(db,[],audit('QA_RESUME_ACCEPTED',oid,r.id,{key,proof}))
    return {ok:true,key}
  }catch(e){return {ok:false,reason:e.reason || 'RECONCILE'}}
}
