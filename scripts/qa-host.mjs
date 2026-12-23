import {writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {check,command,uuid} from './qa-runtime.mjs'
import {delegatedDataverse} from './qa-policy-service.mjs'
import {projected} from './qa-assignments.mjs'
import {submitDraft} from './qa-submit-transaction.mjs'
import {sweep,action} from './qa-dispatch.mjs'

// Private ingress only. The trusted OAuth host supplies delegated and workload
// credentials separately. Never forward an app token to Dataverse.
export function runtime(cfg,credentials,http=fetch) {
  const db=delegatedDataverse(cfg.origin,credentials.service,http)
  async function invoke(name,body) {
    if(typeof credentials.invoke==='function')return credentials.invoke(name,body)
    const path=cfg.endpoints[name]
    check(/^https:\/\/[a-z0-9.-]+\.azure-api\.net\/travel-qa$/.test(cfg.gateway) &&
      /^[a-z-]+$/.test(path) && Object.hasOwn(cfg.endpoints,name))
    const token=await credentials.gateway()
    check(token)
    const res=await http(cfg.gateway+'/'+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
    check(res.ok,'RECONCILE')
    return res.json()
  }
  return {
    async execute(session,body){
      try{
        check(typeof body?.command==='string' && body.command.length<=4096)
        const caller=delegatedDataverse(cfg.origin,origin=>credentials.onBehalfOf(session,origin),http)
        const result=await command({db,caller,cfg,
          assignments:async principal=>{
            if(cfg.projectedFeed===true)return projected(db,cfg,principal)
            const a=await invoke('assignments',{principal,environment:cfg.environment})
            check(a.complete===true && Array.isArray(a.items) && a.items.length<=50,'INCOMPLETE')
            return a.items
          },
          submit:(id,etag,actor)=>submitDraft(db,cfg,id,etag,actor),
          resume:(id,version,key,etag)=>invoke('resume',{id,version,key,etag})},JSON.parse(body.command))
        return {result:JSON.stringify(result)}
      }catch{return {result:'{"ok":false,"reason":"DENIED"}'}}
    },
    tick:()=>sweep(db,cfg,(channel,mail)=>invoke(channel,mail)),
    start(report){
      check(cfg.schedulerApproved===true && typeof report==='function')
      let running=false
      const handle=setInterval(async()=>{
        if(running)return
        running=true
        try {await report(await this.tick())}
        catch {clearInterval(handle)}
        finally {running=false}
      },60000)
      return ()=>clearInterval(handle)
    }
  }
}

function flow(channel){
  const schema={type:'object',required:['to','subject','body','key'],properties:
    Object.fromEntries(['to','subject','body','key'].map(n=>[n,{type:'string'}]))}
  return {'$schema':'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#',
    contentVersion:'1.0.0.0',parameters:{'$connections':{type:'Object',defaultValue:{}},
      enabled:{type:'Bool',defaultValue:false},recipients:{type:'Array',defaultValue:[]},keys:{type:'Array',defaultValue:[]}},
    triggers:{Receive:{type:'Request',kind:'Http',inputs:{schema}}},
    actions:{Authorized:{type:'If',runAfter:{},
      expression:"@and(equals(parameters('enabled'),true),contains(parameters('recipients'),triggerBody()?['to']),contains(parameters('keys'),triggerBody()?['key']))",
      actions:{Send_once:action(channel),Accepted:{type:'Response',kind:'Http',runAfter:{Send_once:['Succeeded']},
        inputs:{statusCode:200,body:{accepted:true,key:"@triggerBody()?['key']",runId:"@workflow()?['run']?['name']"}}}},
      else:{actions:{Denied:{type:'Response',kind:'Http',runAfter:{},inputs:{statusCode:403,body:{accepted:false}}}}}}}}
}
export function generate(dir){
  mkdirSync(dir,{recursive:false})
  function save(name,value){writeFileSync(join(dir,name+'.json'),JSON.stringify(value,null,2),{flag:'wx'})}
  for(const name of ['shared_outlook','shared_office365'])save(name,flow(name))
  const object=k=>({type:'object',required:[k],properties:{[k]:{type:'string'}}})
  save('connector',{swagger:'2.0',info:{title:'TravelDeskQA',version:'1.0'},schemes:['https'],
    host:'replace.invalid',basePath:'/travel-qa',consumes:['application/json'],produces:['application/json'],
    securityDefinitions:{delegated:{type:'oauth2',flow:'accessCode',authorizationUrl:'https://replace.invalid/authorize',
      tokenUrl:'https://replace.invalid/token',scopes:{execute:'Delegated QA access'}}},security:[{delegated:['execute']}],
    paths:{'/command':{post:{operationId:'Execute',parameters:[{name:'body',in:'body',required:true,schema:object('command')}],
      responses:{200:{description:'Check ok inside result',schema:object('result')}}}}}})
  save('scope.example',{assignmentFeedReviewed:false,projectedFeed:false,schedulerApproved:false,guardVerified:false,writersReviewed:false,approved:false,enabled:false,isolated:false,defaultDeny:true,roleReviewComplete:false,
    recoveryApproved:false,claimEnforced:false,connectionVerified:false,channel:'shared_outlook',origin:'',gateway:'',
    org:'',source:'',actor:'',serviceUser:'',worker:'',adminRole:'',department:'',currency:'',environment:'',
    roles:{},people:{},employees:[],requests:[],watch:[],allowedKeys:[],approvedRecipients:[],blockedKeys:[],
    endpoints:{assignments:'assignments',resume:'resume',shared_outlook:'personal',shared_office365:'enterprise'}})
}
// Four distinct delegated sessions. No mutations or requests for extra rights.
export async function probe(sessions,fixture,read) {
  const seen=new Set(),report=[]
  for(const role of ['Employee','Manager','Finance','Administrator']){
    const session=sessions[role]
    const who=await read(session,'WhoAmI')
    check(who.OrganizationId===fixture.org && who.UserId===uuid(fixture.users[role]) && !seen.has(who.UserId))
    seen.add(who.UserId)
    const expected=fixture.expected[role]
    check(expected.some(x=>x.allow===false) && expected.some(x=>x.allow===true))
    for(const {table,id,allow} of expected){
      check(['td_travelrequests','td_expenseitems','td_employees','td_auditlogs','td_travelpolicys'].includes(table))
      const field=table.slice(0,-1)+'id'
      let visible
      try {const row=await read(session,table+'('+uuid(id)+')?$select='+field);check(row[field]===id);visible=true}
      catch(e){if(![403,404].includes(e.status))throw e;visible=false}
      check(visible===allow,'ACCESS_DRIFT')
      report.push({role,table,visible})
    }
  }
  return report
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)generate(process.argv[2])
