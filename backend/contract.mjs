import Ajv from 'ajv'
import {check} from '../scripts/qa-runtime.mjs'
export const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,required,properties})
export const str={type:'string',minLength:1,maxLength:4096}
export const envelope=obj({command:str})
export const response=obj({result:{type:'string'}})
export const id={type:'string',pattern:'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'}
const tag={type:'string',pattern:'^W/"[0-9]{1,20}"$'}
const money={type:'integer',minimum:0,maximum:100000000000}
const change={name:{...str,maxLength:120},cap:money,threshold:money,hotelCap:money,
  active:{type:'boolean'},from:str,until:{type:['string','null']}}
const policy={oneOf:[obj({operation:{const:'read'},id}),
  obj({operation:{const:'create'},id:{enum:['',null]},etag:{enum:['',null]},...change},
    ['operation','name','cap','threshold','hotelCap','active','from']),
  obj({operation:{const:'update'},id,etag:tag,...change},['operation','id','etag','name','cap','threshold','hotelCap','active','from'])]}
const commands={audit:{},policies:{},inbox:{},mapping:{id},open:{id,approval:id},submit:{id},recover:{id},
  configure:{id,department:id,etag:tag,deptTag:tag,employeeOid:id,manager:id,financeOid:id},policy:{change:policy}}
export const schemas=Object.fromEntries(Object.entries(commands).map(([op,p])=>[op,obj({op:{const:op},...p})]))
export const roleSchemas={reconcile:obj({id}),
  request:obj({role:{type:'string',enum:['Employee','Manager','Finance']}}),
  decide:obj({id,approve:{type:'boolean'}})
}
const ajv=new Ajv({ownProperties:true,allowUnionTypes:true})
const valid=ajv.compile(envelope),inner=ajv.compile({oneOf:Object.values(schemas)})
const roles=Object.fromEntries(Object.entries(roleSchemas).map(([k,v])=>[k,ajv.compile(v)]))
export function parse(body,route){
  try{
    if(route!=='command'){
      check(roles[route](body))
      return body
    }
    check(valid(body))
    const c=JSON.parse(body.command)
    check(inner(c))
    if(c.op==='policy' && c.change.operation!=='read')c.change.until??=null
    return c
  }catch{check(false,'INVALID')}
}
export const writes=c=>['submit','configure','recover'].includes(c.op) ||
  (c.op==='policy' && c.change.operation!=='read')
export const errors={DENIED:403,SCOPE:403,MAPPING:403,INVALID:400,UNAUTHORIZED:401,CONFLICT:409,
  OVERLAP:409,DUPLICATE:409,RECONCILE:503,UPSTREAM:502,INCOMPLETE:503,TOO_LARGE:413,
  MEDIA:415,NOT_FOUND:404,METHOD:405,INVALID_BUSINESS:422,BUSY:503}
