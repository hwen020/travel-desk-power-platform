import { createRemoteJWKSet, generateKeyPair, jwtVerify, SignJWT } from 'jose'
import { uuid, check } from '../scripts/qa-runtime.mjs'

// Only the in-process test harness receives the ephemeral signer.
export async function syntheticIssuer(cfg){
  const {privateKey,publicKey}=await generateKeyPair('RS256')
  const issuer='urn:travel-desk:synthetic',audience='local-api'
  return {
    verify:verifier(publicKey,{issuer,audience,tenant:cfg.org,client:cfg.environment}),
    issue:(oid,claims={})=>new SignJWT({oid,tid:cfg.org,azp:cfg.environment,scp:'execute',...claims})
      .setProtectedHeader({alg:'RS256'}).setAudience(audience).setIssuer(issuer)
      .setIssuedAt().setExpirationTime(claims.exp??'5m').sign(privateKey)
  }
}
export function verifier(keys,{issuer,audience,tenant,client}){
  return async token=>{
    try {
      const {payload:p}=await jwtVerify(token,keys,{issuer,audience,algorithms:['RS256'],
        requiredClaims:['iat','exp','oid','tid','azp'],maxTokenAge:'2h'})
      check(p.tid===tenant && p.azp===client && p.idtyp!=='app' &&
        typeof p.scp==='string' && p.scp.split(' ').includes('execute'))
      return uuid(p.oid)
    } catch {check(false,'UNAUTHORIZED')}
  }
}
export function entra(cfg,env,http=fetch){
  const tenant=uuid(env.TD_TENANT),audience=uuid(env.TD_API_ID),client=uuid(env.TD_CONNECTOR_ID)
  const authority='https://login.microsoftonline.com/'+tenant
  const issuer=authority+'/v2.0'
  const jwks=createRemoteJWKSet(new URL(authority+'/discovery/v2.0/keys'))
  check(env.TD_API_SECRET && env.TD_WORKER_SECRET && uuid(env.TD_WORKER_ID)!==audience)
  check(/^https:\/\/[a-z0-9-]+\.azure-api\.net\/travel-qa$/.test(cfg.gateway))
  async function acquire(scope,assertion){
    const body=new URLSearchParams(assertion?{
      grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',requested_token_use:'on_behalf_of',
      assertion,client_id:audience,client_secret:env.TD_API_SECRET,scope
    }:{grant_type:'client_credentials',client_id:env.TD_WORKER_ID,client_secret:env.TD_WORKER_SECRET,scope})
    const res=await http(authority+'/oauth2/v2.0/token',{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(10000)})
    check(res.ok,'UPSTREAM')
    const {access_token,token_type}=await res.json()
    check(token_type==='Bearer' && typeof access_token==='string' && access_token.length>0,'UPSTREAM')
    return access_token
  }
  return {verify:verifier(jwks,{issuer,audience,tenant,client}),
    delegated:assertion=>{check(assertion);return acquire(cfg.origin+'/.default',assertion)},
    service:()=>acquire(cfg.origin+'/.default'),
    gateway:()=>acquire('api://'+uuid(env.TD_GATEWAY_ID)+'/.default')}
}
