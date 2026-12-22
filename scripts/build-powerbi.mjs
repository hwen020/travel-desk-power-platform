import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "src", "power-bi", "data");
const pbiDir = path.join(root, "src", "power-bi");
const modelDir = path.join(pbiDir, "TravelDesk.SemanticModel");
const reportDir = path.join(pbiDir, "TravelDesk.Report");
fs.mkdirSync(dataDir, { recursive: true });
fs.rmSync(path.join(modelDir, "definition"), { recursive: true, force: true });
fs.mkdirSync(path.join(modelDir, "definition", "tables"), { recursive: true });
fs.mkdirSync(path.join(reportDir, "definition"), { recursive: true });

const csv = rows => {
  const headers = Object.keys(rows[0]);
  return [headers.join(",")]
    .concat(rows.map(row => headers.map(key => {
      const text = String(row[key] ?? "");
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    }).join(",")))
    .join("\n") + "\n";
};

const departments = [
  ["DEP-001", "Research Services", 120000],
  ["DEP-002", "Public Programs", 80000],
  ["DEP-003", "Digital Services", 96000],
  ["DEP-004", "Policy Research", 110000],
  ["DEP-005", "Student Programs", 72000],
  ["DEP-006", "Operations", 150000],
  ["DEP-007", "Data Governance", 88000],
  ["DEP-008", "Executive Support", 68000]
].map(([DepartmentId, Department, AnnualBudget]) => ({ DepartmentId, Department, AnnualBudget }));

const statusValues = [
  ["Draft", 795710000], ["Pending Manager", 795710001], ["Pending Finance", 795710002],
  ["Approved", 795710003], ["Returned", 795710004], ["Rejected", 795710005], ["Cancelled", 795710006]
];
const requestCloud = [
  { RequestId: "00000000-0000-0000-4000-000000000001", RequestNumber: "TD-2027-0001", EmployeeKey: "EMP-001", DepartmentId: "DEP-001", StartDate: "2027-01-12", EndDate: "2027-01-14", EstimatedAmount: 750, Status: "Approved", StatusCode: 795710003, OverBudget: false, SubmittedOn: "2026-12-01", DataScope: "Cloud Export (16 rows)" },
  { RequestId: "00000000-0000-0000-4000-000000000002", RequestNumber: "TD-2027-0002", EmployeeKey: "EMP-001", DepartmentId: "DEP-001", StartDate: "2027-02-10", EndDate: "2027-02-12", EstimatedAmount: 2500, Status: "Pending Finance", StatusCode: 795710002, OverBudget: false, SubmittedOn: "2026-12-02", DataScope: "Cloud Export (16 rows)" },
  { RequestId: "00000000-0000-0000-4000-000000000003", RequestNumber: "TD-2027-0003", EmployeeKey: "EMP-001", DepartmentId: "DEP-001", StartDate: "2027-03-08", EndDate: "2027-03-09", EstimatedAmount: 900, Status: "Rejected", StatusCode: 795710005, OverBudget: false, SubmittedOn: "2026-12-03", DataScope: "Cloud Export (16 rows)" }
];
const scaledRequests = [];
let seed = 0x51f15e;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const start = new Date("2024-01-01T00:00:00Z");
for (let i = 1; i <= 2400; i++) {
  const date = new Date(start);
  date.setUTCDate(date.getUTCDate() + Math.floor(random() * 1450));
  const end = new Date(date);
  end.setUTCDate(end.getUTCDate() + 1 + Math.floor(random() * 5));
  const department = departments[i % departments.length];
  const amount = Math.round((180 + random() * 4700) * 100) / 100;
  const status = statusValues[Math.floor(random() * statusValues.length)];
  const submitted = new Date(date);
  submitted.setUTCDate(submitted.getUTCDate() - (7 + Math.floor(random() * 45)));
  scaledRequests.push({
    RequestId: `SCALE-${String(i).padStart(6, "0")}`,
    RequestNumber: `TD-SCALE-${String(i).padStart(5, "0")}`,
    EmployeeKey: `EMP-${String((i % 120) + 1).padStart(3, "0")}`,
    DepartmentId: department.DepartmentId,
    StartDate: date.toISOString().slice(0, 10),
    EndDate: end.toISOString().slice(0, 10),
    EstimatedAmount: amount,
    Status: status[0],
    StatusCode: status[1],
    OverBudget: amount > 5000,
    SubmittedOn: submitted.toISOString().slice(0, 10),
    DataScope: "Scaled Synthetic"
  });
}
const requests = [...requestCloud, ...scaledRequests];

