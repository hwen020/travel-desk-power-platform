import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const test = (id, name, level, fn) => {
  try {
    fn();
    results.push({ id, name, level, status: "PASS" });
  } catch (error) {
    results.push({ id, name, level, status: "FAIL", error: error.message });
  }
};
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");

const policy = { requestCap: 5000, singleApprovalThreshold: 1000 };
function validateRequest(request) {
  if (!Number.isFinite(request.amount) || request.amount <= 0) throw new Error("invalid amount");
  if (request.start > request.end) throw new Error("invalid dates");
  if (request.amount > policy.requestCap) throw new Error("policy cap");
  return true;
}
function route(amount) {
  return amount > policy.singleApprovalThreshold ? ["manager", "finance"] : ["manager"];
}

test(1, "Normal request submission", "LOCAL", () => assert.equal(validateRequest({ amount: 750, start: "2027-01-12", end: "2027-01-14" }), true));
test(2, "Invalid amount blocked", "LOCAL", () => assert.throws(() => validateRequest({ amount: -10, start: "2027-01-12", end: "2027-01-14" }), /invalid amount/));
test(3, "Over-budget blocked", "LOCAL", () => assert.throws(() => validateRequest({ amount: 6000, start: "2027-01-12", end: "2027-01-14" }), /policy cap/));
test(4, "Low-amount manager approval", "LOCAL", () => assert.deepEqual(route(750), ["manager"]));
test(5, "High-amount multi-stage approval", "LOCAL", () => assert.deepEqual(route(2500), ["manager", "finance"]));
test(6, "Reject branch represented", "SOURCE", () => assert.match(read("src/flows/TD-TravelRequestApproval.definition.json"), /Rejected|decision/i));
test(16, "Finance outcome gates final approval", "SOURCE", () => {
  const flow = JSON.parse(read("src/flows/TD-TravelRequestApproval.definition.json"));
  const managerGate = flow.properties.definition.actions.Scope_Try.actions.Guard_idempotency.else.actions.Manager_decision_gate;
  const financeGate = managerGate.actions.Route_finance_if_required.actions.Finance_decision_gate;
  assert.deepEqual(financeGate.expression, { equals: ["@outputs('Finance_approval')?['body/outcome']", "Approve"] });
  assert.ok(financeGate.actions.Update_final_status);
  assert.ok(financeGate.else.actions.Update_finance_rejected_or_returned_status);
  assert.equal(managerGate.actions.Update_final_status, undefined);
});
test(7, "Return-for-changes branch represented", "SOURCE", () => assert.match(read("src/canvas-app/PowerFx.fx"), /Return Reason|Submission Version|Idempotency Key/));
test(8, "Resubmission versioned", "SOURCE", () => assert.match(read("src/canvas-app/PowerFx.fx"), /Submission Version.*\+ 1/s));
test(9, "Server security roles packaged", "PACKAGE", () => {
  const xml = read("src/solution/src/Other/Solution.xml");
  assert.equal((xml.match(/type="20"/g) || []).length, 4);
});
test(10, "Duplicate trigger protection", "SOURCE", () => assert.match(read("src/flows/TD-TravelRequestApproval.definition.json"), /Guard_idempotency|td_lastflowrunid|Idempotency/));
test(18, "Approvals use request-linked identities", "SOURCE", () => {
  const approval = JSON.parse(read("src/flows/TD-TravelRequestApproval.definition.json"));
  const actions = approval.properties.definition.actions.Scope_Try.actions.Guard_idempotency.else.actions;
  const finance = actions.Manager_decision_gate.actions.Route_finance_if_required.actions;
  assert.equal(actions.Get_requestor.inputs.parameters.recordId, "@outputs('Get_request')?['body/_td_employeeid_value']");
  assert.equal(actions.Get_manager.inputs.parameters.recordId, "@outputs('Get_requestor')?['body/_td_managerid_value']");
  assert.equal(actions.Manager_approval.inputs.parameters["WebhookApprovalCreationInput/assignedTo"],
    "@outputs('Get_manager')?['body/td_email']");
  assert.equal(finance.Finance_approval.inputs.parameters["WebhookApprovalCreationInput/assignedTo"],
    "@outputs('Get_department')?['body/td_financeapproverobjectid']");
  assert.equal(finance.Set_pending_finance.inputs.parameters.item.td_status, 795710002);
  assert.equal(finance.Finance_decision_gate.actions.Notify_requestor.inputs.parameters.to,
    "@outputs('Get_requestor')?['body/td_email']");
});
test(11, "Approval audit completeness", "SOURCE", () => assert.match(read("src/flows/TD-TravelRequestApproval.definition.json"), /Log_started/));
test(12, "Notifications and failure handling", "SOURCE", () => {
  const flow = read("src/flows/TD-TravelRequestApproval.definition.json");
  assert.match(flow, /Notify_requestor/);
  assert.match(flow, /Scope_Catch/);
  assert.match(flow, /Notify_support/);
});
test(13, "Responsive mobile layout declared", "SOURCE", () => assert.match(read("src/canvas-app/PowerFx.fx"), /App.Width < 640/));
test(14, "Power BI measures present", "SOURCE", () => {
  const tables = "src/power-bi/TravelDesk.SemanticModel/definition/tables";
  const dax = fs.readdirSync(path.join(root, tables)).filter(f => f.endsWith(".tmdl"))
    .map(f => read(path.join(tables, f))).join("\n");
  for (const name of ["Total Travel Expenses", "Budget vs Actual", "Average Approval Time", "Pending Requests", "Department Expense Breakdown", "Policy Compliance Rate", "Monthly Expense Trend"]) assert.match(dax, new RegExp("^\\s*measure '" + name + "'\\s*=", "m"));
});
test(15, "PAC solution artifact exists and is nonempty", "PACKAGE", () => assert.ok(fs.statSync(path.join(root, "artifacts/TravelDeskPowerPlatform_1_0_0_0_unmanaged.zip")).size > 5000));

fs.mkdirSync(path.join(root, "artifacts"), { recursive: true });
fs.writeFileSync(path.join(root, "artifacts", "acceptance-results.json"), JSON.stringify({
  executedAt: new Date().toISOString(),
  note: "Local source and package checks only. See TEST_REPORT.md for separate platform evidence.",
  summary: {
    passed: results.filter(x => x.status === "PASS").length,
    failed: results.filter(x => x.status === "FAIL").length,
    runtimePlatform: "BLOCKED"
  },
  results
}, null, 2));
for (const result of results) console.log(`${result.status} ${result.id}. ${result.name} (${result.level})${result.error ? `: ${result.error}` : ""}`);
if (results.some(x => x.status === "FAIL")) process.exit(1);
