// Local policy for a future authenticated service. Resolve all subjects, rows,
// grants and assignment expiry server-side. Never accept them from Canvas.
const id = value => typeof value === 'string' && value.trim().length > 0
const stages = { Manager: 'Pending Manager', Finance: 'Pending Finance' }

export function authorizeCase(subject, row, assignment, action, now) {
  if (subject?.active !== true || !id(subject.id) ||
      !id(subject.environment) || subject.environment !== row?.environment ||
      !id(row.id) || !id(row.employee) || !id(row.department) ||
      !Number.isSafeInteger(row.version) || row.version < 0) return false
  if (subject.role === 'Employee') {
    if (subject.id !== row.employee || subject.department !== row.department) return false
    return action === 'read' || (action === 'editDraft' && row.status === 'Draft' && row.version === 0)
  }
  if (!Object.hasOwn(stages, subject.role) || row.status !== stages[subject.role] ||
      row.employee === subject.id || row.version === 0 || !Number.isFinite(now)) return false
  return ['read', 'openNativeApproval'].includes(action) && assignment?.active === true &&
    id(assignment.approval) && assignment.principal === subject.id &&
    assignment.request === row.id && assignment.version === row.version &&
    assignment.environment === subject.environment && assignment.stage === subject.role &&
    Number.isFinite(assignment.expires) && assignment.expires > now
}

export function authorizeReceipt(subject, row, assignment, receipt, now) {
  return authorizeCase(subject, row, assignment, 'read', now) &&
    Number.isSafeInteger(receipt?.itemId) && receipt.itemId > 0 &&
    id(subject.allowedLibrary) && receipt.library === subject.allowedLibrary &&
    receipt.environment === row.environment && receipt.request === row.id &&
    receipt.itemGrantFor === subject.id && receipt.anonymous === false
}

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}
const validWindow = p => date(p.from) && (p.until === null || (date(p.until) && p.until >= p.from))
const money = n => Number.isSafeInteger(n) && n >= 0

// Called inside a transaction with the department locked. current is the
// server row (null for create), list is an exhaustive server-side projection.
export function validatePolicyWrite(subject, department, current, ifMatch, candidate, list) {
  if (subject?.active !== true || subject.role !== 'Administrator' || !id(subject.id) ||
      !id(subject.environment) || subject.environment !== department?.environment ||
      !id(department.id) || !Array.isArray(subject.policyDepartments) ||
      !subject.policyDepartments.includes(department.id)) return 'DENIED'
  if (!candidate || candidate.department !== department.id || !id(department.currency) ||
      candidate.currency !== department.currency) return 'SCOPE'
  if (current === null) {
    if (ifMatch !== null || candidate.id !== null) return 'CONFLICT'
  } else if (!current || !id(current.id) || !id(current.etag) ||
             current.etag !== ifMatch || current.id !== candidate.id ||
             current.department !== department.id || current.currency !== department.currency) return 'CONFLICT'
  if (!id(candidate.name) || candidate.name.length > 120 || typeof candidate.active !== 'boolean' ||
      !validWindow(candidate) || ![candidate.threshold,candidate.cap,candidate.hotelCap].every(money) ||
      candidate.threshold > candidate.cap || candidate.cap === 0) return 'INVALID'
  if (list?.complete !== true || !Array.isArray(list.rows)) return 'INCOMPLETE'
  for (const other of list.rows) {
    if (!id(other?.id) || other.department !== department.id || typeof other.active !== 'boolean') return 'INCOMPLETE'
    if (!candidate.active || !other.active || other.id === candidate.id) continue
    if (!validWindow(other)) return 'INCOMPLETE'
    if ((candidate.until === null || other.from <= candidate.until) &&
        (other.until === null || candidate.from <= other.until)) return 'OVERLAP'
  }
  return 'VALIDATED'
}
