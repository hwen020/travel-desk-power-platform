import pg from 'pg'
import {randomBytes,scrypt,createHash,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
pg.types.setTypeParser(1082,x=>x)
export const home=name=>join(process.env.TD_HOME,name)
export const read=name=>readFileSync(home(name),'utf8').trim()
export const store=(name,data)=>writeFileSync(home(name),JSON.stringify(data),{mode:0o600,flag:'wx'})
export const secret=()=>randomBytes(32).toString('base64url')
export const hash=x=>createHash('sha256').update(x).digest('hex')
export async function password(text,verify){
 const salt=verify?.split('.')[0]||secret()
 const key=await promisify(scrypt)(text,salt,64,{N:32768,maxmem:64*1024*1024})
 return verify?timingSafeEqual(key,Buffer.from(verify.split('.')[1],'hex')):salt+'.'+key.toString('hex')
}
export function database(provision=false,db=process.env.TD_DATABASE||'td_lab'){
 if(!/^td_[a-z0-9_]+$/.test(db)&&db!=='postgres')throw Error('Invalid database')
 return new pg.Pool({host:'127.0.0.1',port:Number(process.env.TD_PGPORT||56483),database:db,max:5,user:provision?'td_provision':'td_web',
  password:provision?read('cluster.secret'):JSON.parse(read('runtime.secret')),options:'-c search_path=desk,pg_catalog',connectionTimeoutMillis:5000})
}
export async function transaction(pool,fn){
 const c=await pool.connect()
 try{
   await c.query('BEGIN')
   await c.query("SET LOCAL lock_timeout='5s'")
   const q=async(sql,...args)=>(await c.query(sql,args)).rows
   const val=await fn(q)
   await c.query('COMMIT')
   return val
 } catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
