import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {create} from './app.mjs'
import {check} from '../scripts/qa-runtime.mjs'
import {parse,errors} from './contract.mjs'

const routes=new Map([['/command',['POST','command']],['/roles',['GET','roles']],
  ['/roles/request',['POST','request']],['/roles/decide',['POST','decide']],
  ['/approvals/reconcile',['POST','reconcile']]])
const identifier=/^[a-zA-Z0-9_-]{8,100}$/
async function read(req){
  check(/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''),'MEDIA')
  const chunks=[]
  let n=0
  for await(const chunk of req){
    n+=chunk.length
    check(n<=16384,'TOO_LARGE')
    chunks.push(chunk)
  }
  try{return JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(chunks)))}
  catch{check(false,'INVALID')}
}
export function server(app){
  const http=createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
    const corr=randomUUID()
    res.setHeader('X-Correlation-ID',corr)
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(app.standalone)return app.standalone(req,res,corr)
    if(req.method==='GET' && req.url==='/travel-qa/health'){
      res.end(JSON.stringify({ok:true,mode:app.local?'synthetic':'entra'}))
      return
    }
    let oid,op,route,result,status
    try{
      const matched=req.url.startsWith('/travel-qa/') && routes.get(req.url.slice('/travel-qa'.length))
      check(matched,'NOT_FOUND')
      route=matched[1]
      check(req.method===matched[0],'METHOD')
      const token=req.headers.authorization?.match(/^Bearer ([\w.-]+)$/)?.[1]
      check(token,'UNAUTHORIZED')
      oid=await app.verify(token)
      const key=req.headers['idempotency-key']
      check(!key || identifier.test(key),'INVALID')
      const data=route==='roles'?{}:parse(await read(req),route)
      op=data.op||route
      result=await app.serial(async()=>{
        check(await app.verify(token)===oid,'UNAUTHORIZED')
        return app.run(route,oid,token,data,key,corr)
      })
      if(!result.ok)check(false,result.reason||'INVALID_BUSINESS')
      status=200
    }catch(e){
      const reason=Object.hasOwn(errors,e.reason)?e.reason:
        (typeof e.reason==='string'?'INVALID_BUSINESS':'RECONCILE')
      status=errors[reason]
      result={ok:false,reason}
      if(status===401)res.setHeader('WWW-Authenticate','Bearer')
    }
    try{
      app.log('http',corr,{oid,op,status,reason:result.reason})
      app.save()
    }catch{status=503;result={ok:false,reason:'RECONCILE'}}
    res.statusCode=status
    res.end(JSON.stringify(route==='command'?{result:JSON.stringify(result)}:result))
  })
  http.maxConnections=100
  return http
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const env=process.env
  const app=await create(env)
  const http=server(app)
  const address=app.local?'127.0.0.1':env.TD_BIND||'127.0.0.1'
  let busy=false
  const timer=setInterval(async()=>{
    if(busy)return
    busy=true
    try{await app.poll()}catch{console.error('Approval polling unavailable')}
    finally{busy=false}
  },30000)
  http.listen(Number(env.PORT||8787),address,()=>console.log('TravelDeskQA listening',address,http.address().port,env.TD_MODE))
  let stopping=false
  function shutdown(){
    if(stopping)return
    stopping=true
    clearInterval(timer)
    http.close(async()=>{while(busy)await new Promise(done=>setTimeout(done,50));app.close()})
  }
  process.on('SIGINT',shutdown)
  process.on('SIGTERM',shutdown)
}
