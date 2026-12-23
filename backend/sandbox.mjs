import {randomUUID as uid} from 'node:crypto'
import {check} from '../scripts/qa-runtime.mjs'
const tag='@odata.etag'
export function seed(){
  const state={jobs:{},enrolled:[],roles:{},grants:{},log:[],keys:{},native:{}}
  const people={},roles={},users={},employees={},requests={},policies={}
  const ids={},dept=uid(),currency=uid(),environment=uid()
  for(const role of ['Employee','Manager','Finance','Administrator','Trainee']){
    const oid=ids[role]=uid(),kind=role==='Trainee'?'Employee':role
    roles[kind]??=uid()
    const user=uid(),employee=uid()
    users[user]={azureactivedirectoryobjectid:oid,systemuserid:user,isdisabled:false,
      internalemailaddress:role+'@example.invalid',systemuserroles_association:[{roleid:roles[kind]}]}
    people[oid]={role:kind,department:dept,employee}
    employees[employee]={td_employeeid:employee,statecode:0,td_role:kind,td_entraidobjectid:oid,
      _td_departmentid_value:dept,[tag]:'W/"1"'}
  }
  users[Object.keys(users).at(-1)].systemuserroles_association.push({roleid:roles.Manager})
  const employee=people[ids.Employee].employee
  employees[employee]._td_managerid_value=people[ids.Manager].employee
  const common={_td_departmentid_value:dept,_transactioncurrencyid_value:currency,[tag]:'W/"1"'}
  for(const [n,status] of [0,1,2].entries()){
    const id=uid()
    requests[id]={...common,td_travelrequestid:id,td_name:'TD-QA-PAGES-LAB'+n,
      td_status:795710000+status,td_submissionversion:status?1:0,td_estimatedamount:42,
      _td_employeeid_value:employee,_ownerid_value:Object.keys(users)[0],td_startdate:'2030-01-01',
      td_enddate:'2030-01-02',td_destination:'Test',td_businesspurpose:'Synthetic travel'}
  }
  const policy=uid()
  policies[policy]={...common,td_travelpolicyid:policy,td_name:'TD-QA-POLICY-BASE',td_active:true,
    td_requestcap:500,td_dailyhotelcap:100,td_singleapprovalthreshold:80,td_effectivefrom:'2029-01-01',td_effectiveuntil:null}
  const department={...common,statecode:0,td_name:'TD-QA-POLICY-LAB',td_annualbudget:10000,td_financeapproverobjectid:ids.Finance}
  state.tables={systemusers:users,td_employees:employees,td_departments:{[dept]:department},td_travelrequests:requests,
    td_travelpolicys:policies,td_auditlogs:{},td_approvalrecords:{},td_expenseitems:{}}
  state.cfg={org:uid(),source:uid(),environment,serviceUser:uid(),department:dept,currency,people,roles,
    employees:[employee],requests:Object.keys(requests),actor:ids.Administrator,adminRole:roles.Administrator,
    allowedRoles:{[ids.Trainee]:['Manager','Employee']},isolated:true,approved:true,defaultDeny:true,guardVerified:true,
    roleReviewComplete:true,writersReviewed:true,recoveryApproved:true,claimEnforced:true,nativeApproved:true,synthetic:true}
  state.ids=ids
  state.enrolled.push(Object.keys(requests)[2])
  return state
}
// Implements only the Dataverse projections used by the QA command handlers.
export function lab(state,save){
  const cfg=state.cfg
  function client(oid){
    return {async get(path){
      if(path==='WhoAmI')return {OrganizationId:cfg.org,UserId:oid?
        Object.values(state.tables.systemusers).find(u=>u.azureactivedirectoryobjectid===oid)?.systemuserid:cfg.serviceUser}
      const [route,qs]=path.split('?'),[table,id]=route.split(/[()]/)
      const data=state.tables[table]
      if(id)return structuredClone(data[id])
      const filter=new URLSearchParams(qs).get('$filter')||''
      let value=Object.values(data)
      if(table==='systemusers')value=value.filter(x=>filter.includes(x.azureactivedirectoryobjectid))
      if(table==='td_employees')value=value.filter(x=>filter.includes(x.td_entraidobjectid))
      if(table==='td_travelrequests')value=value.filter(x=>x.td_status>795710000 && x.td_status<=795710003)
      if(table==='td_travelpolicys' && filter.includes('td_active'))value=value.filter(x=>x.td_active)
      if(table==='td_auditlogs')value=value.filter(x=>filter.includes(filter.startsWith('td_auditlogid')?x.td_auditlogid:x.td_correlationid))
      if(table==='td_approvalrecords')value=value.filter(x=>filter.includes(x.td_approvalrecordid))
      return structuredClone({value})
    },async batch({body}){
      check(!oid)
      const tables=structuredClone(state.tables)
      const lines=body.split('\r\n')
      let result=''
      for(const [n,line] of lines.entries()){
        if(!line.startsWith('PATCH '))continue
        const [,table,id]=line.match(/v9\.2\/(\w+)\(([^)]+)\)/)
        const old=tables[table][id],data=JSON.parse(lines[n+4])
        if(lines[n+1]!== (old?'If-Match: '+old[tag]:'If-None-Match: *'))return 'HTTP/1.1 412 Conflict'
        for(const k of Object.keys(data))if(k.endsWith('@odata.bind')){
          const target=data[k].split(/[()]/)[1]
          data['_'+k.split('@')[0]+'_value']=target
          delete data[k]
        }
        tables[table][id]={...old,...data,[table.slice(0,-1)+'id']:id,
          [tag]:'W/"'+(Number(old?.[tag].split('"')[1]||0)+1)+'"'}
        result+='HTTP/1.1 204 No Content\r\n'
      }
      check(result)
      state.tables=tables
      save()
      return result
    }}
  }
  async function invoke(action,p){
    const row=state.tables.td_travelrequests[p.request]
    let task=state.native[p.key]
    if(action==='create'){
      check(row[tag]===p.etag && !task)
      task=state.native[p.key]={...p,approval:uid(),expires:Date.now()+3600000,status:'Pending'}
      save()
    }
    return structuredClone(task)
  }
  return {db:client(),caller:client,invoke}
}
