import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const marker = Buffer.from('TDQA01')
export function protect(data, key) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm',key,nonce)
  cipher.setAAD(marker)
  const body = Buffer.concat([cipher.update(data),cipher.final()])
  return Buffer.concat([marker,nonce,cipher.getAuthTag(),body])
}
export function recover(data,key) {
  if (data.length < 34 || !data.subarray(0,6).equals(marker)) throw Error('Bad backup header')
  const cipher = createDecipheriv('aes-256-gcm',key,data.subarray(6,18))
  cipher.setAAD(marker)
  cipher.setAuthTag(data.subarray(18,34))
  return Buffer.concat([cipher.update(data.subarray(34)),cipher.final()])
}
const digest = b => createHash('sha256').update(b).digest('hex')
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [mode,src,hash,dst] = process.argv.slice(2)
  const key = Buffer.from(readFileSync(0,'utf8').trim(),'base64')
  try {
    if (key.length!==32 || !/^[a-f0-9]{64}$/.test(hash)) throw Error('Missing key or digest')
    const input = readFileSync(src)
    const plain = mode==='seal' ? input : recover(input,key)
    if (digest(plain)!==hash) throw Error('Untrusted source')
    if(mode==='seal') {
      writeFileSync(dst,protect(input,key),{flag:'wx',mode:0o600})
      const saved = readFileSync(dst)
      if(!recover(saved,key).equals(input)) throw Error('Readback failed')
      console.log('Encrypted SHA256',digest(saved))
    } else if(mode==='restore') writeFileSync(dst,plain,{flag:'wx',mode:0o600})
    else if(mode!=='verify') throw Error('Unknown operation')
    console.log('Verified plaintext SHA256',hash)
  } finally { key.fill(0) }
}
