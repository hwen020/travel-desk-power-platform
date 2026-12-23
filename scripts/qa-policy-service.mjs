// Deploy behind a delegated Dataverse client. Configuration is server-owned.
// Only an isolated synthetic department and an approved business administrator.
import { randomUUID } from 'node:crypto'
import { validatePolicyWrite } from './qa-access-contract.mjs'

const guid = v => typeof v==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v)
const tag = v => typeof v==='string' && /^W\/"[0-9]+"$/.test(v)
const denied = reason => ({saved:false,reason})
const cents = v => typeof v==='number' && Number.isFinite(v) ? Math.round(v*100) : null
const date = v => typeof v==='string' ? v.slice(0,10) : null
function policy(raw,department) {
  return {id:raw.td_travelpolicyid,name:raw.td_name,department:raw._td_departmentid_value,
    currency:raw._transactioncurrencyid_value===department.currencyId?'USD':'',
    active:raw.td_active,cap:cents(raw.td_requestcap),threshold:cents(raw.td_singleapprovalthreshold),
    hotelCap:cents(raw.td_dailyhotelcap),from:date(raw.td_effectivefrom),until:date(raw.td_effectiveuntil),
    etag:raw['@odata.etag']}
}
export function changeSet(ops) {
  const batch='batch_'+randomUUID(), part='changeset_'+randomUUID()
  const lines=['--'+batch,'Content-Type: multipart/mixed; boundary='+part,'']
  for (const [index,{path,match,data}] of ops.entries()) {
    lines.push('--'+part,'Content-Type: application/http','Content-Transfer-Encoding: binary',
      'Content-ID: '+(index+1),'','PATCH /api/data/v9.2/'+path+' HTTP/1.1',
      match?'If-Match: '+match:'If-None-Match: *','Content-Type: application/json','',JSON.stringify(data))
  }
  lines.push('--'+part+'--','--'+batch+'--','')
  return {contentType:'multipart/mixed; boundary='+batch,body:lines.join('\r\n')}
}

