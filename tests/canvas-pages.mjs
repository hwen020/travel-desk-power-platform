import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL('../src/canvas-app/TravelDesk/' + name, import.meta.url), 'utf8')
const manifest = JSON.parse(read('CanvasManifest.json'))
const screens = Object.fromEntries(manifest.ScreenOrder.map(name => [name, read('Src/' + name + '.fx.yaml')]))

test('all eight pages are reachable and all navigation targets exist', () => {
  const seen = new Set(['EmployeeDashboard'])
  for (const name of seen) {
    assert.ok(screens[name]?.startsWith(name + ' As screen:'))
    for (const [, target] of screens[name].matchAll(/Navigate\((\w+)/g)) seen.add(target)
  }
  assert.equal(seen.size, 8)
  assert.deepEqual(seen, new Set(manifest.ScreenOrder))
  assert.equal(manifest.Properties.DocumentLayoutScaleToFit, false)
})

test('manager and finance workbenches never write decisions', () => {
  for (const role of ['Manager', 'Finance']) {
    const page = screens[role + 'Approval']
    assert.match(page, new RegExp('Pending ' + role))
    assert.match(page, new RegExp('varCurrentRole="' + role + '"'))
    assert.doesNotMatch(page, /Patch\(|UpdateIf\(|SubmitForm\(/)
    assert.equal(page.match(/Launch\(/g)?.length, 1)
  }
  for (const name of ['AuditHistory', 'PolicyAdministration']) {
    assert.match(screens[name], /Items: =If\(varCurrentRole="Administrator",.*Blank\(\)\)/)
  }
})

test('expense save refreshes the editable parent and cannot display a delegated subtotal', () => {
  assert.match(screens.RequestHistory, /Employee.Employee=varCurrentEmployee.Employee/)
  assert.match(screens.ExpenseItems, /Refresh\('Travel Requests'\).*LookUp\('Travel Requests'.*Employee.Employee=varCurrentEmployee.Employee.*\.Draft.*'Submission Version'=0.*Patch\('Expense Items'/)
  assert.doesNotMatch(screens.ExpenseItems, /Sum\(/)
  assert.match(screens.ExpenseItems, /varEditingExpense\.'Travel Request'\.'Travel Request'<>varExpenseRequest/)
})

test('request and policy lookup bindings agree with the Dataverse model', () => {
  for (const name of ['Employees', 'Departments', 'Travel Requests', 'Travel Policies', 'Expense Items', 'Approval Records', 'Audit Logs']) {
    const [binding] = JSON.parse(read('DataSources/' + name + '.json'))
    assert.equal(binding.Name, name)
    const columns = binding.NativeCDSDataSourceInfoNameMapping
    if (name === 'Travel Requests') assert.equal(columns.td_employeeid, 'Employee')
    if (name === 'Travel Policies') assert.equal(columns.td_effectiveuntil, 'Effective Until')
    if (['Employees', 'Travel Requests', 'Travel Policies'].includes(name)) assert.equal(columns.td_departmentid, 'Department')
  }
  assert.match(screens.NewTravelRequest, /IsBlank\('Effective Until'\).*'Effective Until'>=dtEnd.SelectedDate/)
  assert.match(screens.NewTravelRequest, /\.Draft,'Submission Version':0/)
})

test('policy binding uses the Dataverse entity set observed in the native QA app', () => {
  const source = JSON.parse(read('DataSources/Travel Policies.json'))[0]
  const table = JSON.parse(read('pkgs/TableDefinitions/Travel Policies.json'))
  assert.equal(source.EntitySetName, 'td_travelpolicys')
  assert.equal(table.LocalReferenceDSJson.entitySetName, source.EntitySetName)
})

test('the expense gallery reads the current row inside its OnSelect scope', () => {
  assert.match(screens.ExpenseItems, /Set\(varEditingExpense,ThisItem\)/)
  assert.doesNotMatch(screens.ExpenseItems, /Self\.Selected/)
})
