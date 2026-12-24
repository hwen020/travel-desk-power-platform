import {server} from '../server.mjs'
import {errors} from '../contract.mjs'
import {check} from '../../scripts/qa-runtime.mjs'
import {database,transaction,hash,password,secret} from './db.mjs'
import {event,execute,dispatch,view} from './service.mjs'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

const files={'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript']}
async function input(req){
 check(/^application\/json\b/.test(req.headers['content-type']||''),'MEDIA')
 let n=0,parts=[]
 for await(const part of req){n+=part.length;check(n<=1100000,'TOO_LARGE');parts.push(part)}
 try{const value=JSON.parse(Buffer.concat(parts));check(value&&typeof value==='object'&&!Array.isArray(value));return value}
 catch{check(false,'INVALID')}
}
export async function start({port=8788,worker=true,demo=null}={}){
 const pool=demo?.pool??database()
 if(!demo)check((await pool.query('SELECT n FROM version WHERE n=2')).rowCount===1,'CONFLICT')
 const attempts=new Map()
 const http=server({async standalone(req,res,corr){
  let actor
  try{
   const base=demo?.origin.host??'127.0.0.1:'+http.address().port
   check(req.headers.host===base && (!req.headers.origin||req.headers.origin===(demo?.origin.origin??'http://'+base)))
   res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
   res.setHeader('Referrer-Policy','no-referrer')
   const path=req.url
   if(req.method==='GET'&&path==='/favicon.ico'){
     res.writeHead(204)
     return res.end()
   }
   if(req.method==='GET'&&Object.hasOwn(files,path)){
     const [file,type]=files[path]
     res.setHeader('Content-Type',type+'; charset=utf-8')
     const content=readFileSync(new URL('./public/'+file,import.meta.url))
     if(demo&&path==='/')return res.end(content.toString().replace('<html lang="en">','<html lang="en" data-demo="true">').replaceAll('Independent QA','Demo').replace('Local PostgreSQL','Demo PostgreSQL'))
     return res.end(content)
   }
   if(req.method==='GET'&&path==='/travel-qa/health'){
     await pool.query(demo?'SELECT slot FROM showcase.rooms LIMIT 1':'SELECT n FROM version')
     return res.end(JSON.stringify({ok:true,mode:'postgres'}))
   }
   check(req.method==='POST','METHOD')
   check(req.headers['x-travel-client']==='desk')
   if(demo)demo.guard(req)
   const body=await input(req)
   const token=hash(req.headers.cookie?.match(/(?:^|; *)td=([\w-]+)/)?.[1]||'')
   let cookie
   const result=await transaction(pool,async q=>{
     if(demo)await demo.enter(req,res,path,q,body)
     if(path==='/login'){
       check(/^[a-z]{3,20}$/.test(body.login)&&(demo||typeof body.password==='string'&&body.password.length<=128),'UNAUTHORIZED')
       const now=Date.now()
       const list=(attempts.get('local')||[]).filter(t=>now-t<60000)
       check(list.length<30,'BUSY')
       attempts.set('local',[...list,now])
       const [a]=await q('SELECT * FROM accounts WHERE login=$1 AND enabled AND role_enabled',body.login)
       check(a&&(demo||await password(body.password,a.verifier)),'UNAUTHORIZED')
       actor=a.id
       cookie=secret()
       await q('DELETE FROM sessions WHERE expires<now() OR token=$1',token)
       await q("INSERT INTO sessions VALUES ($1,$2,now()+interval '8 hours')",hash(cookie),a.id)
       await event(q,a.id,'Login',a.id)
       return {}
     }
     const [a]=await q('SELECT a.* FROM accounts a JOIN sessions s ON s.person=a.id WHERE s.token=$1 AND s.expires>now() AND a.enabled AND a.role_enabled',token)
     check(a,'UNAUTHORIZED')
     actor=a.id
     if(path==='/logout'){
       await q('DELETE FROM sessions WHERE token=$1',token)
       cookie=''
       return {}
     }
     if(path==='/state')return view(q,a)
     check(path==='/travel-qa/command','NOT_FOUND')
     let c
     try{c=JSON.parse(body.command)}catch{check(false,'INVALID')}
     check(c&&typeof c.op==='string','INVALID')
     const data=await execute(q,a,c,req.headers['idempotency-key'])
     return {result:JSON.stringify({ok:true,...data})}
   })
   if(cookie!==undefined)res.appendHeader('Set-Cookie','td='+cookie+(demo?.secure?'; Secure':'')+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(cookie?28800:0))
   res.end(JSON.stringify({ok:true,...result}))
  }catch(err){
   const reason=Object.hasOwn(errors,err.reason)?err.reason:err.code==='23505'?'DUPLICATE':
     ['Policy cap','Invalid aggregate','No unique applicable policy','Invalid request','Missing budget'].includes(err.reason)?err.reason:
     ['23514','22008','22P02'].includes(err.code)?'INVALID':'RECONCILE'
   res.statusCode=errors[reason]||422
   if(actor&&!demo)await transaction(pool,q=>event(q,actor,'Blocked',null,{reason,corr})).catch(()=>{})
   if(reason==='RECONCILE')console.error('Review',corr,err.code||err.name)
   res.end(JSON.stringify({ok:false,reason}))
  }
 }})
 await new Promise((done,fail)=>http.once('error',fail).listen(port,demo?.bind??'127.0.0.1',done))
 let running=false
 const timer=worker&&setInterval(async()=>{
   if(running)return
   running=true
   try{if(demo)await demo.tick();else await dispatch(pool)}catch{console.error('Delivery deferred')}finally{running=false}
 },demo?5000:1500)
 return {url:'http://127.0.0.1:'+http.address().port,pool,async close(){
    clearInterval(timer)
    await new Promise(done=>http.close(done))
    await pool.end()
 }}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const app=await start({port:Number(process.env.PORT||8788)})
 console.log('Travel Desk · PostgreSQL · '+app.url)
 let closing=false
 function close(){if(!closing){closing=true;app.close()}}
 process.on('SIGINT',close)
 process.on('SIGTERM',close)
}