const expenses = [
  { ExpenseItemId: "EXP-CLOUD-001", RequestId: requestCloud[0].RequestId, ExpenseDate: "2027-01-12", Category: "Rail", Amount: 68, ReceiptReference: "SYN-RAIL-001", DataScope: "Cloud Export (16 rows)" },
  { ExpenseItemId: "EXP-CLOUD-002", RequestId: requestCloud[0].RequestId, ExpenseDate: "2027-01-13", Category: "Hotel", Amount: 245, ReceiptReference: "SYN-HOTEL-001", DataScope: "Cloud Export (16 rows)" }
];
const categories = ["Air", "Rail", "Hotel", "Ground", "Meals", "Other"];
for (const request of scaledRequests) {
  if (request.StatusCode === 795710000 || request.StatusCode === 795710001 || request.StatusCode === 795710006) continue;
  const count = 1 + Math.floor(random() * 3);
  for (let j = 0; j < count; j++) {
    const amount = Math.round(request.EstimatedAmount * (0.18 + random() * 0.36) * 100) / 100;
    const expenseDate = new Date(`${request.StartDate}T00:00:00Z`);
    expenseDate.setUTCDate(expenseDate.getUTCDate() + j);
    expenses.push({
      ExpenseItemId: `EXP-${request.RequestId}-${j + 1}`,
      RequestId: request.RequestId,
      ExpenseDate: expenseDate.toISOString().slice(0, 10),
      Category: categories[(Number(request.RequestId.slice(-6)) + j) % categories.length],
      Amount: amount,
      ReceiptReference: `SYN-${request.RequestNumber}-${j + 1}`,
      DataScope: "Scaled Synthetic"
    });
  }
}

const approvals = [
  { ApprovalRecordId: "APR-CLOUD-001", RequestId: requestCloud[0].RequestId, Stage: "Manager", Decision: "Approved", ApprovedAt: "2026-12-01", DurationMinutes: 120, DataScope: "Cloud Export (16 rows)" },
  { ApprovalRecordId: "APR-CLOUD-002", RequestId: requestCloud[1].RequestId, Stage: "Manager", Decision: "Approved", ApprovedAt: "2026-12-02", DurationMinutes: 120, DataScope: "Cloud Export (16 rows)" }
];
for (const request of scaledRequests) {
  if (![795710002, 795710003, 795710004, 795710005].includes(request.StatusCode)) continue;
  const submitted = new Date(`${request.SubmittedOn}T00:00:00Z`);
  const managerMinutes = 60 + Math.floor(random() * 60 * 72);
  const approved = new Date(submitted.getTime() + managerMinutes * 60000);
  approvals.push({
    ApprovalRecordId: `APR-${request.RequestId}-M`,
    RequestId: request.RequestId,
    Stage: "Manager",
    Decision: request.StatusCode === 795710005 ? "Rejected" : request.StatusCode === 795710004 ? "Returned" : "Approved",
    ApprovedAt: approved.toISOString().slice(0, 10),
    DurationMinutes: managerMinutes,
    DataScope: "Scaled Synthetic"
  });
  if (request.EstimatedAmount > 1000 && [795710002, 795710003].includes(request.StatusCode)) {
    const financeMinutes = 60 + Math.floor(random() * 60 * 96);
    approvals.push({
      ApprovalRecordId: `APR-${request.RequestId}-F`,
      RequestId: request.RequestId,
      Stage: "Finance",
      Decision: request.StatusCode === 795710003 ? "Approved" : "Pending",
      ApprovedAt: request.StatusCode === 795710003 ? new Date(approved.getTime() + financeMinutes * 60000).toISOString().slice(0, 10) : "",
      DurationMinutes: financeMinutes,
      DataScope: "Scaled Synthetic"
    });
  }
}

