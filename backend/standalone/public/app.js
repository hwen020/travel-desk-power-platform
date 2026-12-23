const get=id=>document.getElementById(id)
const format = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
const usd = cents => format.format(cents / 100);
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function button(text, click, secondary = false) {
  const node = element('button', text, secondary ? 'secondary' : '');
  node.type = 'button';
  node.addEventListener('click', click);
  return node;
}
function field(name, label, {value = '', type = 'text', choices, required = true} = {}) {
  const wrapper = element('label', label);
  const input = element(choices ? 'select' : type === 'textarea' ? 'textarea' : 'input');
  input.name = name;
  if (choices) for (const [key, description] of choices) input.add(new Option(description, key));
  else if (type !== 'textarea') input.type = type;
  if (type === 'number') { input.step = '0.01'; input.min = '0'; }
  if (!choices && ['destination','purpose','reason','reference','role_name','template_name'].includes(name)) {
    input.maxLength = ['purpose','reason'].includes(name) ? 250 : 120;
  }
  if (value !== '' || !choices) input.value = value;
  input.required = required;
  wrapper.append(input);
  return wrapper;
}

const pages={Employee:['Employee Dashboard','New Travel Request','Expense Items','Request History'],
 Manager:['Manager Approval'],Finance:['Finance Approval'],Administrator:['Policy Management','Audit History']}
