import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "data", "migration-package");
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

const esc = value => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const entity = (name, display, primaryId, fields) => ({ name, display, primaryId, fields });
const entities = [
  entity("td_department", "Department", "td_departmentid", [
    ["td_departmentid", "Department", "guid", true], ["td_name", "Department Name", "string"],
    ["td_code", "Department Code", "string"], ["td_annualbudget", "Annual Travel Budget", "money"]
  ]),
  entity("td_employee", "Employee", "td_employeeid", [
    ["td_employeeid", "Employee", "guid", true], ["td_name", "Employee Name", "string"],
    ["td_email", "Work Email", "string"], ["td_entraidobjectid", "Entra Object ID", "string"],
    ["td_role", "Application Role", "string"], ["td_departmentid", "Department", "entityreference", false, "td_department"],
    ["td_managerid", "Manager", "entityreference", false, "td_employee"]
  ]),
  entity("td_travelpolicy", "Travel Policy", "td_travelpolicyid", [
    ["td_travelpolicyid", "Travel Policy", "guid", true], ["td_name", "Policy Name", "string"],
    ["td_singleapprovalthreshold", "Single Approval Threshold", "money"],
    ["td_requestcap", "Request Cap", "money"], ["td_dailyhotelcap", "Daily Hotel Cap", "money"],
    ["td_effectivefrom", "Effective From", "datetime"], ["td_effectiveuntil", "Effective Until", "datetime"],
    ["td_departmentid", "Department", "entityreference", false, "td_department"], ["td_active", "Active", "bool"]
  ]),
  entity("td_travelrequest", "Travel Request", "td_travelrequestid", [
    ["td_travelrequestid", "Travel Request", "guid", true], ["td_name", "Request Number", "string"],
    ["td_employeeid", "Employee", "entityreference", false, "td_employee"],
    ["td_departmentid", "Department", "entityreference", false, "td_department"],
    ["td_destination", "Destination", "string"], ["td_businesspurpose", "Business Purpose", "string"],
    ["td_startdate", "Start Date", "datetime"], ["td_enddate", "End Date", "datetime"],
    ["td_estimatedamount", "Estimated Amount", "money"], ["td_policyid", "Policy", "entityreference", false, "td_travelpolicy"],
    ["td_status", "Request Status", "optionsetvalue"], ["td_submissionversion", "Submission Version", "number"],
    ["td_idempotencykey", "Idempotency Key", "string"], ["td_overbudget", "Over Budget", "bool"],
    ["td_returnreason", "Return Reason", "string"], ["td_submittedon", "Submitted On", "datetime"]
  ]),
  entity("td_expenseitem", "Expense Item", "td_expenseitemid", [
    ["td_expenseitemid", "Expense Item", "guid", true], ["td_name", "Expense Description", "string"],
    ["td_travelrequestid", "Travel Request", "entityreference", false, "td_travelrequest"],
    ["td_category", "Expense Category", "optionsetvalue"], ["td_amount", "Amount", "money"],
    ["td_expensedate", "Expense Date", "datetime"], ["td_receiptreference", "Receipt Reference", "string"]
  ]),
  entity("td_approvalrecord", "Approval Record", "td_approvalrecordid", [
    ["td_approvalrecordid", "Approval Record", "guid", true], ["td_name", "Approval Number", "string"],
    ["td_travelrequestid", "Travel Request", "entityreference", false, "td_travelrequest"],
    ["td_stage", "Approval Stage", "optionsetvalue"], ["td_decision", "Decision", "optionsetvalue"],
    ["td_approverobjectid", "Approver Object ID", "string"], ["td_approvedat", "Approved At", "datetime"],
    ["td_comment", "Comment", "string"], ["td_durationminutes", "Duration Minutes", "number"]
  ]),
  entity("td_auditlog", "Audit Log", "td_auditlogid", [
    ["td_auditlogid", "Audit Log", "guid", true], ["td_name", "Event Name", "string"],
    ["td_travelrequestid", "Travel Request", "entityreference", false, "td_travelrequest"],
    ["td_actorobjectid", "Actor Object ID", "string"], ["td_action", "Action", "string"],
    ["td_oldvalue", "Old Value", "string"], ["td_newvalue", "New Value", "string"],
    ["td_correlationid", "Correlation ID", "string"], ["td_flowrunid", "Flow Run ID", "string"],
    ["td_occurredon", "Occurred On", "datetime"], ["td_severity", "Severity", "optionsetvalue"]
  ])
];