const dates = [];
for (let date = new Date("2024-01-01T00:00:00Z"); date <= new Date("2028-12-31T00:00:00Z"); date.setUTCDate(date.getUTCDate() + 1)) {
  dates.push({
    Date: date.toISOString().slice(0, 10),
    Year: date.getUTCFullYear(),
    MonthNumber: date.getUTCMonth() + 1,
    Month: date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
    YearMonth: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
    Quarter: `Q${Math.floor(date.getUTCMonth() / 3) + 1}`
  });
}
for (const [name, rows] of Object.entries({ Department: departments, TravelRequest: requests, ExpenseItem: expenses, ApprovalRecord: approvals, Date: dates })) {
  fs.writeFileSync(path.join(dataDir, `${name}.csv`), csv(rows));
}

fs.writeFileSync(path.join(pbiDir, "TravelDesk.pbip"), JSON.stringify({
  version: "1.0",
  artifacts: [{ report: { path: "TravelDesk.Report" } }],
  settings: { enableAutoRecovery: true }
}, null, 2) + "\n");
fs.writeFileSync(path.join(reportDir, "definition.pbir"), JSON.stringify({
  version: "4.0",
  datasetReference: { byPath: { path: "../TravelDesk.SemanticModel" } }
}, null, 2) + "\n");
fs.writeFileSync(path.join(modelDir, "definition.pbism"), JSON.stringify({ version: "4.0", settings: { qnaEnabled: false } }, null, 2) + "\n");
fs.writeFileSync(path.join(modelDir, "definition", "database.tmdl"), "database TravelDesk\n\tcompatibilityLevel: 1601\n\tcompatibilityMode: powerBI\n");

const dataRoot = "C:/TravelDesk/data/";
const mType = type => ({
  string: "type text",
  dateTime: "type date",
  int64: "Int64.Type",
  double: "type number",
  boolean: "type logical"
})[type];
const partition = (table, columns, partitionName = table) => `partition ${partitionName} = m
\t\tmode: import
\t\tsource =
\t\t\t\tlet
\t\t\t\t    Source = Csv.Document(File.Contents(DataRoot & \"${table}.csv\"),[Delimiter=\",\", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
\t\t\t\t    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
\t\t\t\t    Types = Table.TransformColumnTypes(Headers, {${columns.map(([column, type]) => `{"${column}", ${mType(type)}}`).join(", ")}})
\t\t\t\tin
\t\t\t\t    Types`;

const expression = `expression DataRoot = "${dataRoot}" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]
\tannotation PBI_ResultType = Text\n`;
fs.writeFileSync(path.join(modelDir, "definition", "expressions.tmdl"), expression);

const tables = {
  Department: {
    columns: [["DepartmentId", "string"], ["Department", "string"], ["AnnualBudget", "double"]]
  },
  Date: {
    columns: [["Date", "dateTime"], ["Year", "int64"], ["MonthNumber", "int64"], ["Month", "string"], ["YearMonth", "string"], ["Quarter", "string"]]
  },
  TravelRequest: {
    columns: [["RequestId", "string"], ["RequestNumber", "string"], ["EmployeeKey", "string"], ["DepartmentId", "string"], ["StartDate", "dateTime"], ["EndDate", "dateTime"], ["EstimatedAmount", "double"], ["Status", "string"], ["StatusCode", "int64"], ["OverBudget", "boolean"], ["SubmittedOn", "dateTime"], ["DataScope", "string"]]
  },
  ExpenseItem: {
    columns: [["ExpenseItemId", "string"], ["RequestId", "string"], ["ExpenseDate", "dateTime"], ["Category", "string"], ["Amount", "double"], ["ReceiptReference", "string"], ["DataScope", "string"]]
  },
  ApprovalRecord: {
    columns: [["ApprovalRecordId", "string"], ["RequestId", "string"], ["Stage", "string"], ["Decision", "string"], ["ApprovedAt", "dateTime"], ["DurationMinutes", "int64"], ["DataScope", "string"]]
  }
};
const measures = `\tmeasure 'Total Travel Expenses' = SUM('ExpenseItem'[Amount])
\t\tformatString: $#,0.00
\t\tlineageTag: ${crypto.randomUUID()}

\tmeasure 'Budget vs Actual' = SUM('Department'[AnnualBudget]) - [Total Travel Expenses]
\t\tformatString: $#,0.00
\t\tlineageTag: ${crypto.randomUUID()}

\tmeasure 'Average Approval Time' = DIVIDE(SUM('ApprovalRecord'[DurationMinutes]), COUNTROWS('ApprovalRecord')) / 60
\t\tformatString: 0.0 \"hours\"
\t\tlineageTag: ${crypto.randomUUID()}

\tmeasure 'Pending Requests' = CALCULATE(COUNTROWS('TravelRequest'), 'TravelRequest'[Status] IN {\"Pending Manager\", \"Pending Finance\"})
\t\tformatString: #,0
\t\tlineageTag: ${crypto.randomUUID()}

\tmeasure 'Policy Compliance Rate' = DIVIDE(CALCULATE(COUNTROWS('TravelRequest'), 'TravelRequest'[OverBudget] = FALSE()), COUNTROWS('TravelRequest'))
\t\tformatString: 0.0%
\t\tlineageTag: ${crypto.randomUUID()}

\tmeasure 'Department Expense Breakdown' = [Total Travel Expenses]
\t\tformatString: $#,0.00
\t\tlineageTag: ${crypto.randomUUID()}

\tmeasure 'Monthly Expense Trend' = CALCULATE([Total Travel Expenses], KEEPFILTERS(TREATAS(VALUES('Date'[Date]), 'TravelRequest'[StartDate])))
\t\tformatString: $#,0.00
\t\tlineageTag: ${crypto.randomUUID()}
`;

