import {readFileSync,writeFileSync} from 'node:fs'
import {scryptSync,randomBytes} from 'node:crypto'
import {protect,recover} from './protect-qa-backup.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

function derive(password,salt) {
  if(password.length<16)throw Error('Long independent passphrase required')
  return scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:256*1024*1024})
}
export function wrapKey(key,password){
  if(key.length!==32)throw Error('Invalid key')
  const salt=randomBytes(16)
  const wrapping=derive(password,salt)
  try{return Buffer.concat([salt,protect(key,wrapping)])}finally{wrapping.fill(0)}
}
export function unwrapKey(blob,password){
  if(blob.length!==82)throw Error('Invalid portable key file')
  const wrapping=derive(password,blob.subarray(0,16))
  try{return recover(blob.subarray(16),wrapping)}finally{wrapping.fill(0)}
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [mode,file]=process.argv.slice(2)
  const [pass,secret]=readFileSync(0,'utf8').trim().split(/\s+/).map(t=>Buffer.from(t,'base64'))
  try{
    if(mode==='export'){
      writeFileSync(file,wrapKey(secret,pass),{flag:'wx',mode:0o600})
      if(!unwrapKey(readFileSync(file),pass).equals(secret))throw Error('Key verification failed')
    }else if(mode==='import'){
      const key=unwrapKey(readFileSync(file),pass)
      // Parent process consumes the anonymous pipe and immediately wraps with Windows DPAPI.
      if(process.stdout.isTTY)throw Error('Pipe required')
      process.stdout.write(key.toString('base64'))
      key.fill(0)
    }else throw Error('Use the PowerShell wrapper')
  }finally{pass.fill(0);secret?.fill(0)}
}
