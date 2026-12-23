import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {recovery} from '../scripts/qa-resume-manager.mjs'
import {operationId} from '../scripts/qa-operation-key.mjs'

function fixture(){
  const old=randomUUID(),operator='qa@example.invalid'
  const scope={authorized:true,actor:randomUUID(),employee:randomUUID(),department:randomUUID(),
    id:randomUUID(),name:'TD-QA-PAGES-0123456789abcdef01',cents:4825,operator}
  const parameters={'WebhookApprovalCreationInput/enableNotifications':false,
    'WebhookApprovalCreationInput/enableReassignment':false,'WebhookApprovalCreationInput/assignedTo':operator,
    'WebhookApprovalCreationInput/details':'Synthetic'}
  const path={Finance_required:{actions:{unused:{id:operationId(old,1,'finance-history')}},
    else:{actions:{Manager_approve_final_status:{},notification:{inputs:{parameters:{
      'item/td_action':'QA_NOTIFICATION_QUEUE',key:operationId(old,1,'notification')}}}}}}}
  const expr=()=>({equals:['@and(true,true)',true]})
  const actions={Start_and_wait_for_an_approval:{inputs:{host:{operationId:'StartAndWaitForAnApproval'},parameters}},
    Claim_approval:{inputs:{parameters:{'item/td_auditlogid':operationId(old,1,'approval-claim')}}},
    Manager_verified:{expression:expr(),actions:{history:{id:operationId(old,1,'manager-history')},Manager_decision:{actions:path}}}}
  const filter="td_travelrequestid eq "+old+" and td_name eq 'TD-QA-EMP-TEST' and td_status eq 795710001 and td_submissionversion eq 1"
  const doc={properties:{definition:{triggers:{hook:{inputs:{parameters:{'subscriptionRequest/filterexpression':filter}}}},
    actions:{Condition:{expression:expr(),actions:{QA_process:{actions}}}}}}}
  return {scope,doc,parameters}
}
test('one scoped approval, immutable source, no finance or dispatch',()=>{
  const {scope,doc}=fixture()
  const before=JSON.stringify(doc)
  const out=JSON.stringify(recovery(doc,scope,0))
  assert.equal(JSON.stringify(doc),before)
  assert.ok(out.includes(operationId(scope.id,1,'manager-history')))
  assert.ok(out.includes(operationId(scope.id,1,'approval-claim')))
  assert.ok(out.includes(scope.actor))
  assert.match(out,/no_delivery_authorized/)
  assert.doesNotMatch(out,/unused|SendEmail/)
  assert.equal(out,JSON.stringify(recovery(doc,scope,0)))
})
test('reject changed operator, notification settings, missing approval and out of scope amounts',()=>{
  const {scope,doc,parameters}=fixture()
  for(const edit of [{operator:'other@example.invalid'},{authorized:false},{cents:9100},{name:'other'}]){
    assert.throws(()=>recovery(doc,{...scope,...edit}))
  }
  parameters['WebhookApprovalCreationInput/enableNotifications']=true
  assert.throws(()=>recovery(doc,scope))
})
