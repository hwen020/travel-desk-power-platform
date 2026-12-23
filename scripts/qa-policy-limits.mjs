import { validatePolicyWrite } from './qa-access-contract.mjs'

// The host resolves the calling principal, environment and department inside
// one transaction. A refusal or thrown error must roll back both writes.
export async function editLimits(command, store) {
  const refuse = reason => ({saved:false,reason})
  if (typeof command !== 'string' || command.length > 140) return refuse('INVALID')
  const fields=command.split('|')
  const [op,id,stamp,cap,limit]=fields
  if (fields.length!==5 || op!=='policy-limits' ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(stamp) ||
      !Number.isFinite(Date.parse(stamp)) ||
      ![cap,limit].every(x=>/^(0|[1-9]\d{0,13})$/.test(x))) return refuse('INVALID')
  return store.transaction(async tx=>{
    const principal=await tx.principal()
    if (!principal?.active || principal.role!=='Administrator' ||
        !principal.approvedBusinessRole || !principal.objectId ||
        principal.objectId!==principal.id) return refuse('DENIED')
    const locked=await tx.lockPolicyAndDepartment(id,principal)
    if (!locked || locked.current?.id!==id) return refuse('DENIED')
    const {current,department,policies,observedVersion}=locked
    // The timestamp is a UI hint. Require the server's original read version too.
    if (Date.parse(current.modified)!==Date.parse(stamp) ||
        current.etag!==observedVersion || !observedVersion) return refuse('CONFLICT')
    const changes={cap:Number(cap),threshold:Number(limit)}
    const result=validatePolicyWrite(principal,department,current,observedVersion,
      {...current,...changes},policies)
    if (result!=='VALIDATED') return refuse(result)
    if (changes.cap===current.cap && changes.threshold===current.threshold)
      return {saved:true,policyId:id,unchanged:true}
    if (await tx.updateIfMatch(id,observedVersion,changes)!==true) return refuse('CONFLICT')
    const audit={action:'PolicyLimitsChanged',actor:principal.id,policyId:id,
      previous:{cap:current.cap,threshold:current.threshold},changes}
    if (await tx.audit(audit)!==true) throw new Error('Policy audit failed')
    return {saved:true,policyId:id}
  })
}
