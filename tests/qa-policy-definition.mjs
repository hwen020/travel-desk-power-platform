import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const request = '00000000-0000-0000-0000-000000000001'
const parent = '00000000-0000-0000-0000-000000000002'
const script = name => fileURLToPath(new URL(`../scripts/${name}`, import.meta.url))
test('submission and expense-total definitions fail closed on invalid input and incomplete pages', () => {
  const directory = mkdtempSync(join(tmpdir(), 'travel-policy-test-'))
  const files = ['scaffold.json', 'policy.json', 'total.json', 'recovery.json'].map(name => join(directory, name))
  try {
    writeFileSync(files[0], JSON.stringify({ properties: {
      connectionReferences: { shared: { runtimeSource: 'embedded' } },
      definition: { parameters: { $authentication: { type: 'SecureObject' } }, triggers: { manual: { kind: 'PowerAppV2' } }, actions: {
        Get_a_row_by_ID: { inputs: { authentication: "@parameters('$authentication')", host: { connectionName: 'shared' }, parameters: { recordId: request, entityName: 'td_travelrequests' } } }
      } }
    } }))
    execFileSync(process.execPath, [script('complete-policy-qa.mjs'), files[0], files[1], request, 'submit'])
    const policy = JSON.parse(readFileSync(files[1], 'utf8')).properties.definition
    const gate = policy.actions.Validate.actions.Exact_request.actions.Request_valid.expression
    assert.match(gate, /trim\(coalesce/)
    assert.match(gate, /lessOrEquals\(length.*150/)
    assert.match(gate, /lessOrEquals\(length.*500/)
    assert.ok(JSON.stringify(policy).includes('greaterOrEquals(coalesce(item()'))
    const response = policy.actions.Respond.inputs.body.result
    assert.ok(response.includes("equals(variables('decision')?['passed'],false)),variables('decision'),json("))
    assert.ok(response.includes("equals(actions('Mark_submitted')?['status'],'Succeeded'),setProperty("))
    const submission = policy.actions.Submit_if_requested.actions.Still_current.actions
    assert.deepEqual(submission.Submit_request.runAfter, { Save_policy_snapshot: ['Succeeded'] })
    execFileSync(process.execPath, [script('add-qa-expense-total.mjs'), files[1], files[2], 'qa@example.invalid', parent])
    const flow = JSON.parse(readFileSync(files[2], 'utf8')).properties
    assert.equal(flow.connectionReferences.shared.runtimeSource, 'invoker')
    const auth = flow.definition.actions.Validate.actions.Expense_total_authorized
    assert.match(auth.expression, new RegExp(parent))
    assert.deepEqual(auth.runAfter, { Exact_request: ['Succeeded'] })
    assert.deepEqual(flow.definition.actions.Validate.actions.Exact_request, policy.actions.Validate.actions.Exact_request)
    const total = auth.actions.Expense_total_parent_valid.actions
    const parentRead = auth.actions.Read_expense_total_parent.inputs
    assert.match(parentRead.parameters.$select, /_transactioncurrencyid_value/)
    assert.equal(parentRead.authentication, "@parameters('$authentication')")
    assert.equal(total.Read_expense_total_rows.inputs.authentication, parentRead.authentication)
    const rowGuard = total.Expense_total_complete.actions.Sum_expense_total_rows.actions.Expense_total_currency_valid.expression
    assert.ok(rowGuard.includes("body('Read_expense_total_parent')?['_transactioncurrencyid_value']"))
    assert.ok(rowGuard.includes("greater(coalesce(item()?['td_amount'],0),0)"))
    assert.equal(total.Read_expense_total_rows.inputs.parameters.$top, 5000)
    assert.match(total.Expense_total_complete.expression, /@odata.nextLink/)
    assert.match(total.Expense_total_complete.expression, /5000/)
    assert.equal(total.Expense_total_complete.else.actions.Deny_expense_total_page.inputs.value.passed, false)
    execFileSync(process.execPath, [script('build-qa-recovery-flow.mjs'), files[0], files[3], request, '1', 'qa@example.invalid'])
    // A scaffold must never silently drop authentication or use a fixed credential.
    const candidate = JSON.parse(readFileSync(files[1], 'utf8'))
    for (const invalid of [undefined, 'literal']) {
      candidate.properties.definition.actions.Validate.actions.Exact_request.actions.Read_request.inputs.authentication = invalid
      writeFileSync(files[1], JSON.stringify(candidate))
      assert.throws(() => execFileSync(process.execPath, [
        script('add-qa-expense-total.mjs'), files[1], join(directory, 'invalid.json'), 'qa@example.invalid', parent
      ], { stdio: 'pipe' }), /Unexpected Dataverse authentication expression/)
    }
    const recovery = JSON.parse(readFileSync(files[3], 'utf8')).properties.definition
    assert.match(recovery.actions.Authorize_recovery.expression, /recover\|00000000-0000-0000-0000-000000000001\|1/)
    assert.ok(!JSON.stringify(recovery).includes('CreateRecord'))
    assert.ok(!JSON.stringify(recovery).includes('SendEmailV2'))
  } finally {
    for (const file of files) {
      try { unlinkSync(file) } catch (error) { if (error.code !== 'ENOENT') throw error }
    }
    rmdirSync(directory)
  }
})
