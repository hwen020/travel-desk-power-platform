import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {read,home} from './db.mjs'
import {start} from './start.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const db=process.env.TD_DATABASE
assert.match(db,/^td_rehearsal_[a-z0-9_]+$/)
const folder=home(db+'-evidence')
mkdirSync(folder)
const credentials=JSON.parse(read('td_lab-accounts.json'))
const app=await start({port:0})
const browser=await chromium.launch({channel:'msedge',headless:true})
const pages={},shots=[],faults=[]
let active
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first()
async function click(p,name){active=p;await button(p,name).click()}
async function save(p,name){
 const wait=p.waitForResponse(r=>r.url().endsWith('/travel-qa/command'))
 await click(p,name)
 const r=await wait
 assert.equal(r.status(),200,name+' '+JSON.stringify(await r.json()))
 await p.getByText(/^Saved ·/).waitFor()
}
async function fill(p,fields){
 for(const [k,v] of Object.entries(fields))await p.locator('[name="'+k+'"]').fill(String(v))
}
async function shot(p,title){
 await p.getByRole('heading',{name:title,exact:true}).waitFor()
 for(const width of [1440,390]){
   await p.setViewportSize({width,height:880})
   await p.evaluate(()=>scrollTo(0,0))
   const n=shots.length+1
   const file=folder+'/'+n+'.png'
   await p.screenshot({path:file,fullPage:true})
   const info=await p.evaluate(()=>({
     overflow:document.documentElement.scrollWidth-innerWidth,
     missing:[...document.querySelectorAll('input,select,button')].filter(v=>!v.textContent.trim()&&!v.labels?.length&&!v.getAttribute('aria-label')).length,
     load:performance.getEntriesByType('navigation')[0].duration
   }))
   console.log(n,title,width,info)
   assert.equal(info.overflow,0)
   assert.equal(info.missing,0)
   shots.push({title,width,n,...info,time:new Date().toISOString()})
   // Label the same live DOM for the manual after preserving an unmodified capture.
   await p.evaluate(({n,width})=>{
     const box=document.querySelector('#workspace')
     box.style.outline='3px solid #087368'
     const note=document.createElement('div')
     note.id='plate'
     note.style.cssText='color:#07564d;background:white;padding:12px;font-weight:700'
     note.textContent='S'+(124+n)+'  ↓  Local QA · '+width+' px · PostgreSQL'
     box.before(note)
   },{n,width})
   await p.screenshot({path:folder+'/plate-'+n+'.png',fullPage:true})
   await p.evaluate(()=>{document.getElementById('plate').remove();document.getElementById('workspace').style.outline=''})
 }
}
async function login(user){
 const context=await browser.newContext()
 const p=await context.newPage()
 active=p
 p.setDefaultTimeout(4500)
 p.on('pageerror',err=>faults.push(err.message))
 await p.goto(app.url)
 await fill(p,{login:user,password:credentials[user]})
 await click(p,'Sign in')
 await p.locator('#account').filter({hasText:user}).waitFor()
 pages[user]=p
 return p
}
const refreshed=async p=>{
 const wait=p.waitForResponse(r=>r.url().endsWith('/state'))
 await click(p,'Refresh')
 await wait
 await p.waitForTimeout(90)
}
try{
 const e=await login('employee'),m=await login('manager'),f=await login('finance'),a=await login('admin')
 assert.equal(new Set(await Promise.all(Object.values(pages).map(async p=>(await p.context().cookies())[0].value))).size,4)
 console.log('4 independent authenticated browser contexts')
 await click(e,'New Travel Request')
 await fill(e,{destination:'Harbor City',purpose:'Workshop',amount:'810',start:'2031-02-01',end:'2031-02-03'})
 await shot(e,'New Travel Request')
 await save(e,'Save draft')
 await click(e,'Edit request')
 await fill(e,{purpose:'Engineering workshop',amount:'825'})
 await save(e,'Save draft')
 await fill(e,{label:'Rail',amount:'70'})
 const bytes=Buffer.from('Synthetic receipt · Travel Desk')
 await e.locator('input[type=file]').setInputFiles({name:'train.txt',mimeType:'text/plain',buffer:bytes})
 await save(e,'Add expense')
 await click(e,'Edit expense')
 await fill(e,{amount:'72.50'})
 await save(e,'Update expense')
 await shot(e,'Expense Items')
 await save(e,'Submit')
 await refreshed(m)
 await shot(m,'Manager Approval')
 const download=m.waitForEvent('download')
 await click(m,'Download receipt')
 assert.deepEqual((await import('node:fs')).readFileSync(await (await download).path()),bytes)
 await fill(m,{note:'Please revise dates'})
 await save(m,'Return')
 await refreshed(e)
 await click(e,'Continue')
 await click(e,'Edit request')
 await fill(e,{end:'2031-02-04'})
 await save(e,'Save draft')
 await save(e,'Resubmit')
 await refreshed(m)
 await save(m,'Approve')
 await refreshed(f)
 await shot(f,'Finance Approval')
 await save(f,'Approve')
 await refreshed(e)
 await e.getByText('Approved · v2').waitFor()
 await shot(e,'Request History')
 await click(e,'Employee Dashboard')
 await shot(e,'Employee Dashboard')
 await fill(a,{name:'Seasonal',cap:'1000',threshold:'300',hotelCap:'120',from:'2024-01-01',until:'2024-12-31'})
 await save(a,'Save policy')
 await click(a,'Edit policy')
 await fill(a,{name:'Seasonal revised'})
 await save(a,'Save policy')
 await save(a,'Enable')
 await shot(a,'Policy Management')
 await save(a,'Disable')
 await click(a,'Audit History')
 await a.getByText('FinanceApprove',{exact:true}).waitFor()
 await shot(a,'Audit History')
 await refreshed(e)
 await e.getByRole('button',{name:/^Inbox/}).click()
 await e.getByText(/USD 825.00 · Approved · v2/).waitFor()
 assert.deepEqual(faults,[])
 assert.equal(shots.length,16)
 writeFileSync(folder+'/shots.json',JSON.stringify(shots))
 console.log('PASS independent login · edit · receipt · return · revise · manager · finance · policies · audit · inbox')
}catch(err){
 if(active){await active.screenshot({path:folder+'/failure.png'});console.log((await active.locator('body').innerText()).slice(0,450))}
 throw err
}finally{await browser.close();await app.close()}
