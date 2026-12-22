"""Assemble the browser rehearsal in a new private directory. Never publish the result."""
from pathlib import Path
import json
import re
import subprocess
import sys
from uuid import UUID

cfg, dest = map(Path, sys.argv[1:])
config = json.loads(cfg.read_text(encoding='utf-8-sig'))
if set(config) != {'user','organization','request','number','intent','test','events'}:
    raise ValueError('Unexpected configuration')
if not re.fullmatch('TD-QA-EMP-[a-f0-9]+-CLAIM', config['number']):
    raise ValueError('Only isolated CLAIM requests')
ids = [config[k] for k in ('user','organization','request','intent','test')] + config['events']
if len(ids) != 11 or len(set(ids)) != 11 or any(str(UUID(v)) != v for v in ids):
    raise ValueError('Expected distinct identities and six new event identifiers')
d = dest.resolve()
if Path(__file__).resolve().parents[1] in [d, *d.parents]:
    raise ValueError('Generated files must stay outside the repository')
d.mkdir()
html="""<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"><title>Travel Desk QA Recovery</title><style>body{font:18px Segoe UI;margin:5%;color:#14324a}button{padding:12px;margin:6px;font-size:16px}pre{line-height:1.6;background:#edf5fc;padding:15px;white-space:pre-wrap}</style><h1>Travel Desk QA Recovery</h1><p>Dataverse conditional writes and retry rehearsal. External delivery disabled.</p><main></main><pre></pre><script type="module">
const output=(...words)=>document.querySelector('pre').textContent+=words.join(' ')+'\\n'
const assert={ok(x){if(!x)throw Error('Validation failed')},match(s,r){this.ok(r.test(s))}}
"""
for file in ['dataverse-conditional','qa-operation-key','qa-notification-worker','qa-fault-rehearsal']:
 s=Path(__file__).with_name(file+'.mjs').read_text(encoding='utf-8-sig')
 if file=='qa-operation-key':s=s[s.index('export function queueFailure'):]
 html+='\n'+'\n'.join(l for l in s.splitlines() if not l.startswith('import '))+'\n'
html+="const config="+json.dumps(config)+' '+"""
try{
 const api=await connectRehearsal(config,output)
 output('Ready. Isolated QA operator and source verified.')
 for (const op of Object.keys(api)){
  const btn=document.createElement('button')
  btn.textContent=op
  btn.onclick=async()=>{
   const buttons=[...document.querySelectorAll('button')]
   buttons.forEach(x=>x.disabled=true)
   try{await api[op]()}catch(e){output('Stopped',e.message)}
   finally{buttons.forEach(x=>x.disabled=false)}
  }
  document.querySelector('main').append(btn)
 }
}catch(e){output('Unavailable',e.message)}
</script></html>"""
(d/'bundle.mjs').write_text(html.split('<script type="module">')[1].split('</script>')[0],encoding='utf8')
subprocess.run(['node','--check',d/'bundle.mjs'],check=True)

if re.search(r'https?://|access_token|</script>.*</script>', html, re.S):
    raise ValueError('Unexpected resource in bundle')
(d/'recovery.html').write_text(html, encoding='utf8')
