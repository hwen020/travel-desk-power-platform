// Windows local launcher. No daemon, service registration or process-name kills.
import {spawn,spawnSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,unlinkSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {connect} from 'node:net'
import {randomUUID,randomBytes} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
const home=process.env.TD_HOME
const marker=join(home,'launcher.json')
const read=path=>readFileSync(path,'utf8').trim()
const owner=randomUUID()
const signal=id=>join(home,'stop-'+id)
const meta=()=>JSON.parse(read(marker))
async function until(test){
 for(let i=0;i<120;i++){if(await test())return;await wait(250)}
 throw Error('Timeout. Check the private cluster log and launcher state.')
}
function listening(port){
 return new Promise(resolve=>{
  const socket=connect(port,'127.0.0.1')
  const finish=v=>{socket.destroy();resolve(v)}
  socket.once('connect',()=>finish(true)).once('error',()=>finish(false)).setTimeout(1000,()=>finish(false))
 })
}
const webPort=Number(process.env.TD_WEBPORT||8788),pgPort=Number(process.env.TD_PGPORT||56483)
if([webPort,pgPort].some(p=>!Number.isInteger(p)||p<1024||p>65535)||webPort===pgPort)throw Error('Invalid ports')
const url='http://127.0.0.1:'+webPort
async function health(){
 try{
  const r=await fetch(url+'/travel-qa/health',{signal:AbortSignal.timeout(2000),redirect:'error'})
  const x=await r.json()
  return r.ok && x.ok && x.mode==='postgres'
 }catch{return false}
}
function ready(){
 console.log('Ready at '+url+' · credentials in private TD_HOME/td_lab-accounts.json')
 if(process.env.TD_OPEN_BROWSER==='1'){
  const r=spawnSync('powershell.exe',['-NoProfile','-Command',"Start-Process -FilePath '"+url+"/'"],{windowsHide:true})
  if(r.status!==0)console.warn('Open the local address above manually.')
 }
}
async function stop(){
 if(!existsSync(marker)){console.log('No launcher-owned instance. Manually started processes remain untouched.');return}
 const {id}=meta()
 if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid launcher ownership record')
 writeFileSync(signal(id),'stop')
 await until(()=>!existsSync(marker)||meta().id!==id)
 console.log('Managed instance stopped.')
}
async function start(){
 const {database}=await import('./db.mjs')
 const {start:serve}=await import('./start.mjs')
 const pg=join(home,'pgdata'),pidFile=join(pg,'postmaster.pid')
 const exe=n=>join(process.env.TD_BIN,n+'.exe')
 function must(result){
   if(result.error||result.status!==0)throw Error('Startup or shutdown command failed. Check the local log.')
 }
 async function verify(){
   const pool=database()
   try{if((await pool.query('SELECT n FROM version WHERE n=2')).rowCount!==1)throw Error('Run the reviewed migration first')}
   finally{await pool.end()}
 }
 if(await listening(webPort)){
   if(!await health())throw Error('Web port occupied by another application')
   await verify()
   console.log(existsSync(marker)?'Reusing managed service.':'Reusing existing manual service. Stop it in its own console.')
   ready()
   return
 }
 writeFileSync(marker,JSON.stringify({id:owner,pid:process.pid,webPort,pgPort}),{flag:'wx'})
 let child,web,quit=false
 const ctrl=()=>{quit=true}
 process.on('SIGINT',ctrl)
 process.on('SIGTERM',ctrl)
 try{
   if(!await listening(pgPort)){
     if(existsSync(pidFile))throw Error('Postmaster record exists. Verify the cluster first.')
     if(!existsSync(join(pg,'PG_VERSION'))){
       const file=join(home,'cluster.secret')
       if(existsSync(pg)||existsSync(file)||existsSync(join(home,'runtime.secret')))throw Error('Incomplete installation. Recover before continuing.')
       writeFileSync(file,randomBytes(36).toString('base64')+'\n',{flag:'wx'})
       must(spawnSync(exe('initdb'),['-D',pg,'-U','td_provision','-A','scram-sha-256','--pwfile='+file,'-E','UTF8','--locale=C'],{windowsHide:true,stdio:'inherit'}))
       appendFileSync(join(pg,'postgresql.conf'),"\nlisten_addresses='127.0.0.1'\nport="+pgPort+"\nshared_buffers='32MB'\nmax_connections=25\n")
     }
     child=spawn(exe('postgres'),['-D',pg,'-h','127.0.0.1','-p',String(pgPort)],{windowsHide:true,stdio:['ignore','ignore','pipe']})
     child.stderr.on('data',chunk=>appendFileSync(join(home,'pg.log'),chunk))
     await until(async()=>{
       if(child.exitCode!==null)throw Error('Database startup failed')
       return existsSync(pidFile)&&Number(read(pidFile).split('\n')[0])===child.pid&&read(pidFile).endsWith('ready')&&await listening(pgPort)
     })
   }
   if(!existsSync(pidFile)||Number(read(pidFile).split('\n')[3])!==pgPort)throw Error('Database port belongs to another cluster')
   const control=database(true,'postgres')
   let exists
   try{
     const path=(await control.query('SHOW data_directory')).rows[0].data_directory
     if(path.replaceAll('\\','/').toLowerCase()!==pg.replaceAll('\\','/').toLowerCase())throw Error('Different cluster')
     exists=(await control.query("SELECT 1 FROM pg_database WHERE datname='td_lab'")).rowCount
   }finally{await control.end()}
   if(!exists){
     if(existsSync(join(home,'td_lab-accounts.json')))throw Error('Restore the missing database before proceeding')
     must(spawnSync(process.execPath,[fileURLToPath(new URL('manage.mjs',import.meta.url)),'init','td_lab'],{windowsHide:true,stdio:'inherit'}))
   }
   await verify()
   web=await serve({port:webPort})
   await until(health)
   ready()
   while(!quit&&!existsSync(signal(owner))&&(!child||child.exitCode===null))await wait(300)
 }finally{
   if(web)await web.close()
   if(child&&child.exitCode===null&&existsSync(pidFile)&&Number(read(pidFile).split('\n')[0])===child.pid){
     must(spawnSync(exe('pg_ctl'),['-D',pg,'-m','fast','-w','stop'],{windowsHide:true,stdio:'inherit'}))
   }
   if(existsSync(signal(owner)))unlinkSync(signal(owner))
   if(existsSync(marker)&&meta().id===owner)unlinkSync(marker)
 }
}
try{await (process.argv[2]==='Stop'?stop():start())}
catch(e){console.error(e.code||e.message);process.exitCode=1}
