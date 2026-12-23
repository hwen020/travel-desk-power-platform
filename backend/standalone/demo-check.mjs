import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
assert.equal(process.env.TD_DEMO_LOCAL,'1')
await import('./demo.mjs')
const url='http://127.0.0.1:8794'
const browser=await chromium.launch({channel:'msedge',headless:true})
const folder=process.env.TD_CAPTURE
if(folder)mkdirSync(folder,{recursive:true})
const page=await browser.newPage({viewport:{width:1440,height:945},locale:'en-US'})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.setDefaultTimeout(7000)
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
const shot=async name=>{if(folder)await page.screenshot({path:folder+'/'+name+'.png'})}
async function login(p,role,first=false){
 if(first)await p.goto(url)
 else await click(p,'Sign out')
 await click(p,role)
 await p.locator('#account').filter({hasText:role.toLowerCase()}).waitFor()
}
async function fill(fields){
 for(const [k,v] of Object.entries(fields))await page.locator('[name="'+k+'"]').fill(String(v))
}
async function save(name){
 const wait=page.waitForResponse(r=>r.url().endsWith('/travel-qa/command'))
 await click(page,name)
 const r=await wait
 assert.equal(r.status(),200,name+' '+JSON.stringify(await r.json()))
 await page.getByText(/^Saved/).waitFor()
}
try{
 const health=await fetch(url+'/travel-qa/health')
 assert.equal((await health.json()).mode,'postgres')
 await page.goto(url)
 await page.getByText('Try a demo role').waitFor()
 await shot('roles')
 await login(page,'Employee',true)
 await click(page,'New Travel Request')
 await fill({destination:'Harbor City',purpose:'Workshop',amount:'825',start:'2031-02-01',end:'2031-02-03'})
 await save('Save draft')
 await fill({label:'Rail',amount:'72.50'})
 await page.locator('input[type=file]').setInputFiles({name:'rail.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic receipt')})
 await save('Add expense')
 await save('Submit')
 await login(page,'Manager')
 await fill({note:'Please revise dates'})
 await save('Return')
 await login(page,'Employee')
 await click(page,'Request History')
 await click(page,'Continue')
 await click(page,'Edit request')
 await fill({end:'2031-02-04'})
 await save('Save draft')
 await save('Resubmit')
 await login(page,'Manager')
 await save('Approve')
 await login(page,'Finance')
 await save('Approve')
 await login(page,'Admin')
 await click(page,'Audit History')
 await page.getByText('FinanceApprove',{exact:true}).waitFor()
 await login(page,'Employee')
 await page.reload()
 await click(page,'Request History')
 await page.getByText('Approved · v2').waitFor()
 const other=await browser.newPage()
 await login(other,'Employee',true)
 await click(other,'Request History')
 assert.equal(await other.getByText(/Harbor City/).count(),0)
 const state=await other.request.post(url+'/state',{headers:{'X-Travel-Client':'desk',Origin:url},data:{}})
 assert.equal((await state.json()).trips.length,0)
 assert.deepEqual(errors,[])
 console.log('PASS four demo roles, receipt, revision, approval, audit, reload and separate visitor state')
}catch(err){await shot('failure');throw err}
finally{await browser.close();process.emit('SIGTERM')}