for (const [name, config] of Object.entries(tables)) {
  const columns = config.columns.map(([column, dataType]) => `\tcolumn '${column.replaceAll("'", "''")}'
\t\tdataType: ${dataType}
\t\tlineageTag: ${crypto.randomUUID()}
\t\tsummarizeBy: ${["double", "int64"].includes(dataType) ? "sum" : "none"}
\t\tsourceColumn: ${column}
`).join("\n");
  const content = `table '${name}'
\tlineageTag: ${crypto.randomUUID()}

${name === "TravelRequest" ? measures : ""}
${columns}
\t${partition(name, config.columns)}

\tannotation PBI_ResultType = Table\n`;
  fs.writeFileSync(path.join(modelDir, "definition", "tables", `${name}.tmdl`), content);
}

fs.writeFileSync(path.join(modelDir, "definition", "model.tmdl"), `model Model
\tculture: en-US
\tdefaultPowerBIDataSourceVersion: powerBI_V3
\tdiscourageImplicitMeasures
\tsourceQueryCulture: en-US
\nannotation PBI_QueryOrder = ["Department","Date","TravelRequest","ExpenseItem","ApprovalRecord"]
\nref table Department\nref table Date\nref table TravelRequest\nref table ExpenseItem\nref table ApprovalRecord
\nref culture en-US\n`);
fs.writeFileSync(path.join(modelDir, "definition", "relationships.tmdl"), `relationship ${crypto.randomUUID()}
\tfromColumn: TravelRequest.DepartmentId
\ttoColumn: Department.DepartmentId
\nrelationship ${crypto.randomUUID()}
\tfromColumn: TravelRequest.StartDate
\ttoColumn: Date.Date
\nrelationship ${crypto.randomUUID()}
\tfromColumn: ExpenseItem.RequestId
\ttoColumn: TravelRequest.RequestId
\nrelationship ${crypto.randomUUID()}
\tfromColumn: ApprovalRecord.RequestId
\ttoColumn: TravelRequest.RequestId\n`);

fs.writeFileSync(path.join(reportDir, ".platform"), JSON.stringify({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
  metadata: { type: "Report", displayName: "Travel Desk" },
  config: { version: "2.0", logicalId: crypto.randomUUID() }
}, null, 2) + "\n");
fs.writeFileSync(path.join(modelDir, ".platform"), JSON.stringify({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
  metadata: { type: "SemanticModel", displayName: "TravelDesk" },
  config: { version: "2.0", logicalId: crypto.randomUUID() }
}, null, 2) + "\n");
const reportDefinition = path.join(reportDir, "definition");
fs.rmSync(reportDefinition, { recursive: true, force: true });
fs.mkdirSync(path.join(reportDefinition, "pages", "overview", "visuals"), { recursive: true });
fs.writeFileSync(path.join(reportDefinition, "version.json"), JSON.stringify({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/versionMetadata/1.0.0/schema.json",
  version: "2.0.0"
}, null, 2) + "\n");
fs.writeFileSync(path.join(reportDefinition, "report.json"), JSON.stringify({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/report/3.1.0/schema.json",
  themeCollection: {},
  settings: {
    useStylableVisualContainerHeader: true,
    exportDataMode: "AllowSummarized",
    defaultDrillFilterOtherVisuals: true,
    allowChangeFilterTypes: true,
    useEnhancedTooltips: true,
    useDefaultAggregateDisplayName: true
  }
}, null, 2) + "\n");
fs.rmSync(path.join(reportDefinition, "reportExtensions.json"), { force: true });
fs.writeFileSync(path.join(reportDefinition, "pages", "pages.json"), JSON.stringify({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/pagesMetadata/1.0.0/schema.json",
  pageOrder: ["overview"],
  activePageName: "overview"
}, null, 2) + "\n");
fs.writeFileSync(path.join(reportDefinition, "pages", "overview", "page.json"), JSON.stringify({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/2.0.0/schema.json",
  name: "overview",
  displayName: "Executive Overview",
  displayOption: "FitToPage",
  height: 720,
  width: 1280
}, null, 2) + "\n");

