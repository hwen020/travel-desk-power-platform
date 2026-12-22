import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluatePolicy } from '../scripts/qa-policy-contract.mjs'

const fixture = () => ({ request: { department: 'QA', amount: 100000, destination: 'Training', purpose: 'Synthetic', start: '2027-01-01', end: '2027-01-02' },
  employee: { department: 'QA' }, department: { budget: 150000 }, committed: 0, expenses: 0, budgetRevision: '1', currentBudgetRevision: '1',
  policies: [{ id: 'QA-policy', department: 'QA', active: true, from: '2027-01-01', until: '2027-01-02', cap: 500000, threshold: 100000 }] })

for (const [name, change, expected] of [
  ['inclusive effective dates and threshold', () => {}, { passed: true, financeRequired: false }],
  ['disabled policy', f => { f.policies[0].active = false }, { passed: false }],
  ['no policy', f => { f.policies = [] }, { passed: false }],
  ['future policy', f => { f.policies[0].from = '2027-01-02' }, { passed: false }],
  ['expired policy', f => { f.policies[0].until = '2027-01-01' }, { passed: false }],
  ['above cap', f => { f.request.amount = 500001 }, { passed: false }],
  ['above threshold', f => { f.request.amount = 100001 }, { passed: true, financeRequired: true }],
  ['over budget', f => { f.committed = 50001 }, { passed: true, overBudget: true, financeRequired: true }],
  ['missing employee', f => { f.employee = null }, { passed: false }],
  ['missing budget', f => { f.department.budget = null }, { passed: false }],
  ['concurrent budget revision', f => { f.currentBudgetRevision = '2' }, { passed: false }],
  ['invalid input', f => { f.request.destination = ' ' }, { passed: false }],
  ['ambiguous policy', f => { f.policies.push({ ...f.policies[0], id: 'duplicate' }) }, { passed: false }],
  ['invalid aggregate', f => { f.expenses = -1 }, { passed: false }]
]) test(name, () => {
  const input = fixture(); change(input)
  const result = evaluatePolicy(input)
  for (const [key, value] of Object.entries(expected)) assert.equal(result[key], value)
})
