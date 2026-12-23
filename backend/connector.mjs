import {writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {obj,str,id,schemas,roleSchemas,envelope,response,errors} from './contract.mjs'


const success={type:'boolean'}
const failure=obj({ok:success,reason:str})
const scope='api://API_APP_ID/execute'
const base='https://login.microsoftonline.com/TENANT_ID/oauth2/v2.0/'
function operation(operationId,body,schema){
  const parameters=body?[{name:'body',in:'body',required:true,schema:body}]:[]
  const responses={200:{description:'Success',schema,headers:{'X-Correlation-ID':{type:'string'}}}}
  for(const code of new Set(Object.values(errors)))responses[code]={description:'Rejected or unresolved',
    schema:operationId==='Execute'?response:failure}
  return {operationId,summary:operationId,parameters,responses}
}
const record=obj({id,subject:id,role:str,status:str,previous:str,etag:str,proof:id},['id','subject','role','status','previous','etag'])
export const spec={swagger:'2.0',info:{title:'TravelDeskQA',version:'2.0.0'},schemes:['https'],host:'replace.invalid',
  basePath:'/travel-qa',consumes:['application/json'],produces:['application/json'],
  securityDefinitions:{delegated:{type:'oauth2',flow:'accessCode',authorizationUrl:base+'authorize',
    tokenUrl:base+'token',scopes:{[scope]:'Execute approved QA operations'}}},security:[{delegated:[scope]}],
  paths:{
    '/command':{post:{...operation('Execute',envelope,response),
      description:'Stringify one command as command. Parse result as JSON. For conditional writes use a stable Idempotency-Key if supported. See commands.json.'}},
    '/roles':{get:operation('GetRoles',null,obj({ok:success,role:str,requests:{type:'array',items:record}}))},
    '/roles/request':{post:operation('RequestRole',roleSchemas.request,obj({ok:success,id}))},
    '/roles/decide':{post:operation('DecideRole',roleSchemas.decide,obj({ok:success,status:str}))},
    '/approvals/reconcile':{post:operation('ReconcileApproval',roleSchemas.reconcile,obj({ok:success,phase:str}))},
    '/health':{get:{...operation('Health',null,obj({ok:success,mode:str})),security:[]}}
  }}
export const properties={properties:{displayName:'TravelDeskQA',connectionParameters:{
  token:{type:'oauthSetting',oAuthSettings:{identityProvider:'aad',clientId:'CONNECTOR_APP_ID',
    scopes:[scope],redirectMode:'GlobalPerConnector',customParameters:{
      tenantId:{value:'TENANT_ID'},resourceUri:{value:'api://API_APP_ID'},enableOnbehalfofLogin:{value:'false'}},
    properties:{IsFirstParty:'False'}}}},capabilities:[]}}
const list={type:'array',items:obj({id,title:str,detail:str,approval:id},['id','title','detail'])}
const common={ok:{const:true}}
const results={audit:{items:list},inbox:{items:list},open:{url:str},policies:{items:list},submit:{submitted:success,requestId:id},
  recover:{key:id},configure:{proof:id},mapping:{id,department:id,employeeOid:{type:['string','null']},
    manager:{type:['string','null']},financeOid:{type:['string','null']},etag:str,deptTag:str}}
export const replies=Object.fromEntries(Object.entries(results).map(([name,fields])=>[name,obj({...common,...fields})]))
replies.policy={oneOf:[obj({...common,saved:{const:false},policy:{type:'object',required:['id','etag','name','department','currency','cap','threshold','hotelCap','active','from','until']}}),
  obj({...common,saved:{const:true},policyId:id,audit:id,etag:str})]}
export const settings={EnvironmentVariables:[{SchemaName:'td_QAServiceOrigin',Value:'https://replace.invalid'}],
  ConnectionReferences:[{LogicalName:'td_TravelDeskQAService',ConnectionId:'CONNECTION_ID',
  ConnectorId:'/providers/Microsoft.PowerApps/apis/CUSTOM_CONNECTOR_ID'}]}
export function pack(dir){
  mkdirSync(dir,{recursive:true})
  const write=(file,data)=>writeFileSync(join(dir,file+'.json'),JSON.stringify(data,null,2)+'\n')
  write('apiDefinition',spec)
  write('apiProperties',properties)
  write('commands',{requests:schemas,responses:replies,error:failure})
  write('settings.template',settings)
  const payload={key:id,request:id,version:{type:'integer',minimum:1},stage:{enum:['Manager','Finance']},
    principal:id,environment:id,etag:str,notify:{const:false}}
  const task={...payload,approval:id}
  write('gateway',{methods:['POST /travel-qa/approvals/create','POST /travel-qa/approvals/lookup'],
    request:obj(payload),response:{oneOf:[obj({...task,status:{const:'Pending'},expires:{type:'integer'}}),
      obj({...task,status:{enum:['Approve','Return','Reject']},responder:id})]}})
  write('approval-action.template',{type:'OpenApiConnection',inputs:{
    host:{apiId:'/providers/Microsoft.PowerApps/apis/shared_approvals',connectionName:'shared_approvals',operationId:'CreateAnApproval'},
    parameters:{approvalType:'Basic','ApprovalCreationInput/title':'@concat(\'Travel Desk QA \',triggerBody()?[\'key\'])',
      'ApprovalCreationInput/assignedTo':'@outputs(\'Verified_assignee\')',
      'ApprovalCreationInput/enableNotifications':false,'ApprovalCreationInput/enableReassignment':false},
    retryPolicy:{type:'none'}}})
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)pack(process.argv[2]||'connector')
