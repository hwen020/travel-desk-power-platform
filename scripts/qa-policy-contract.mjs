// Local acceptance oracle. Amounts are integer minor units; a deployed flow
// must evaluate the same conditions using actual Dataverse rows and currency.
export function evaluatePolicy({ request, employee, department, policies, committed, expenses, budgetRevision, currentBudgetRevision }) {
  const fail = reason => ({ passed: false, reason })
  if (!employee || employee.department !== request.department) return fail('Employee mapping')
  if (!department || !Number.isSafeInteger(department.budget) || department.budget < 0) return fail('Missing budget')
  if (budgetRevision !== currentBudgetRevision) return fail('Budget changed')
  if (!Number.isSafeInteger(request.amount) || request.amount <= 0 || !request.destination?.trim() || !request.purpose?.trim() || !request.start || !request.end || request.start > request.end) return fail('Invalid request')
  if (!Number.isSafeInteger(committed) || committed < 0 || !Number.isSafeInteger(expenses) || expenses < 0 || expenses > request.amount) return fail('Invalid aggregate')
  const applicable = policies.filter(p => p.active === true && p.department === request.department && p.from <= request.start && (!p.until || p.until >= request.end))
  if (applicable.length !== 1) return fail('No unique applicable policy')
  const policy = applicable[0]
  if (![policy.cap, policy.threshold].every(n => Number.isSafeInteger(n) && n >= 0) || request.amount > policy.cap) return fail('Policy cap')
  const overBudget = committed + request.amount > department.budget
  return { passed: true, overBudget, financeRequired: overBudget || request.amount > policy.threshold, policyId: policy.id }
}
