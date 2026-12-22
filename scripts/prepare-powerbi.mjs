import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = fileURLToPath(new URL('../', import.meta.url))
const local = join(base, '.local')
mkdirSync(local, { recursive: true })
const output = mkdtempSync(join(local, 'powerbi-'))
const source = join(base, 'src', 'power-bi')
for (const name of ['TravelDesk.pbip', 'TravelDesk.Report', 'TravelDesk.SemanticModel', 'data']) {
  cpSync(join(source, name), join(output, name), {
    recursive: true, filter: path => !/[\\/]\.pbi$/.test(path)
  })
}
const root = join(output, 'data').replaceAll('\\', '/') + '/'
for (const table of ['ApprovalRecord', 'Date', 'Department', 'ExpenseItem', 'TravelRequest']) {
  if (!existsSync(root + table + '.csv')) throw new Error('Missing CSV for ' + table)
}
const file = join(output, 'TravelDesk.SemanticModel', 'definition', 'expressions.tmdl')
const model = readFileSync(file, 'utf8')
if (!model.includes('DataRoot = "C:/TravelDesk/data/"')) throw new Error('Unexpected parameter source')
writeFileSync(file, model.replace('C:/TravelDesk/data/', () => root.replaceAll('"', '""')))
console.log(join(output, 'TravelDesk.pbip'))
