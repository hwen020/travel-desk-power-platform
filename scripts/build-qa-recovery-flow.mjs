import assert from 'node:assert/strict'
import fs from 'node:fs'
import { operationId } from './qa-operation-key.mjs'

// An isolated operator reconciliation entry generated from a Power Apps V2
// scaffold. It reads only an exact synthetic request and its deterministic
// durable records through the invoker connection. It does not send or replay.
const [, , input, output, requestId, versionArg, caller] = process.argv
const version = Number(versionArg)
assert.match(requestId, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i)
assert.ok(Number.isSafeInteger(version) && version > 0)
assert.match(caller, /^[^\s@'<>;,]+@[^\s@'<>;,]+$/)
assert.ok(input && output && input !== output)
const flow = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))
const definition = flow.properties.definition
assert.equal(definition.triggers.manual.kind, 'PowerAppV2')
const get = definition.actions.Get_a_row_by_ID
assert.equal(get.inputs.parameters.recordId, requestId)
flow.properties.connectionReferences[get.inputs.host.connectionName].runtimeSource = 'invoker'
const read = (entityName, select, filter) => ({ type: 'OpenApiConnection', inputs: {
  ...get.inputs, host: { ...get.inputs.host, operationId: 'ListRecords' },
  parameters: { entityName, '$select': select, '$filter': filter, '$top': 5 }
} })
const keys = ['approval-claim', 'notification'].map(stage => `td_auditlogid eq ${operationId(requestId, version, stage)}`)
const history = ['manager-history', 'finance-history'].map(stage => `td_approvalrecordid eq ${operationId(requestId, version, stage)}`)
definition.actions = {
  Authorize_recovery: { type: 'If', expression: `@and(equals(triggerBody()?['text'],'recover|${requestId}|${version}'),equals(toLower(coalesce(triggerOutputs()?['headers']?['x-ms-user-email'],'')),'${caller.toLowerCase()}'))`, actions: {
    Read_request: { ...get, inputs: { ...get.inputs, parameters: { ...get.inputs.parameters, '$select': 'td_status,td_submissionversion,td_lastflowrunid' } } },
    Read_operations: { ...read('td_auditlogs', 'td_auditlogid,td_action,td_newvalue,td_flowrunid', `(${keys.join(' or ')}) and _td_travelrequestid_value eq ${requestId}`), runAfter: { Read_request: ['Succeeded'] } },
    Read_history: { ...read('td_approvalrecords', 'td_approvalrecordid,td_stage,td_decision', `(${history.join(' or ')}) and _td_travelrequestid_value eq ${requestId}`), runAfter: { Read_operations: ['Succeeded'] } },
    Reconciliation_evidence: { type: 'Compose', runAfter: { Read_history: ['Succeeded'] }, inputs: {
      requestId, expectedVersion: version, actualVersion: "@body('Read_request')?['td_submissionversion']",
      status: "@body('Read_request')?['td_status']", operations: "@body('Read_operations')?['value']", history: "@body('Read_history')?['value']"
    } }
  }, else: { actions: {} } },
  Respond: { type: 'Response', kind: 'PowerApp', runAfter: { Authorize_recovery: ['Succeeded', 'Failed', 'TimedOut'] }, inputs: {
    statusCode: 200, body: { result: "@if(equals(actions('Reconciliation_evidence')?['status'],'Succeeded'),string(outputs('Reconciliation_evidence')),'Recovery evidence unavailable or unauthorized')" },
    schema: { type: 'object', properties: { result: { type: 'string', title: 'result', 'x-ms-content-hint': 'TEXT', 'x-ms-dynamically-added': true } } }
  } }
}
fs.writeFileSync(output, JSON.stringify(flow, null, 2) + '\n', { flag: 'wx' })
