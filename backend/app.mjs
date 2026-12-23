import {createHash,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync,unlinkSync} from 'node:fs'
import {check,uuid,assertHost,principal,command,commit,audit,rows} from '../scripts/qa-runtime.mjs'
import {submitDraft} from '../scripts/qa-submit-transaction.mjs'
import {delegatedDataverse} from '../scripts/qa-policy-service.mjs'
import {syntheticIssuer,entra} from './identity.mjs'
import {approvals,gateway} from './approvals.mjs'
import {applyDecision} from './decision.mjs'
import {seed,lab} from './sandbox.mjs'
import {writes} from './contract.mjs'

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const canonical=x=>x && typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x
export async function create(env){
  const file=env.TD_STATE,local=env.TD_MODE==='synthetic'
  check(file && (local||env.TD_MODE==='entra'))
  const config=local?null:JSON.parse(readFileSync(env.TD_SCOPE))
  if(!local)check(config.synthetic!==true && config.nativeApproved===true && config.notificationsDisabled===true &&
    config.dlpReviewed===true && config.licenseReviewed===true && config.connectorApproved===true &&
    config.tenant===env.TD_TENANT && config.apiId===env.TD_API_ID && config.client===env.TD_CONNECTOR_ID &&
    config.claimEnforced===true && config.source!==config.org && config.approved===true && config.isolated===true)
  const scope=hash(config)
  writeFileSync(file+'.lock',String(process.pid),{flag:'wx',mode:0o600})
  const close=()=>unlinkSync(file+'.lock')
  try{
    const state=existsSync(file)?JSON.parse(readFileSync(file)):local?seed():
      {scope,jobs:{},enrolled:[],roles:{},grants:{},keys:{},log:[]}
    check(local?state.cfg?.synthetic===true:state.scope===scope)
    const cfg=structuredClone(config||state.cfg)
    const identity=local?await syntheticIssuer(cfg):entra(cfg,env)
    let broken=false
    function save(){
      check(!broken,'BUSY')
      try{
        writeFileSync(file+'.new',JSON.stringify(state),{mode:0o600,flush:true})
        renameSync(file+'.new',file)
      }catch{broken=true;check(false,'BUSY')}
    }
    function log(event,key,details={}){
      state.log.push({time:new Date().toISOString(),event,key,...details})
    }
    const services=local?lab(state,save):{
      db:delegatedDataverse(cfg.origin,identity.service),
      caller:(_,token)=>delegatedDataverse(cfg.origin,()=>identity.delegated(token)),
      invoke:gateway(cfg,identity)}
    const {db}=services
    const upstream=services.invoke
    services.invoke=(verb,p)=>verb==='apply'?applyDecision(db,context(),p):upstream(verb,p)
    await assertHost(db,cfg)
    save()
    const context=()=>({...cfg,people:{...cfg.people,...state.grants}})
    const native=approvals({state,save,db,cfg,invoke:(...args)=>services.invoke(...args),log})
    async function user(oid,token){
      const caller=services.caller(oid,token)
      const resolved=context(), role=resolved.people[oid]?.role
      const actor=await principal(db,resolved,role,oid)
      const who=await caller.get('WhoAmI')
      check(who.OrganizationId===cfg.org && who.UserId===actor.user)
      if(actor.role==='Administrator')check(oid===cfg.actor)
      if(state.grants[oid] || role==='Administrator'){
        const row=await employee(oid)
        check(row.td_role===role)
      }
      return {caller,actor}
    }
    async function employee(oid){
      const id=uuid(cfg.people[oid]?.employee)
      const row=await db.get('td_employees('+id+')?$select=td_role,td_entraidobjectid,statecode,_td_departmentid_value')
      check(row.td_entraidobjectid===oid && row.statecode===0 && row._td_departmentid_value===cfg.department)
      return row
    }
    async function roles(route,actor,c){
      const admin=actor.id===cfg.actor && actor.role==='Administrator'
      if(route==='roles')return {ok:true,role:actor.role,requests:Object.values(state.roles).filter(r=>admin||r.subject===actor.id)}
      if(route==='reconcile'){
        check(admin && cfg.recoveryApproved===true)
        return native.reconcile(c.id)
      }
      if(route==='request'){
        check(!admin && cfg.allowedRoles?.[actor.id]?.includes(c.role) && c.role!==actor.role)
        check(!Object.values(state.roles).some(r=>r.subject===actor.id && r.status==='Pending'),'CONFLICT')
        const row=await employee(actor.id)
        check(row.td_role===actor.role)
        const id=randomUUID()
        state.roles[id]={id,subject:actor.id,role:c.role,status:'Pending',previous:actor.role,etag:row['@odata.etag']}
        log('role-request',id,{subject:actor.id,role:c.role})
        return {ok:true,id}
      }
      const r=state.roles[c.id]
      check(admin && r && r.subject!==actor.id && r.status==='Pending')
      if(c.approve){
        check(cfg.allowedRoles[r.subject]?.includes(r.role) && r.role!=='Administrator')
        const row=await employee(r.subject)
        check(row.td_role===r.previous && row['@odata.etag']===r.etag,'CONFLICT')
        const grant={...cfg.people[r.subject],role:r.role}
        await principal(db,{...cfg,people:{...context().people,[r.subject]:grant}},r.role,r.subject)
        const path='td_employees('+uuid(grant.employee)+')'
        const event=audit('QA_ROLE_GRANTED',actor.id,cfg.department,{request:r.id,subject:r.subject,from:r.previous,to:r.role})
        r.proof=await commit(db,[{path,match:r.etag,data:{td_role:r.role}}],event)
        check((await employee(r.subject)).td_role===r.role,'RECONCILE')
        state.grants[r.subject]=grant
      }
      r.status=c.approve?'Granted':'Rejected'
      log('role-'+r.status,r.id,{by:actor.id,subject:r.subject})
      return {ok:true,status:r.status}
    }
    async function run(route,oid,token,c,key,correlation){
      await assertHost(db,cfg)
      const {caller,actor}=await user(oid,token)
      const mutates=route==='command'?writes(c):route!=='roles'
      const digest=hash([route,canonical(c)])
      const k=hash([oid,actor.role,key||digest])
      if(mutates){
        const prior=state.keys[k]
        if(prior){
          check(prior.digest===digest,'CONFLICT')
          check(prior.value,'RECONCILE')
          log('replay',correlation)
          return prior.value
        }
        state.keys[k]={digest,correlation}
        save()
      }
      let result
      try{
        if(route!=='command')result=await roles(route,actor,c)
        else{
          if(['open','inbox'].includes(c.op))check(['Manager','Finance'].includes(actor.role))
          if(['audit','policies','policy','mapping','configure','recover'].includes(c.op))check(actor.role==='Administrator')
          if(['open','inbox','recover'].includes(c.op))await native.poll()
          // Include only policies proven to belong to the approved QA department.
          let scoped=context()
          if(c.op==='audit'){
            const policies=await rows(db,'td_travelpolicys','_td_departmentid_value eq '+cfg.department,
              'td_name,td_travelpolicyid,_td_departmentid_value')
            const ids=policies.filter(p=>p._td_departmentid_value===cfg.department &&
              p.td_name?.startsWith('TD-QA-POLICY-')).map(p=>uuid(p.td_travelpolicyid))
            scoped={...scoped,requests:[...scoped.requests,...ids]}
          }
          result=await command({db,caller,cfg:scoped,assignments:native.assignments,
            submit:async(id,etag,owner)=>{
              const out=await submitDraft(db,context(),id,etag,owner)
              if(!state.enrolled.includes(id))state.enrolled.push(id)
              save()
              await native.poll()
              return out
            },resume:async(...args)=>{
              if(!state.enrolled.includes(args[0]))state.enrolled.push(args[0])
              save()
              const out=await native.ensure(...args)
              return out
            }},c)
        }
      }catch(e){
        if(mutates && ['DENIED','MAPPING','CONFLICT','SCOPE'].includes(e.reason))delete state.keys[k]
        throw e
      }
      if(mutates){
        if(result.ok)state.keys[k].value=result
        else if(result.reason!=='RECONCILE')delete state.keys[k]
      }
      save()
      return result
    }
    let pending=Promise.resolve(),count=0
    function serial(fn){
      check(!broken && count<64,'BUSY')
      count++
      const job=pending.then(()=>{check(!broken,'BUSY');return fn()}).finally(()=>count--)
      pending=job.catch(()=>{})
      return job
    }
    return {verify:identity.verify,local,close,save,log,serial,run,
      poll:()=>serial(async()=>{await assertHost(db,cfg);await native.poll()}),
      ...(local?{state,issue:identity.issue,services}:{})}
  }catch(e){close();throw e}
}
