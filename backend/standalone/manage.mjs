import {database,transaction,store,read,secret,password,hash} from './db.mjs'
import {randomUUID as uid} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {home} from './db.mjs'
const [mode,target='td_lab',name='snapshot.json']=process.argv.slice(2)
if(!/^td_[a-z0-9_]+$/.test(target)||!/^[a-z0-9_-]+\.json$/.test(name))throw Error('Invalid target')
const tables=['accounts','departments','policies','trips','expenses','tasks','audit','replay','outbox','inbox']
async function init(){
 const pool=database(true,'postgres')
 try{
  if(!existsSync(home('runtime.secret')))store('runtime.secret',secret())
  if(!(await pool.query("SELECT 1 FROM pg_roles WHERE rolname='td_web'")).rowCount){
    const pass=JSON.parse(read('runtime.secret'))
    if(!/^[A-Za-z0-9_-]{43}$/.test(pass))throw Error('Private secret format')
    await pool.query("CREATE ROLE td_web LOGIN PASSWORD '"+pass+"'")
  }
  await pool.query('CREATE DATABASE '+target)
 }finally{await pool.end()}
}
async function seed(q){
 const ids={},creds={}
 for(const [login,role] of Object.entries({manager:'Manager',finance:'Finance',admin:'Administrator',employee:'Employee',alternate:'Manager',other:'Employee'})){
   ids[login]=uid()
   creds[login]=secret()
   await q('INSERT INTO accounts(id,login,verifier,role,enabled,dept,manager) VALUES($1,$2,$3,$4,true,$5,$6)',ids[login],login,await password(creds[login]),role,'LAB',
     login==='employee'?ids.manager:login==='other'?ids.alternate:null)
 }
 await q("INSERT INTO departments VALUES ('LAB',200000,$1)",ids.finance)
 await q("INSERT INTO policies(id,dept,data) VALUES($1,'LAB',$2)",uid(),
  {name:'Standard',active:true,cap:500000,threshold:50000,hotelCap:15000,currency:'USD',department:'LAB',from:'2025-01-01',until:null})
 store(target+'-accounts.json',creds)
}
if(['init','restore'].includes(mode))await init()
const pool=database(true,target)
try{
 await transaction(pool,async q=>{
  if(mode==='down'){
    if(process.env.TD_ROLLBACK!==target||!target.startsWith('td_rehearsal_'))throw Error('Rollback allowed only on named rehearsal')
    await q('DROP SCHEMA desk CASCADE')
    return
  }
  if(['init','restore','migrate','reload'].includes(mode)){
    await q(readFileSync(new URL('./001.sql',import.meta.url),'utf8'))
    await q('GRANT USAGE ON SCHEMA desk TO td_web; GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA desk TO td_web; GRANT DELETE ON sessions TO td_web; REVOKE UPDATE ON audit,replay,inbox FROM td_web; REVOKE INSERT,UPDATE ON version,accounts FROM td_web; GRANT UPDATE(enabled) ON accounts TO td_web')
    await q(readFileSync(new URL('./002.sql',import.meta.url),'utf8'))
    if(mode==='init')await seed(q)
    if(mode==='restore'||mode==='reload'){
      const {data,digest}=JSON.parse(read(name))
      if(hash(JSON.stringify(data))!==digest||JSON.parse(read(name+'.sha256'))!==digest)throw Error('Snapshot mismatch')
      for(const t of tables)await q('INSERT INTO '+t+' SELECT * FROM jsonb_populate_recordset(null::'+t+',$1)',JSON.stringify(data[t]))
    }
  }else if(mode==='upgrade'){
    const [v]=await q('SELECT n FROM version FOR UPDATE')
    if(v.n!==1)throw Error('Expected version one')
    await q(readFileSync(new URL('./002.sql',import.meta.url),'utf8'))
  }else if(mode==='backup'||mode==='verify'){
    await q('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    const data={}
    await q("SET LOCAL TIME ZONE 'UTC'")
    for(const t of tables)data[t]=(await q('SELECT to_jsonb(t) AS row FROM '+t+' t ORDER BY to_jsonb(t)::text')).map(x=>x.row)
    const digest=hash(JSON.stringify(data))
    if(mode==='backup'){
      store(name,{data,digest})
      store(name+'.sha256',digest)
    }else if(digest!==JSON.parse(read(name+'.sha256')))throw Error('Readback mismatch')
    console.log('verified tables',tables.length,'records',Object.values(data).flat().length)
  }else throw Error('Invalid action')
 })
 console.log(mode,target,'OK')
}finally{await pool.end()}
