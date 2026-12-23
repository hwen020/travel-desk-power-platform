import {start} from './start.mjs'
import {read,home} from './db.mjs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
assert.match(process.env.TD_DATABASE,/^td_rehearsal_/)
const app=await start({port:0,worker:false})
const b=await chromium.launch({channel:'msedge'})
try{
 const p=await b.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(5500)
 await p.goto(app.url)
 await p.locator('[name=login]').fill('admin')
 await p.locator('[name=password]').fill(JSON.parse(read('td_lab-accounts.json')).admin)
 await p.getByText('Sign in',{exact:true}).click()
 await p.getByText('Audit History',{exact:true}).click()
 await p.getByText('83.33%',{exact:true}).waitFor()
 await p.getByText('2032-01 · 6 requests · $2,580.01',{exact:true}).waitFor()
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
 console.log('PASS restored browser analytics, approved, expenses, budget, monthly, 390px')
 await p.evaluate(()=>scrollTo(0,0))
 const time=new Date().toISOString()
 await p.screenshot({path:home('report.png')})
 await p.evaluate(()=>{
   const report=document.querySelector('.metrics')
   report.style.outline='3px solid #087368'
   const note=document.createElement('div')
   note.style.color='#07564d'
   note.textContent='S141 ↓ Restored PostgreSQL · QA'
   report.before(note)
 })
 await p.screenshot({path:home('report-plate.png')})
 writeFileSync(home('report.time'),time)
 await p.getByRole('button',{name:'Policy Management'}).click()
 await p.getByRole('button',{name:'Revoke alternate'}).click()
 await p.getByRole('button',{name:'Grant alternate'}).click()
 await p.getByRole('button',{name:'Revoke alternate'}).waitFor()
 console.log('PASS restored access administration, scoped role revoke + grant')
 await p.getByRole('button',{name:'Sign out'}).click()
 await p.locator('[name=password]').waitFor()
}finally{await b.close();await app.close()}
