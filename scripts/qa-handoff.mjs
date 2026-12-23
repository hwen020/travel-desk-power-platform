import {operationId} from './qa-operation-key.mjs'
import {authorizeCase} from './qa-access-contract.mjs'

// All reads are performed by the host. No employee or decision authority comes from Canvas.
const id = x => typeof x==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)
export function pendingNotice(request,snapshot) {
  const r=request
  if(!id(r?.id) || !id(r.environment) || !id(r.employee) || r.status!=='Pending Manager' ||
    !Number.isSafeInteger(r.version) || r.version<1 || !Number.isSafeInteger(r.cents) || r.cents<=0 ||
    r.currency!=='USD' || r.synthetic!==true || snapshot?.event!=='QA_POLICY_SUBMISSION_SNAPSHOT' ||
    !['id','version','environment','employee','currency','cents'].every(k=>snapshot[k]===r[k])) throw Error('Unverified snapshot')
  const amount=Math.floor(r.cents/100)+'.'+String(r.cents%100).padStart(2,'0')
  return {body:'USD '+amount+' | '+r.status+' | v'+r.version+' | No action required.'}
}

export function assignedRows(subject,pairs,now) {
  if(!Array.isArray(pairs) || !['Manager','Finance'].includes(subject?.role))return []
  return pairs.filter(p=>authorizeCase(subject,p?.request,p?.assignment,'openNativeApproval',now))
    .map(({request:r})=>({id:r.id,status:r.status,version:r.version,cents:r.cents}))
}

// on a new, independently authorized submission only. Never backfill historical requests.
export async function handoff(event,io) {
  if(!id(event?.id) || !id(event.environment) || !Number.isSafeInteger(event.version) || event.version<1)return 'DENIED'
  const scope=await io.approvedScope()
  if(scope?.isolated!==true || scope.enabled!==true || scope.environment!==event.environment ||
    !Number.isFinite(scope.start) || !Number.isFinite(event.created) || event.created<scope.start)return 'DENIED'
  const load=async()=>{
    const record=await io.load(event.id)
    const r=record?.request
    if(!r || r.id!==event.id || r.environment!==event.environment || event.version!==r.version ||
      r.created!==event.created || !id(r.manager) || r.manager===r.employee || !id(r.department) ||
      !r.etag || r.synthetic!==true || r.manager!==record.authorizedManager || record.managerActive!==true ||
      record.history || record.nativeApproval || record.complete!==true)return null
    const decision=reconcilePending(r)
    if(!decision.routable)return null
    try{pendingNotice(r,decision.snapshot)}catch{return null}
    return r
  }
  const before=await load()
  if(!before)return 'HOLD'
  const key=operationId(event.id,event.version,'approval-claim')
  try{
    if(await io.claimIfAbsent(key,event,before.etag)!=='CREATED')return 'RECONCILE'
    const current=await load()
    if(!current || !['etag','employee','manager','cents','department','managerObject','employeeObject','financeObject','policyId'].every(k=>current[k]===before[k]))return 'RECONCILE'
    if(JSON.stringify(before.snapshot)!==JSON.stringify(current.snapshot))return 'RECONCILE'
    const approval=await io.createNativeOnce({key,request:current.id,version:current.version,
      manager:current.manager,managerObject:current.managerObject})
    if(!id(approval) || await io.bindApproval(key,approval)!==true)return 'RECONCILE'
    return 'WAIT_EXISTING_APPROVAL'
  }catch{return 'RECONCILE'}
}

// Translate the v19 persisted decision only after the host has joined the exact
// request, policy and audit keys. A current policy cannot replace this snapshot.
export function reconcilePending(row) {
  const fail=reason=>({valid:false,routable:false,reason})
  if(![row?.id,row?.environment,row?.employee,row?.department,row?.policyId].every(id) ||
      row.synthetic!==true || row.currency!=='USD' || row.version!==1 ||
      row.status!=='Pending Manager' || row.auditId!==row.id || row.auditRequest!==row.id ||
      row.auditPolicy!==row.policyId || row.operation!==row.id+'-v1' ||
      row.event!=='QA_POLICY_SUBMISSION_SNAPSHOT' || row.active!==true)return fail('SCOPE')
  const dates=[row.fromDate,row.start,row.end,...(row.until===null?[]:[row.until])]
  if(!dates.every(d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d) ||
      dates.some((d,i)=>i>0 && d<dates[i-1]))return fail('WINDOW')
  const s=row.snapshot
  if(s?.v!==0 || typeof s.o!=='boolean' || typeof s.f!=='boolean')return fail('VERSION')
  const amounts=['a','t','c','b','u','e'].map(k=>s[k])
  if(!amounts.every(v=>Number.isFinite(v) && v>=0 && Number.isSafeInteger(Math.round(v*100)) &&
      Math.round(v*100)/100===v))return fail('PRECISION')
  const [amount,threshold,cap,budget,used,expense]=amounts.map(v=>Math.round(v*100))
  if(!amount || amount!==row.cents || expense>amount || amount>cap || threshold>cap ||
      !Number.isSafeInteger(used+amount) || s.o!==(used+amount>budget) ||
      s.f!==(s.o || amount>threshold))return fail('DECISION')
  const missing=[]
  if(!id(row.employeeObject))missing.push('EMPLOYEE_OBJECT')
  if(!id(row.manager) || !id(row.managerObject) || row.manager===row.employee ||
     row.managerObject===row.employeeObject || row.managerActive!==true)missing.push('MANAGER')
  if(s.f && (!id(row.financeObject) || row.financeObject===row.employeeObject ||
     row.financeObject===row.managerObject || row.financeActive!==true))missing.push('FINANCE')
  return {valid:true,routable:missing.length===0,missing,financeRequired:s.f,
    snapshot:{id:row.id,event:row.event,version:1,environment:row.environment,
              employee:row.employee,currency:'USD',cents:amount}}
}