const schema = `<entities>\n${entities.map(e => `  <entity name="${e.name}" displayname="${e.display}" primaryidfield="${e.primaryId}" primarynamefield="td_name" disableplugins="false">
    <fields>\n${e.fields.map(([name, display, type, primary, lookup]) =>
  `      <field displayname="${display}" name="${name}" type="${type}"${primary ? ' primaryKey="true"' : ""}${lookup ? ` lookupType="${lookup}"` : ""}${name.startsWith("td_") ? ' customfield="true"' : ""} />`).join("\n")}
    </fields>
    <relationships />
  </entity>`).join("\n")}\n</entities>`;
fs.writeFileSync(path.join(output, "data_schema.xml"), schema);

const ids = {
  department1: "00000000-0000-0000-1000-000000000001",
  department2: "00000000-0000-0000-1000-000000000002",
  employee1: "00000000-0000-0000-2000-000000000001",
  manager: "00000000-0000-0000-2000-000000000002",
  finance: "00000000-0000-0000-2000-000000000003",
  policy: "00000000-0000-0000-3000-000000000001",
  request1: "00000000-0000-0000-4000-000000000001",
  request2: "00000000-0000-0000-4000-000000000002",
  request3: "00000000-0000-0000-4000-000000000003"
};
const records = new Map([
  ["td_department", [
    { td_departmentid: ids.department1, td_name: "Research Services", td_code: "RES", td_annualbudget: "120000.00" },
    { td_departmentid: ids.department2, td_name: "Public Programs", td_code: "PUB", td_annualbudget: "80000.00" }
  ]],
  ["td_employee", [
    { td_employeeid: ids.employee1, td_name: "Alex Example", td_email: "alex.example@example.invalid", td_entraidobjectid: "synthetic-employee-1", td_role: "Employee", td_departmentid: ids.department1, td_managerid: ids.manager },
    { td_employeeid: ids.manager, td_name: "Jordan Example", td_email: "jordan.example@example.invalid", td_entraidobjectid: "synthetic-manager-1", td_role: "Manager", td_departmentid: ids.department1 },
    { td_employeeid: ids.finance, td_name: "Sam Example", td_email: "sam.example@example.invalid", td_entraidobjectid: "synthetic-finance-1", td_role: "Finance", td_departmentid: ids.department2 }
  ]],
  ["td_travelpolicy", [
    { td_travelpolicyid: ids.policy, td_name: "Fictional Standard Policy", td_singleapprovalthreshold: "1000.00", td_requestcap: "5000.00", td_dailyhotelcap: "250.00", td_effectivefrom: "2026-01-01T00:00:00Z", td_departmentid: ids.department1, td_active: "True" }
  ]],
  ["td_travelrequest", [
    { td_travelrequestid: ids.request1, td_name: "TD-2027-0001", td_employeeid: ids.employee1, td_departmentid: ids.department1, td_destination: "Seattle", td_businesspurpose: "Fictional training workshop", td_startdate: "2027-01-12T09:00:00Z", td_enddate: "2027-01-14T17:00:00Z", td_estimatedamount: "750.00", td_policyid: ids.policy, td_status: "795710003", td_submissionversion: "1", td_idempotencykey: "SYN-REQ-0001-V1", td_overbudget: "False", td_submittedon: "2026-12-01T12:00:00Z" },
    { td_travelrequestid: ids.request2, td_name: "TD-2027-0002", td_employeeid: ids.employee1, td_departmentid: ids.department1, td_destination: "Denver", td_businesspurpose: "Fictional governance summit", td_startdate: "2027-02-10T09:00:00Z", td_enddate: "2027-02-12T17:00:00Z", td_estimatedamount: "2500.00", td_policyid: ids.policy, td_status: "795710002", td_submissionversion: "1", td_idempotencykey: "SYN-REQ-0002-V1", td_overbudget: "False", td_submittedon: "2026-12-02T12:00:00Z" },
    { td_travelrequestid: ids.request3, td_name: "TD-2027-0003", td_employeeid: ids.employee1, td_departmentid: ids.department1, td_destination: "Austin", td_businesspurpose: "Fictional audit workshop", td_startdate: "2027-03-08T09:00:00Z", td_enddate: "2027-03-09T17:00:00Z", td_estimatedamount: "900.00", td_policyid: ids.policy, td_status: "795710005", td_submissionversion: "1", td_idempotencykey: "SYN-REQ-0003-V1", td_overbudget: "False", td_submittedon: "2026-12-03T12:00:00Z" }
  ]],
  ["td_expenseitem", [
    { td_expenseitemid: "00000000-0000-0000-5000-000000000001", td_name: "Fictional rail ticket", td_travelrequestid: ids.request1, td_category: "795710101", td_amount: "68.00", td_expensedate: "2027-01-12T00:00:00Z", td_receiptreference: "SYN-RAIL-001" },
    { td_expenseitemid: "00000000-0000-0000-5000-000000000002", td_name: "Fictional hotel", td_travelrequestid: ids.request1, td_category: "795710102", td_amount: "245.00", td_expensedate: "2027-01-13T00:00:00Z", td_receiptreference: "SYN-HOTEL-001" }
  ]],
  ["td_approvalrecord", [
    { td_approvalrecordid: "00000000-0000-0000-6000-000000000001", td_name: "APR-2026-0001", td_travelrequestid: ids.request1, td_stage: "795710200", td_decision: "795710301", td_approverobjectid: "synthetic-manager-1", td_approvedat: "2026-12-01T14:00:00Z", td_comment: "Synthetic manager approval", td_durationminutes: "120" },
    { td_approvalrecordid: "00000000-0000-0000-6000-000000000002", td_name: "APR-2026-0002", td_travelrequestid: ids.request2, td_stage: "795710200", td_decision: "795710301", td_approverobjectid: "synthetic-manager-1", td_approvedat: "2026-12-02T14:00:00Z", td_comment: "Synthetic finance stage pending", td_durationminutes: "120" }
  ]],
  ["td_auditlog", [
    { td_auditlogid: "00000000-0000-0000-7000-000000000001", td_name: "Synthetic request submitted", td_travelrequestid: ids.request1, td_actorobjectid: "synthetic-employee-1", td_action: "SUBMITTED", td_correlationid: "SYN-REQ-0001-V1", td_occurredon: "2026-12-01T12:00:00Z", td_severity: "795710400" },
    { td_auditlogid: "00000000-0000-0000-7000-000000000002", td_name: "Synthetic manager approval", td_travelrequestid: ids.request1, td_actorobjectid: "synthetic-manager-1", td_action: "APPROVED", td_oldvalue: "Pending Manager", td_newvalue: "Approved", td_correlationid: "SYN-REQ-0001-V1", td_occurredon: "2026-12-01T14:00:00Z", td_severity: "795710400" },
    { td_auditlogid: "00000000-0000-0000-7000-000000000003", td_name: "Synthetic rejection", td_travelrequestid: ids.request3, td_actorobjectid: "synthetic-manager-1", td_action: "REJECTED", td_oldvalue: "Pending Manager", td_newvalue: "Rejected", td_correlationid: "SYN-REQ-0003-V1", td_occurredon: "2026-12-03T14:00:00Z", td_severity: "795710401" }
  ]]
]);

const lookupTargets = new Map(entities.flatMap(e => e.fields.filter(f => f[4]).map(f => [f[0], f[4]])));
const data = `<entities xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" timestamp="${new Date().toISOString()}">\n${entities.map(e => `  <entity name="${e.name}" displayname="${e.display}">
    <records>\n${(records.get(e.name) || []).map(record => `      <record id="${esc(record[e.primaryId])}">
${Object.entries(record).map(([name, value]) => {
  const lookup = lookupTargets.get(name);
  return `        <field name="${name}" value="${esc(value)}"${lookup ? ` lookupentity="${lookup}" lookupentityname="${esc(value)}"` : ""} />`;
}).join("\n")}
      </record>`).join("\n")}
    </records>
  </entity>`).join("\n")}\n</entities>`;
fs.writeFileSync(path.join(output, "data.xml"), data);
console.log(JSON.stringify({ output, entities: records.size, records: [...records.values()].reduce((sum, rows) => sum + rows.length, 0) }, null, 2));
