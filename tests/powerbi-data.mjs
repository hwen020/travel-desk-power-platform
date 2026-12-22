import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const read = file => readFileSync(new URL('../src/power-bi/' + file, import.meta.url), 'utf8')
const definition = 'TravelDesk.SemanticModel/definition/'
function rows(table, id) {
  const csv = read('data/' + table + '.csv')
  // These generated fixtures are deliberately simple. Fail on quoted CSV.
  assert.doesNotMatch(csv, /"/)
  const [header, ...lines] = csv.trimEnd().split(/\r?\n/)
  const columns = header.split(',')
  const model = read(definition + 'tables/' + table + '.tmdl')
  assert.ok(model.includes('DataRoot & "' + table + '.csv"'))
  const result = new Map()
  for (const line of lines) {
    const fields = line.split(',')
    assert.equal(fields.length, columns.length)
    const row = Object.fromEntries(columns.map((key, i) => [key, fields[i]]))
    assert.ok(row[id] && !result.has(row[id]), table + ' key')
    result.set(row[id], row)
  }
  return result
}

test('Power BI CSV keys, scopes and relationships agree across all five tables', () => {
  assert.match(read(definition + 'expressions.tmdl'), /DataRoot = "C:\/TravelDesk\/data\/"/)
  const dates = rows('Date', 'Date')
  const departments = rows('Department', 'DepartmentId')
  const requests = rows('TravelRequest', 'RequestId')
  assert.equal(requests.size, 2403)
  assert.equal([...requests.values()].filter(r => r.DataScope === 'Scaled Synthetic').length, 2400)
  for (const r of requests.values()) {
    assert.ok(departments.has(r.DepartmentId))
    assert.ok(dates.has(r.StartDate))
    assert.ok(r.EndDate >= r.StartDate)
  }
  for (const table of ['ExpenseItem', 'ApprovalRecord']) {
    const records = rows(table, table + 'Id')
    for (const row of records.values()) {
      assert.equal(requests.get(row.RequestId)?.DataScope, row.DataScope)
      if (table === 'ExpenseItem') assert.ok(Number(row.Amount) > 0)
    }
  }
})

test('Desktop definition keeps the date filter and CSV column names', () => {
  const report = JSON.parse(read('TravelDesk.Report/definition/report.json'))
  assert.ok(report.themeCollection && typeof report.themeCollection === 'object')
  const relationships = read(definition + 'relationships.tmdl')
  assert.match(relationships, /fromColumn: TravelRequest\.StartDate\s+toColumn: Date\.Date/)
  const requests = read(definition + 'tables/TravelRequest.tmdl')
  assert.ok(requests.includes("KEEPFILTERS(TREATAS(VALUES('Date'[Date]), 'TravelRequest'[StartDate]))"))
  for (const table of ['Date','Department','TravelRequest','ExpenseItem','ApprovalRecord']) {
    assert.doesNotMatch(read(definition + 'tables/' + table + '.tmdl'), /sourceColumn:\s*'/)
  }
})
