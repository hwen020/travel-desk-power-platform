import {check,uuid,rows,commit,audit,request,mappings} from './qa-runtime.mjs'
import {evaluatePolicy} from './qa-policy-contract.mjs'
import {message} from './qa-dispatch.mjs'

// New isolated installations only. All writers must use the department version
// lock. DraftGuard serializes expense changes on the parent version.
export async function submitDraft(db,cfg,id,etag,actor){
  check(cfg.guardVerified===true && cfg.writersReviewed===true)
  const r=await request(db,cfg,id)
  check(r.status==='Draft' && r.employee===actor && r.etag===etag && r.name.startsWith('TD-QA-PAGES-'),'CONFLICT')
  const path='td_travelrequests('+id+')'
  const raw=await db.get(path+'?$select=td_startdate,td_enddate,td_destination,td_businesspurpose,_td_employeeid_value,_ownerid_value')
  check(raw['@odata.etag']===etag && raw._ownerid_value===r.users[0].user,'CONFLICT')
  const {e,m,users}=await mappings(db,cfg,raw._td_employeeid_value)
  check(users.every((u,i)=>u.id===r.users[i].id),'MAPPING')
  const deptPath='td_departments('+cfg.department+')'
  const dept=await db.get(deptPath+'?$select=td_annualbudget,td_name,_transactioncurrencyid_value,td_financeapproverobjectid')
  check(dept.td_financeapproverobjectid===users[2].id,'CONFLICT')
  const cents=(v,field)=>{
    const amount=v[field],n=Math.round(amount*100)
    check(v._transactioncurrencyid_value===cfg.currency && Number.isSafeInteger(n) && n>=0 && n/100===amount,'INVALID')
    return n
  }
  const date=x=>{
    const day=x?.slice(0,10)
    check(day && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
      new Date(day).toISOString().startsWith(day),'INVALID')
    return day
  }
  const start=date(raw.td_startdate),end=date(raw.td_enddate),year=start.slice(0,4)
  check(raw.td_destination?.length<=150 && raw.td_businesspurpose?.length<=500,'INVALID')
  const scope='_td_departmentid_value eq '+cfg.department
  const [policies,used,expenses]=await Promise.all([
    rows(db,'td_travelpolicys',scope+' and td_active eq true',
      'td_travelpolicyid,td_requestcap,td_singleapprovalthreshold,td_effectivefrom,td_effectiveuntil,_transactioncurrencyid_value'),
    rows(db,'td_travelrequests',scope+' and td_startdate ge '+year+'-01-01T00:00:00Z and td_startdate lt '+
      (Number(year)+1)+'-01-01T00:00:00Z and (td_status eq 795710001 or td_status eq 795710002 or td_status eq 795710003)',
      'td_estimatedamount,_transactioncurrencyid_value',4999),
    rows(db,'td_expenseitems','_td_travelrequestid_value eq '+id,'td_amount,_transactioncurrencyid_value',4999)])
  const p=policies.map(v=>({id:uuid(v.td_travelpolicyid),active:true,department:cfg.department,
    from:date(v.td_effectivefrom),until:v.td_effectiveuntil===null?null:date(v.td_effectiveuntil),
    threshold:cents(v,'td_singleapprovalthreshold'),cap:cents(v,'td_requestcap')}))
  const budget=cents(dept,'td_annualbudget')
  const committed=used.reduce((sum,v)=>sum+cents(v,'td_estimatedamount'),0)
  const total=expenses.reduce((sum,v)=>sum+cents(v,'td_amount'),0)
  const after=await db.get(deptPath+'?$select=td_name')
  const decision=evaluatePolicy({request:{department:cfg.department,amount:r.cents,destination:raw.td_destination,
    purpose:raw.td_businesspurpose,start,end},employee:{department:e._td_departmentid_value},department:{budget},
    policies:p,committed,expenses:total,budgetRevision:dept['@odata.etag'],currentBudgetRevision:after['@odata.etag']})
  check(decision.passed,decision.reason)
  const policy=p.find(v=>v.id===decision.policyId)
  check(policy.threshold<=policy.cap,'INVALID')
  const snapshot=audit('QA_POLICY_SUBMISSION_SNAPSHOT',actor,id,{v:0,a:r.cents/100,t:policy.threshold/100,
    c:policy.cap/100,b:budget/100,u:committed/100,e:total/100,o:decision.overBudget,f:decision.financeRequired})
  snapshot.td_name=snapshot.td_action
  snapshot.td_oldvalue=[policy.id,policy.from,policy.until||'','true'].join('|')
  snapshot['td_travelrequestid@odata.bind']='/'+path
  const target={...r,status:'Pending Manager',version:1}
  const key=message(target).key
  const ops=[
    {path:deptPath,match:dept['@odata.etag'],data:{td_name:dept.td_name}},
    ...[e,m].map(v=>({path:'td_employees('+v.td_employeeid+')',match:v['@odata.etag'],data:{td_entraidobjectid:v.td_entraidobjectid}})),
    {path:'td_auditlogs('+id+')',match:null,data:snapshot},
    {path,match:etag,data:{td_status:795710001,td_submissionversion:1,td_overbudget:decision.overBudget,
      td_submittedon:new Date().toISOString(),td_idempotencykey:id+'-v1','td_policyid@odata.bind':'/td_travelpolicys('+policy.id+')'}}]
  await commit(db,ops,audit('QA_SUBMITTED',actor,id,{key,version:1,status:target.status}))
  const saved=await request(db,cfg,id)
  const proof=await db.get('td_auditlogs('+id+')?$select=td_action,td_newvalue')
  check(saved.status===target.status && saved.version===1 && proof.td_action===snapshot.td_action &&
    proof.td_newvalue===snapshot.td_newvalue,'RECONCILE')
  return {submitted:true,requestId:id}
}