// No bearer token or role claim is accepted in the command. The host derives
// client from the authenticated caller and supplies an immutable approved scope.
export async function saveSyntheticPolicy(client,cfg,command) {
  if(cfg?.approved!==true || cfg.isolated!==true || cfg.roleReviewComplete!==true ||
     ![cfg.org,cfg.department,cfg.actor,cfg.adminRole,cfg.currency].every(guid))return denied('DENIED')
  const who=await client.get('WhoAmI')
  if(who.OrganizationId!==cfg.org || !guid(who.UserId))return denied('DENIED')
  const user=await client.get('systemusers('+who.UserId+')?$select=azureactivedirectoryobjectid,isdisabled&$expand=systemuserroles_association($select=roleid)')
  if(user.isdisabled!==false || user.azureactivedirectoryobjectid!==cfg.actor ||
     !user.systemuserroles_association?.some(r=>r.roleid===cfg.adminRole))return denied('DENIED')
  const dept=await client.get('td_departments('+cfg.department+')?$select=td_name,_transactioncurrencyid_value')
  if(!dept.td_name?.startsWith('TD-QA-POLICY-') || !tag(dept['@odata.etag']) ||
     dept._transactioncurrencyid_value!==cfg.currency)return denied('SCOPE')
  const department={id:cfg.department,environment:cfg.org,currency:'USD',currencyId:cfg.currency}
  const actor={id:cfg.actor,active:true,role:'Administrator',policyDepartments:[cfg.department],environment:cfg.org}
  const rows=await client.get('td_travelpolicys?$filter=_td_departmentid_value%20eq%20'+cfg.department+
    '&$select=td_travelpolicyid,td_name,td_active,td_dailyhotelcap,td_requestcap,td_singleapprovalthreshold,td_effectivefrom,td_effectiveuntil,_td_departmentid_value,_transactioncurrencyid_value')
  if(rows['@odata.nextLink'] || !Array.isArray(rows.value))return denied('INCOMPLETE')
  const list=rows.value.map(r=>policy(r,department))
  if(list.some(x=>x.department!==cfg.department || !x.name?.startsWith('TD-QA-POLICY-')))return denied('SCOPE')
  if(!command || !['create','update','read','limits'].includes(command.operation))return denied('INVALID')
  if(command.operation==='read'){
    const row=list.find(x=>x.id===command.id)
    return guid(command.id) && tag(row?.etag) ? {saved:false,policy:row} : denied('SCOPE')
  }
  const create=command.operation==='create'
  const current=create?null:list.find(p=>p.id===command.id)
  if(create ? command.id!==null || command.etag!==null : !guid(command.id) || !current || !tag(command.etag))return denied('CONFLICT')
  if(command.operation==='limits'){
    if(current.etag!==command.etag)return denied('CONFLICT')
    command={...current,operation:'update',cap:command.cap,threshold:command.threshold}
  }
  const {name,cap,threshold,hotelCap,from,until,active}=command
  if(typeof name!=='string' || name!==name.trim() || /[\x00-\x1f]/.test(name) || !name.startsWith('TD-QA-POLICY-') || [cap,threshold,hotelCap].some(v=>!Number.isSafeInteger(v)||v>100000000000))
    return denied('INVALID')
  const candidate={id:command.id,department:cfg.department,currency:'USD',name,cap,threshold,hotelCap,from,until,active}
  const verdict=validatePolicyWrite(actor,department,current,command.etag,candidate,{complete:true,rows:list})
  if(verdict!=='VALIDATED')return denied(verdict)
  if(list.some(x=>x.id!==command.id && x.name.trim().toLowerCase()===name.toLowerCase()))return denied('DUPLICATE')
  const id=current?.id??randomUUID(), audit=randomUUID()
  const data={td_name:name,td_requestcap:cap/100,td_singleapprovalthreshold:threshold/100,
    td_dailyhotelcap:hotelCap/100,td_active:active,td_effectivefrom:from+'T00:00:00Z',
    td_effectiveuntil:until===null?null:until+'T00:00:00Z'}
  if(create){
    data['td_departmentid@odata.bind']='/td_departments('+cfg.department+')'
    data['transactioncurrencyid@odata.bind']='/transactioncurrencies('+cfg.currency+')'
  }
  const event={td_name:'QA_POLICY_'+audit,td_action:create?'QA_POLICY_CREATE':'QA_POLICY_UPDATE',
    td_correlationid:id,td_actorobjectid:cfg.actor,td_occurredon:new Date().toISOString(),
    td_oldvalue:JSON.stringify(current),td_newvalue:JSON.stringify({...candidate,id}),td_severity:795710400}
  if(event.td_oldvalue.length>2000 || event.td_newvalue.length>2000)return denied('AUDIT_LIMIT')
  // Same-value department update serializes cooperating writers on its row version.
  // All three operations must succeed inside a single Dataverse change set.
  const batch=changeSet([{path:'td_departments('+cfg.department+')',match:dept['@odata.etag'],data:{td_name:dept.td_name}},
    {path:'td_travelpolicys('+id+')',match:command.etag,data},
    {path:'td_auditlogs('+audit+')',match:null,data:event}])
  let response
  try { response=await client.batch(batch) } catch {return {saved:false,reason:'RECONCILE',id,audit}}
  if(typeof response!=='string')return {saved:false,reason:'RECONCILE',id,audit}
  const statuses=[...response.matchAll(/^HTTP\/1\.1 (\d{3})\b/gm)].map(m=>Number(m[1]))
  if(statuses.includes(412))return denied('CONFLICT')
  if(statuses.length!==3 || !statuses.every(x=>[200,201,204].includes(x)))return {saved:false,reason:'RECONCILE',id,audit}
  const hold={saved:false,reason:'RECONCILE',id,audit}
  try {
    const actual=policy(await client.get('td_travelpolicys('+id+')?$select=td_travelpolicyid,td_name,_td_departmentid_value,_transactioncurrencyid_value,td_active,td_requestcap,td_singleapprovalthreshold,td_dailyhotelcap,td_effectivefrom,td_effectiveuntil'),department)
    const evidence=await client.get('td_auditlogs('+audit+')?$select=td_auditlogid,td_name,td_correlationid,td_actorobjectid,td_action,td_oldvalue,td_newvalue,td_severity')
    const after=await client.get('td_departments('+cfg.department+')?$select=td_name')
    if(!tag(actual.etag) || actual.etag===current?.etag ||
       !tag(after['@odata.etag']) || after['@odata.etag']===dept['@odata.etag'] ||
       after.td_name!==dept.td_name || evidence.td_auditlogid!==audit ||
       Object.entries({...candidate,id}).some(([k,v])=>actual[k]!==v) ||
       Object.entries(event).some(([k,v])=>k!=='td_occurredon' && evidence[k]!==v))return hold
    return {saved:true,policyId:id,audit,etag:actual.etag}
  }catch{return hold}
}

export function delegatedDataverse(origin, getDelegatedToken, transport=fetch) {
  if(!/^https:\/\/[a-z0-9-]+\.crm[0-9]*\.dynamics\.com$/.test(origin))throw new Error('Invalid approved origin')
  async function call(path,options){
    if(path.includes('..') || path.includes('://') || path.startsWith('/'))throw new Error('Invalid route')
    const token=await getDelegatedToken(origin)
    if(!token)throw new Error('No caller token')
    const response=await transport(origin+'/api/data/v9.2/'+path,{...options,redirect:'error',
      signal:AbortSignal.timeout(30000),headers:{...options.headers,Authorization:'Bearer '+token,'OData-Version':'4.0'}})
    if(!response.ok)throw new Error('Dataverse HTTP '+response.status)
    return response
  }
  return {
    async get(path){return (await call(path,{method:'GET',headers:{Accept:'application/json'}})).json()},
    async batch({body,contentType}){
      return (await call('$batch',{method:'POST',headers:{'Content-Type':contentType},body})).text()
    }
  }
}