const visualDir = path.join(reportDefinition, "pages", "overview", "visuals");
const visual = (name, position, visualType, categoryColumn, measures = []) => ({
  "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.6.0/schema.json",
  name,
  position,
  visual: {
    visualType,
    query: {
      queryState: categoryColumn ? {
        Category: { projections: [{
          field: { Column: { Expression: { SourceRef: { Entity: categoryColumn[0] } }, Property: categoryColumn[1] } },
          queryRef: `${categoryColumn[0]}.${categoryColumn[1]}`,
          nativeQueryRef: categoryColumn[1],
          active: true
        }] },
        Y: measures.length ? { projections: measures.map(([entity, property]) => ({
          field: { Measure: { Expression: { SourceRef: { Entity: entity } }, Property: property } },
          queryRef: `${entity}.${property}`,
          nativeQueryRef: property
        })) } : undefined
      } : {
        Values: { projections: measures.map(([entity, property]) => ({
          field: { Measure: { Expression: { SourceRef: { Entity: entity } }, Property: property } },
          queryRef: `${entity}.${property}`,
          nativeQueryRef: property
        })) }
      }
    },
    drillFilterOtherVisuals: true
  }
});
const visuals = [
  visual("cardTotalExpenses", { x: 20, y: 20, z: 1, height: 110, width: 210, tabOrder: 1 }, "card", null, [["TravelRequest", "Total Travel Expenses"]]),
  visual("cardBudgetVariance", { x: 245, y: 20, z: 2, height: 110, width: 210, tabOrder: 2 }, "card", null, [["TravelRequest", "Budget vs Actual"]]),
  visual("cardApprovalTime", { x: 470, y: 20, z: 3, height: 110, width: 210, tabOrder: 3 }, "card", null, [["TravelRequest", "Average Approval Time"]]),
  visual("cardPending", { x: 695, y: 20, z: 4, height: 110, width: 170, tabOrder: 4 }, "card", null, [["TravelRequest", "Pending Requests"]]),
  visual("cardCompliance", { x: 880, y: 20, z: 5, height: 110, width: 180, tabOrder: 5 }, "card", null, [["TravelRequest", "Policy Compliance Rate"]]),
  visual("departmentBreakdown", { x: 20, y: 150, z: 6, height: 260, width: 470, tabOrder: 6 }, "clusteredBarChart", ["Department", "Department"], [["TravelRequest", "Department Expense Breakdown"]]),
  visual("monthlyTrend", { x: 510, y: 150, z: 7, height: 260, width: 550, tabOrder: 7 }, "lineChart", ["Date", "YearMonth"], [["TravelRequest", "Monthly Expense Trend"]]),
  visual("dataScopeSlicer", { x: 1080, y: 20, z: 8, height: 110, width: 180, tabOrder: 8 }, "slicer", ["TravelRequest", "DataScope"], [])
];
for (const item of visuals) {
  const dir = path.join(visualDir, item.name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "visual.json"), JSON.stringify(item, null, 2) + "\n");
}

// DATA_DICTIONARY.md is maintained alongside the model.

console.log(JSON.stringify({
  cloudRequests: requestCloud.length,
  scaledRequests: scaledRequests.length,
  expenses: expenses.length,
  approvals: approvals.length,
  dates: dates.length
}, null, 2));