let data,page,selected,edit,expense,policy
const root=get('workspace')
const msg=(s='',err=false)=>{
 const node=get('notice')
 node.textContent=s
 node.hidden=!s
 node.className=err?'failure':''
}
async function api(path,body={},key){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Travel-Client':'desk',
  ...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(body)})
 const x=await res.json()
 if(!res.ok){
   if(res.status===401)login()
   throw Error(x.reason==='CONFLICT'?'Record changed. Refresh and try again.':x.reason)
 }
 return x.result?JSON.parse(x.result):x
}
async function run(fn){
 try{msg();await fn()}catch(e){msg(e.message,true)}
}
function action(label,fn,primary=false){
 return button(label,()=>run(fn),!primary)
}
function group(...items){
 const div=element('div',undefined,'actions')
 div.append(...items)
 return div
}
function card(title,...items){
 const box=element('section')
 box.append(element('h2',title),...items)
 root.append(box)
 return box
}
function form(fields,label,submit){
 const node=element('form'),save=element('button',label)
 node.append(...fields,save)
 let last,key
 node.onsubmit=e=>{
   e.preventDefault()
   if(save.disabled)return
   const values=Object.fromEntries(new FormData(node))
   const signature=JSON.stringify(values)
   if(signature!==last){last=signature;key=crypto.randomUUID()}
   save.disabled=true
   run(()=>submit(values,key)).finally(()=>save.disabled=false)
 }
 return node
}
const label=r=>'TD-'+r.id.slice(0,8)+' · '+r.destination
const p=s=>element('p',s)
const money=(k,title,value)=>field(k,title+' (USD)',{type:'number',value:value==null?'':(value/100).toFixed(2)})
const cents=x=>Math.round(Number(x)*100)
const date=(name,value,required=true)=>field(name,name[0].toUpperCase()+name.slice(1),{type:'date',value,required})
function login(){
 data=page=selected=edit=expense=policy=null
 get('nav').replaceChildren()
 get('account').textContent='Private workspace'
 get('tools').replaceChildren()
 const wrap=element('div',undefined,'welcome')
 const info=element('section',undefined,'welcome-card')
 info.append(element('strong','TRAVEL & EXPENSE','eyebrow'),element('h1','Manage the whole trip in one workspace.'),p('Plan a trip, attach receipts and follow each decision.'))
 const access=element('section',undefined,'welcome-flow')
 if(document.documentElement.dataset.demo){
   access.append(element('h2','Try a demo role'),p('Use sample data only. Sign out to switch roles in this browser. Your workspace expires after 30 minutes.'))
   for(const role of ['Employee','Manager','Finance','Admin']){
     access.append(action(role,async()=>{
       await api('/login',{login:role.toLowerCase()})
       await refresh()
     },true))
   }
 }else access.append(element('h2','Independent workspace'),form([field('login','Account'),field('password','Password',{type:'password'})],'Sign in',async v=>{
   await api('/login',v)
   await refresh()
 }))
 wrap.append(info,access)
 root.replaceChildren(wrap)
}
async function refresh(){
 data=await api('/state')
 page??=pages[data.role][0]
 draw()
}
function go(name,id){
 selected=id;edit=expense=policy=null;page=name
 draw()
}
async function write(c,key){
 const result=await api('/travel-qa/command',{command:JSON.stringify(c)},key||crypto.randomUUID())
 edit=expense=policy=null
 if(c.op==='draft'||c.op==='expense'){selected=result.id;page='Expense Items'}
 if(c.op==='submit')page='Request History'
 await refresh()
 msg('Saved · '+(result.status||'Changes recorded'))
}
function metrics(list){
 const box=element('div',undefined,'metrics')
 for(const [title,value] of list){
   const cell=element('div',undefined,'metric')
   cell.append(element('strong',value),element('span',title));box.append(cell)
 }
 root.append(box)
}
function draw(){
 const nav=get('nav')
 nav.replaceChildren()
 for(const name of pages[data.role]){
   const b=button(name,()=>run(()=>go(name)))
   if(name===page)b.setAttribute('aria-current','page')
   nav.append(b)
 }
 get('account').textContent=data.login+'  /  '+data.role
 get('tools').replaceChildren(action('Refresh',refresh),action('Inbox ('+data.inbox.length+')',()=>go('Inbox')),
   action('Sign out',async()=>{await api('/logout');login()}))
 const title=element('h1',page)
 title.tabIndex=-1
 root.replaceChildren(title)
 title.focus()
 const trips=data.trips
 if(page==='Inbox'){
   card('Notifications',...(data.inbox.length?data.inbox.map(n=>p(n.body+' · '+new Date(n.delivered).toLocaleString())):[p('No notifications yet.')]))
 }else if(page==='New Travel Request'){
   const r=trips.find(x=>x.id===edit)
   card(r?'Edit '+label(r):'Trip details',form([
    field('destination','Destination',{value:r?.destination}),field('purpose','Business purpose',{value:r?.purpose}),
    date('start',r?.starts),date('end',r?.ends),money('amount','Estimate',r?.amount)],
    'Save draft',(v,key)=>write({...v,amount:cents(v.amount),op:'draft',id:r?.id,rev:r?.rev},key)))
 }else if(page==='Expense Items'){
   const drafts=trips.filter(r=>['Returned','Draft'].includes(r.status))
   const r=drafts.find(x=>x.id===selected)||drafts[0]
   if(!r)return card('No editable requests',action('New request',()=>go('New Travel Request')))
   const choose=field('trip','Request',{value:r.id,choices:drafts.map(x=>[x.id,label(x)])})
   choose.lastChild.onchange=e=>go(page,e.target.value)
   const item=r.items.find(v=>v.id===expense)
   const file=field('receipt','Synthetic receipt · up to 750 KB',{type:'file',required:false})
   card('Expense details',choose,p('Estimate '+usd(r.amount)+' · Expenses '+usd(r.total)),
    form([field('label','Description',{value:item?.label}),money('amount','Amount',item?.amount),file],
     item?'Update expense':'Add expense',async(v,key)=>{
       let receipt
       if(v.receipt.size>750000)throw Error('Receipt too large')
       if(v.receipt.size)receipt=await new Promise((done,fail)=>{
         const reader=new FileReader()
         reader.onload=()=>done(reader.result.split(',')[1])
         reader.onerror=fail;reader.readAsDataURL(v.receipt)
       })
       await write({op:'expense',id:r.id,rev:r.rev,label:v.label,amount:cents(v.amount),item:item?.id,receipt},key)
     }))
   const box=card('Review before submission')
   details(r,box,true)
   box.append(group(action('Edit request',()=>{page='New Travel Request';edit=r.id;draw()}),
     action(r.status==='Returned'?'Resubmit':'Submit',()=>write({op:'submit',id:r.id,rev:r.rev}),true)))
 }else if(page==='Policy Management')policies()
 else if(page==='Audit History'){
   const d=data.report
   metrics([['Submitted',d.requests],['Estimate',usd(d.cents)],['Expenses',usd(d.expenses)],['Approved',d.approved],
    ['Annual budget',usd(d.budget)],['Pending',d.pending],['Avg. approval (min)',d.minutes??'—'],['Over budget',d.overbudget],['Within budget',d.compliance==null?'—':d.compliance+'%']])
   card('Department · LAB · Monthly estimates',...data.trends.map(x=>p(x.month+' · '+x.requests+' requests · '+usd(x.amount))))
   for(const h of data.held)card('Delivery on hold',p(h.failures+' failed attempts'),action('Retry delivery',()=>write({op:'retry',id:h.id})))
   for(const a of data.audit){
     const info=element('details')
     info.append(element('summary','Details'),p(JSON.stringify(a.detail)))
     card(a.kind,p(a.login+' · '+new Date(a.at).toLocaleString()+' · '+(a.subject||'')),info)
   }
 }else{
   if(page==='Employee Dashboard')metrics([['My requests',trips.length],['Pending',trips.filter(r=>r.status.startsWith('Pending')).length],
    ['Approved',trips.filter(r=>r.status==='Approved').length],['Expenses',usd(trips.reduce((n,r)=>n+r.total,0))]])
   if(!trips.length)card('Nothing waiting',p('No matching requests.'))
   for(const r of trips){
    const box=card(label(r),element('strong',r.status+' · v'+r.version,'tag'),p(r.starts+' — '+r.ends+' · '+usd(r.amount)+' · '+r.purpose))
    details(r,box)
    if(r.task){
      const reason=field('note','Reason for return or rejection',{required:false})
      box.append(reason,group(...['Approve','Return','Reject'].map(outcome=>action(outcome,()=>write({
        op:'decide',id:r.id,rev:r.rev,task:r.task,outcome,note:reason.lastChild.value}),outcome==='Approve'))))
    }else if(['Draft','Returned'].includes(r.status))box.append(action('Continue',()=>go('Expense Items',r.id)))
   }
 }
}
function details(r,box,editable=false){
 if(r.snapshot)box.append(p(r.snapshot.policy.name+' · '+(r.snapshot.overBudget?'Over budget':'Within budget')+
  (r.snapshot.financeRequired?' · Finance required':' · Manager only')))
 for(const i of r.items){
   const row=group(p(i.label+' · '+usd(i.amount)))
   if(editable)row.append(action('Edit expense',()=>{expense=i.id;selected=r.id;draw()}))
   if(i.attached)row.append(action('Download receipt',async()=>{
     const x=await api('/travel-qa/command',{command:JSON.stringify({op:'receipt',id:r.id,item:i.id})})
     const link=element('a')
     link.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(x.receipt),c=>c.charCodeAt(0))],{type:'application/octet-stream'}))
     link.download='receipt.bin';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
   }))
   box.append(row)
 }
 for(const h of r.history)box.append(p('v'+h.version+' · '+h.stage+' · '+h.outcome+' '+h.note))
}
function policies(){
 const row=data.policies.find(x=>x.id===policy)
 const d=row?.data
 card(row?'Edit policy':'New policy',form([field('name','Name',{value:d?.name}),money('cap','Cap',d?.cap),money('threshold','Threshold',d?.threshold),
 money('hotelCap','Hotel cap',d?.hotelCap),date('from',d?.from),date('until',d?.until||'',false),
 field('active','Status',{value:d?.active?'true':'false',choices:[['false','Disabled'],['true','Enabled']]})],
 'Save policy',(v,key)=>write({...v,cap:cents(v.cap),threshold:cents(v.threshold),hotelCap:cents(v.hotelCap),
 active:v.active==='true',id:row?.id,rev:row?.rev,op:'policy'},key)))
 for(const x of data.policies){
   const a=x.data
   card(a.name,p(usd(a.cap)+' cap · '+usd(a.threshold)+' threshold · '+a.from+' — '+(a.until||'Open')),
    group(action('Edit policy',()=>{policy=x.id;draw()}),action(a.active?'Disable':'Enable',()=>write({
     ...a,op:'policy',id:x.id,rev:x.rev,active:!a.active}))))
 }
 const acl=card('Application access')
 for(const a of data.people)acl.append(group(p(a.login+' · '+a.role),action((a.enabled?'Revoke ':'Grant ')+a.login,()=>write({op:'access',id:a.id,enabled:!a.enabled}))))
}
refresh().catch(e=>{if(e.message!=='UNAUTHORIZED')msg(e.message,true)})
