import {createHash} from 'node:crypto'
import {operationId,queueFailure} from './qa-operation-key.mjs'
import {processNotification} from './qa-notification-worker.mjs'
import {audit,commit,request,assertHost,check,rows,uuid} from './qa-runtime.mjs'

const digest = value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const pending=['Pending Manager','Pending Finance']
const channelNames=['shared_outlook','shared_office365']
const eventKey=r=>pending.includes(r.status) ?
  digest([uuid(r.id),r.version,r.status]).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/,'$1-$2-8$3-a$4-$5') :
  operationId(r.id,r.version,'notification')
export function message(r) {
  const to=r.users[pending.indexOf(r.status)+1]?.email
  check(typeof to==='string' && /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(to),'MAPPING')
  check(Number.isSafeInteger(r.cents) && r.cents>0 && /^TD-QA-[A-Za-z0-9-]{1,24}$/.test(r.name) &&
    [...pending,'Approved','Returned','Rejected'].includes(r.status))
  const subject='Travel Desk QA | '+r.name+' | v'+r.version
  const body=r.name+' | USD '+(r.cents/100).toFixed(2)+' | '+r.status+' | v'+r.version+' | No action required.'
  return {to,subject,body,key:eventKey(r)}
}
export function action(channel) {
  check(channelNames.includes(channel))
  return {type:'OpenApiConnection',inputs:{host:{
    apiId:'/providers/Microsoft.PowerApps/apis/'+channel,connectionName:channel,operationId:'SendEmailV2'},
    parameters:{'emailMessage/To':"@triggerBody()?['to']",
      'emailMessage/Subject':"@triggerBody()?['subject']",'emailMessage/Body':"@triggerBody()?['body']"},
    retryPolicy:{type:'none'}},runAfter:{}}
}
export function queue(db,cfg,transport) {
  async function readQueue(id){
    const [entry]=await rows(db,'td_auditlogs','td_auditlogid eq '+uuid(id),'td_action,td_correlationid,td_newvalue',1)
    if(!entry)return null
    check(entry.td_action==='QA_DISPATCH','RECONCILE')
    const row=JSON.parse(entry.td_newvalue)
    check(row.key===id && row.requestId===entry.td_correlationid && row.channel===cfg.channel,'RECONCILE')
    return {row,etag:entry['@odata.etag']}
  }
  async function updateQueue(id,etag,row){
    const data=audit('QA_DISPATCH',cfg.worker,row.requestId,row)
    try {
      await commit(db,[{path:'td_auditlogs('+uuid(id)+')',match:etag,data}],
        audit('QA_DISPATCH_'+row.state.toUpperCase(),cfg.worker,row.requestId,row))
      return 'UPDATED'
    }catch(e){if(e.reason==='CONFLICT')return 'CONFLICT';throw e}
  }
  function eligible(row,r){
    return row.status===r.status && row.key===eventKey(r) && row.fingerprint===digest(message(r))
  }
  return {readQueue,updateQueue,eligible,readRequest:id=>request(db,cfg,id),
    verifyRecipient:async(row,r)=>eligible(row,r) && cfg.approvedRecipients.includes(message(r).to),
    async send(row,r){
      const mail=message(r)
      if(!channelNames.includes(cfg.channel) || cfg.enabled!==true || cfg.connectionVerified!==true ||
        !cfg.allowedKeys.includes(row.key) || cfg.blockedKeys.includes(row.key) || typeof transport!=='function'){
        throw Object.assign(new Error('DISABLED'),{definitelyNotSent:true})
      }
      let result
      try {result=await transport(cfg.channel,mail)} catch {throw new Error('UNKNOWN_RESULT')}
      if(result?.accepted!==true || result.key!==row.key || !/^[a-zA-Z0-9_-]{1,100}$/.test(result.runId||''))throw new Error('UNKNOWN_RESULT')
      return result.runId
    }}
}
// Consume an authenticated change event or poll an explicit server-side watch list.
// No replay of recovered historical rows. Existing foreign queue entries require review.
export async function dispatch(db,cfg,event,transport,now=Date.now()){
  await assertHost(db,cfg)
  const r=await request(db,cfg,event.id)
  check((event.status===r.status || event.status==='observe') && event.version===r.version && r.version>0,'STALE')
  const mail=message(r), id=mail.key
  check(cfg.allowedKeys.includes(id) && !cfg.blockedKeys.includes(id) && cfg.approvedRecipients.includes(mail.to))
  const io=queue(db,cfg,transport)
  if(!await io.readQueue(id)){
    const row={key:id,channel:cfg.channel,requestId:r.id,version:r.version,status:r.status,
      state:'pending',failures:0,nextRetry:null,fingerprint:digest(mail)}
    if(await io.updateQueue(id,null,row)!=='UPDATED')return 'CONFLICT'
  }
  if(cfg.enabled!==true)return 'HELD'
  return processNotification(id,io,now)
}
export async function sweep(db,cfg,transport,now){
  const report=[]
  for(const event of cfg.watch){
    try {report.push({id:event.id,state:await dispatch(db,cfg,event,transport,now)})}
    catch(e){report.push({id:event.id,state:e.reason||'RECONCILE'})}
  }
  return report
}
// Private evidence resolver supplied by the operator, never by an app user.
// A missing sent-folder match alone cannot prove non-delivery.
export async function reconcile(db,cfg,id,resolve,now=Date.now()){
  await assertHost(db,cfg)
  const io=queue(db,cfg)
  const {row,etag}=await io.readQueue(id)
  check(['unknown','reconcile'].includes(row.state))
  const evidence=await resolve(id,row.fingerprint)
  check(evidence?.key===id && evidence.fingerprint===row.fingerprint &&
    /^[a-f0-9]{64}$/.test(evidence.proof) && evidence.reviewed===true)
  const next=evidence.accepted===true && evidence.matches===1 ?
    {...row,state:'sent',nextRetry:null} :
    (evidence.matches===0 && evidence.accepted===false && evidence.neverStarted===true && evidence.workerStopped===true ?
      queueFailure(row,{error:'VERIFIED_PRE_SEND',definitelyNotSent:true,now}):null)
  check(next,'RECONCILE')
  return io.updateQueue(id,etag,{...next,proof:evidence.proof})
}
