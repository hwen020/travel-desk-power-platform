// Optional, isolated demo entry point. Never import a local or enterprise data source.
import pg from 'pg'
import {readFileSync} from 'node:fs'
import {start} from './start.mjs'
import {secret,hash,transaction} from './db.mjs'
import {dispatch} from './service.mjs'
import {check} from '../../scripts/qa-runtime.mjs'

const setup=process.argv[2]==='provision'
const local=process.env.TD_DEMO_LOCAL==='1'
const origin=new URL(local?'http://127.0.0.1:8794':process.env.RENDER_EXTERNAL_URL)
if(!local&&origin.protocol!=='https:')throw Error('HTTPS required')
const config=local?{
 host:'127.0.0.1',port:56483,database:process.env.TD_DEMO_DATABASE,
 user:setup?'td_provision':'td_web',
 password:setup?readFileSync(process.env.TD_HOME+'/cluster.secret','utf8').trim():
 JSON.parse(readFileSync(process.env.TD_HOME+'/runtime.secret','utf8'))
}:{
 host:process.env.PGHOST,port:5432,database:process.env.PGDATABASE,
 user:process.env.PGUSER,password:process.env.PGPASSWORD,ssl:{rejectUnauthorized:true}
}
if(!/^td_demo_[a-z0-9_]+$/.test(config.database)||!config.host||!config.password||
 (!setup&&config.user!=='td_web'))throw Error('Dedicated demo database required')
const pool=new pg.Pool({...config,max:4,connectionTimeoutMillis:6000,statement_timeout:10000})
const slots=6
const policy=JSON.stringify({name:'Standard',active:true,cap:500000,threshold:50000,hotelCap:15000,
 currency:'USD',department:'LAB',from:'2025-01-01',until:null})

async function provision(q){
 // Only a fresh database. All changes including schema creation are transactional.
 const existing=await q("SELECT 1 FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname NOT IN ('public','information_schema')")
 if(existing.length||(await q("SELECT 1 FROM pg_tables WHERE schemaname='public'")).length)throw Error('Use an empty database')
 await q('CREATE SCHEMA showcase; REVOKE ALL ON SCHEMA showcase FROM PUBLIC; GRANT USAGE ON SCHEMA showcase TO td_web')
 await q('CREATE TABLE showcase.rooms(slot integer PRIMARY KEY, visitor text UNIQUE, expires timestamptz, writes integer DEFAULT 0); GRANT SELECT,UPDATE ON showcase.rooms TO td_web')
 const migration=n=>readFileSync(new URL('./00'+n+'.sql',import.meta.url),'utf8')
 for(let slot=1;slot<=slots;slot++){
   const schema='visit_'+slot
   await q('INSERT INTO showcase.rooms(slot) VALUES($1)',slot)
   await q(migration(1).replaceAll('desk',schema))
   await q(`GRANT USAGE ON SCHEMA ${schema} TO td_web;
     GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA ${schema} TO td_web;
     GRANT DELETE ON sessions TO td_web;
     REVOKE UPDATE ON audit,replay,inbox FROM td_web;
     REVOKE INSERT,UPDATE ON version,accounts FROM td_web;
     GRANT UPDATE(enabled) ON accounts TO td_web`)
   await q(migration(2))
   for(const role of ['Manager','Finance','Administrator','Employee']){
     await q(`INSERT INTO accounts(id,login,verifier,role,enabled,dept,manager)
       VALUES(gen_random_uuid(),$1,'disabled',$2,true,'LAB',
         (SELECT id FROM accounts WHERE login='manager' AND $2='Employee'))`,
       role==='Administrator'?'admin':role.toLowerCase(),role)
   }
   await q("INSERT INTO departments SELECT 'LAB',200000,id FROM accounts WHERE login='finance'")
   await q("INSERT INTO policies(id,dept,data) VALUES(gen_random_uuid(),'LAB',$1)",policy)
   // A fixed target and fixed search path constrain cleanup to this expired workspace.
   await q(`CREATE FUNCTION showcase.expire_${slot}() RETURNS void LANGUAGE plpgsql SECURITY DEFINER
     SET search_path=pg_catalog,${schema},pg_temp AS $fn$
     BEGIN
       UPDATE showcase.rooms SET visitor=NULL,expires=NULL,writes=0
         WHERE slot=${slot} AND expires<=now();
       IF FOUND THEN
         TRUNCATE sessions,expenses,tasks,trips,audit,replay,outbox,inbox,policies;
         UPDATE accounts SET role_enabled=true;
         INSERT INTO policies(id,dept,data) VALUES(gen_random_uuid(),'LAB','${policy}');
       END IF;
     END $fn$;
     REVOKE ALL ON FUNCTION showcase.expire_${slot}() FROM PUBLIC;
     GRANT EXECUTE ON FUNCTION showcase.expire_${slot}() TO td_web`)
 }
}
function schema(slot){
 check(Number.isInteger(slot)&&slot>=1&&slot<=slots,'INVALID')
 return 'visit_'+slot
}
async function enter(req,res,path,q,body){
 if(path==='/login')check(['employee','manager','finance','admin'].includes(body.login),'DENIED')
 const token=req.headers.cookie?.match(/(?:^|; *)visit=([\w-]{43})(?:;|$)/)?.[1]
 let [room]=token?await q('SELECT * FROM showcase.rooms WHERE visitor=$1 AND expires>now() FOR UPDATE',hash(token)):[]
 if(!room){
   check(path==='/login','UNAUTHORIZED')
   const id=secret()
   ;[room]=await q(`UPDATE showcase.rooms SET visitor=$1,expires=now()+interval '30 minutes'
     WHERE slot=(SELECT slot FROM showcase.rooms WHERE visitor IS NULL ORDER BY slot LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING *`,hash(id))
   check(room,'BUSY')
   res.appendHeader('Set-Cookie','visit='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800'+(local?'':'; Secure'))
 }
 if(path==='/travel-qa/command'){
   check(room.writes<80&&Buffer.byteLength(JSON.stringify(body))<=65536,'BUSY')
   await q('UPDATE showcase.rooms SET writes=writes+1 WHERE slot=$1',room.slot)
 }
 await q('SET LOCAL search_path='+schema(room.slot)+',pg_catalog')
}
async function tick(){
 const {rows}=await pool.query('SELECT slot,expires<=now() AS expired FROM showcase.rooms WHERE visitor IS NOT NULL')
 for(const {slot,expired} of rows){
   const scope=schema(slot)
   if(expired)await pool.query('SELECT showcase.expire_'+slot+'()')
   else await dispatch(pool,undefined,scope)
 }
}
let minute=0,count=0
function guard(req){
 check(req.headers.origin===origin.origin,'DENIED')
 const now=Math.floor(Date.now()/60000)
 if(now!==minute){minute=now;count=0}
 check(++count<=360,'BUSY')
}
if(setup){
 try{await transaction(pool,provision)}finally{await pool.end()}
}else{
 const {rows:[who]}=await pool.query(`SELECT current_user AS name,current_database() AS db,
   rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls AS elevated FROM pg_roles WHERE rolname=current_user`)
 if(who.name!=='td_web'||who.db!==config.database||who.elevated)throw Error('Restricted runtime role required')
 await tick()
 const app=await start({port:local?8794:Number(process.env.PORT||10000),
   demo:{pool,origin,secure:!local,bind:local?'127.0.0.1':'0.0.0.0',enter,tick,guard}})
 console.log('Isolated Travel Desk demo ready')
 process.once('SIGTERM',()=>app.close())
 process.once('SIGINT',()=>app.close())
}
