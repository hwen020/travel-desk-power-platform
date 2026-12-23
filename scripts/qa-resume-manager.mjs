// Derive an isolated manager-only QA recovery from a reviewed native flow.
// Never modifies the source definition, directory, employee role or request status directly.
import assert from 'node:assert/strict'
import {operationId} from './qa-operation-key.mjs'

export function recovery(template,scope,now=Date.now()){
  const {id,name,cents,operator,employee,department,actor}=scope
  assert.equal(scope.authorized,true)
  for(const key of [id,employee,department,actor])assert.match(key,/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/)
  assert.match(name,/^TD-QA-PAGES-[0-9a-f]{18}$/)
  assert.ok([4825,5315].includes(cents))
  const [tr]=Object.values(template.properties.definition.triggers)
  const [,old,title]=/^td_travelrequestid eq ([a-f0-9-]{36}) and td_name eq '(TD-QA-EMP-[a-z0-9-]+)' and td_status eq 795710001 and td_submissionversion eq 1$/i.exec(tr.inputs.parameters['subscriptionRequest/filterexpression'])
  assert.notEqual(old,id)
  let raw=JSON.stringify(template)
  for(const op of ['approval-claim','manager-history','finance-history','notification']){
    const key=operationId(old,1,op)
    assert.ok(raw.includes(key))
    raw=raw.replaceAll(key,operationId(id,1,op))
  }
  const flow=JSON.parse(raw.replaceAll(title,name).replaceAll(old,id).replaceAll('QA-'+old.slice(0,8)+'-V1','QA-'+id.slice(0,8)+'-V1'))
  const def=flow.properties.definition
  const guard=def.actions.Condition
  const actions=guard.actions.QA_process.actions
  const approval=actions.Start_and_wait_for_an_approval
  const params=approval.inputs.parameters
  const prefix='WebhookApprovalCreationInput/'
  assert.equal(approval.inputs.host.operationId,'StartAndWaitForAnApproval')
  assert.match(operator,/^[^@,;\s]+@[^@,;\s]+$/)
  assert.equal(params[prefix+'assignedTo'],operator)
  assert.equal(params[prefix+'enableNotifications'],false)
  assert.equal(params[prefix+'enableReassignment'],false)
  params[prefix+'details']+=' USD '+(cents/100).toFixed(2)+'. Same-account QA only.'
  const key=operationId(id,1,'approval-claim')
  assert.equal(actions.Claim_approval.inputs.parameters['item/td_auditlogid'],key)
  const approved=actions.Manager_verified.actions.Manager_decision.actions
  // Keep the original native decision and explicit finalization. No finance assignment is authorized.
  const f=approved.Finance_required
  assert.ok(f.else.actions.Manager_approve_final_status)
  f.actions={Stop_unexpected_route:{type:'Terminate',inputs:{runStatus:'Failed'},runAfter:{}}}
  const snapshot="json(toLower(first(body('Read_snapshot')?['value'])?['td_newvalue']))"
  const pin=read=>[['td_estimatedamount',cents/100],['_td_employeeid_value',"'"+employee+"'"],
    ['_td_departmentid_value',"'"+department+"'"],['td_overbudget',false],['statecode',0]].map(([field,value])=>
     "equals(body('"+read+"')?['"+field+"'],"+value+")").join(',')
  function extend(condition,extra){
    const old=condition.expression.equals[0]
    assert.ok(old.startsWith('@and('))
    condition.expression.equals[0]='@and('+old.slice(1)+','+extra+')'
  }
  extend(guard,[pin('Get_a_row_by_ID'),"equals("+snapshot+"?['f'],false)",
    "greaterOrEquals("+snapshot+"?['t'],"+cents/100+")",
    "less(ticks(utcNow()),ticks('"+new Date(now+1800000).toISOString()+"'))"].join(','))
  extend(actions.Manager_verified,pin('Manager_readback')+
    ",equals(toLower(first(body('Start_and_wait_for_an_approval')?['responses'])?['responder']?['id']),'"+actor+"')")
  for(const value of Object.values(approved.Finance_required.else.actions)){
    const v=value.inputs?.parameters
    if(v?.['item/td_action']==='QA_NOTIFICATION_QUEUE')v['item/td_newvalue']='{"state":"held","reason":"no_delivery_authorized"}'
  }
  def.triggers={Poll:{type:'Recurrence',recurrence:{frequency:'Hour',interval:1},runtimeConfiguration:{concurrency:{runs:1}}}}
  const data=JSON.stringify(def)
  assert.equal(data.match(/StartAndWaitForAnApproval/g)?.length,1)
  assert.doesNotMatch(data,/SendEmail|shared_outlook|shared_office365|triggerBody\(|triggerOutputs\(/i)
  return flow
}
