import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, "src", "canvas-app", "TravelDesk");
const src = path.join(app, "Src");
const manifestPath = path.join(app, "CanvasManifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (!process.argv.includes("--bindings-only")) {
  manifest.Properties.Name = "Travel Desk";
  manifest.Properties.AppDescription = "Travel request, expense, approval, policy, and audit application backed by Dataverse.";
  manifest.Properties.FileID = "7a50b0d0-bc6a-4f14-8d4d-c1bd33a0dd01";
  manifest.Properties.Id = manifest.Properties.FileID;
  manifest.Header.MSAppStructureVersion = "2.4.0";
  manifest.Header.DocVersion = "1.349";
  manifest.Header.MinVersionToLoad = "1.348";
  manifest.Properties.OriginatingVersion = "1.349";
  manifest.Properties.DocumentLayoutWidth = 1366;
  manifest.Properties.DocumentLayoutHeight = 768;
  manifest.Properties.DocumentLayoutOrientation = "landscape";
  manifest.Properties.DocumentLayoutMaintainAspectRatio = false;
  manifest.Properties.DocumentLayoutScaleToFit = false;
  manifest.PublishInfo.AppName = "Travel Desk";
  manifest.PublishInfo.IconName = "Plane";
  manifest.ScreenOrder = [
    "EmployeeDashboard", "NewTravelRequest", "ExpenseItems", "RequestHistory",
    "ManagerApproval", "FinanceApproval", "PolicyAdministration", "AuditHistory"
  ];
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

fs.mkdirSync(path.join(app, "DataSources"), { recursive: true });
fs.mkdirSync(path.join(app, "pkgs", "TableDefinitions"), { recursive: true });

const dataSources = {
  "Travel Requests": ["td_travelrequest", "td_travelrequests", {
    td_travelrequestid: "Travel Request", td_name: "Request Number", td_employeeid: "Employee", td_departmentid: "Department", td_destination: "Destination",
    td_businesspurpose: "Business Purpose", td_startdate: "Start Date", td_enddate: "End Date",
    td_estimatedamount: "Estimated Amount", td_status: "Request Status", td_submissionversion: "Submission Version",
    td_idempotencykey: "Idempotency Key", td_overbudget: "Over Budget", td_returnreason: "Return Reason",
    td_submittedon: "Submitted On", td_lastflowrunid: "Last Flow Run ID"
  }],
  "Expense Items": ["td_expenseitem", "td_expenseitems", {
    td_expenseitemid: "Expense Item", td_name: "Expense Description", td_travelrequestid: "Travel Request",
    td_category: "Expense Category", td_amount: "Amount", td_expensedate: "Expense Date",
    td_receiptreference: "Receipt Reference", td_sharepointitemid: "SharePoint Item ID"
  }],
  "Travel Policies": ["td_travelpolicy", "td_travelpolicies", {
    td_travelpolicyid: "Travel Policy", td_name: "Policy Name", td_singleapprovalthreshold: "Single Approval Threshold",
    td_requestcap: "Request Cap", td_dailyhotelcap: "Daily Hotel Cap", td_active: "Active", td_departmentid: "Department", td_effectivefrom: "Effective From", td_effectiveuntil: "Effective Until"
  }],
  "Approval Records": ["td_approvalrecord", "td_approvalrecords", {
    td_approvalrecordid: "Approval Record", td_name: "Approval Number", td_travelrequestid: "Travel Request",
    td_stage: "Approval Stage", td_decision: "Decision", td_approverobjectid: "Approver Object ID",
    td_approvedat: "Approved At", td_comment: "Comment", td_durationminutes: "Duration Minutes"
  }],
  "Audit Logs": ["td_auditlog", "td_auditlogs", {
    td_auditlogid: "Audit Log", td_name: "Event Name", td_travelrequestid: "Travel Request",
    td_actorobjectid: "Actor Object ID", td_action: "Action", td_oldvalue: "Old Value",
    td_newvalue: "New Value", td_correlationid: "Correlation ID", td_flowrunid: "Flow Run ID",
    td_occurredon: "Occurred On", td_severity: "Severity"
  }],
  Departments: ["td_department", "td_departments", {
    td_departmentid: "Department", td_name: "Department Name", td_annualbudget: "Annual Travel Budget"
  }],
  Employees: ["td_employee", "td_employees", {
    td_employeeid: "Employee", td_name: "Employee Name", td_email: "Work Email",
    td_entraidobjectid: "Entra Object ID", td_role: "Application Role", td_departmentid: "Department"
  }]
};
for (const [name, [logicalName, entitySetName, mapping]] of Object.entries(dataSources)) {
  const json = [{
    CdsFCBContext: '{"FileType":true,"ImageExternalStorage":true}',
    EntitySetName: entitySetName, IsHidden: false, IsSampleData: false, IsWritable: true,
    LogicalName: logicalName, MaxGetRowsCount: 500, Name: name,
    NativeCDSDataSourceInfoNameMapping: mapping, PreferredName: name, Type: "NativeCDSDataSourceInfo"
  }];
  fs.writeFileSync(path.join(app, "DataSources", `${name}.json`), JSON.stringify(json, null, 2));
  fs.writeFileSync(path.join(app, "pkgs", "TableDefinitions", `${name}.json`), JSON.stringify({
    DatasetName: "default.cds", EntityName: name,
    InstanceUrl: "https://example.invalid/",
    LocalReferenceDSJson: { entitySetName, logicalName }, state: "Configured"
  }, null, 2));
}

if (process.argv.includes("--bindings-only")) process.exit(0);
// Keep Power Fx in one place. Never regenerate or delete hand-authored screens.
const screens = Object.fromEntries([...manifest.ScreenOrder, "App"].map(name => {
  const yaml = fs.readFileSync(path.join(src, name + ".fx.yaml"), "utf8");
  if (!yaml.startsWith(name + " As ")) throw new Error("Unexpected screen " + name);
  return [name, yaml];
}));

const canvasApps = path.join(root, "src", "solution", "src", "CanvasApps");
fs.mkdirSync(canvasApps, { recursive: true });
const schemaName = "td_traveldesk_00001";
// Package the current screens, never a stale binary from an older build.
execFileSync(process.platform === "win32" ? "pac.cmd" : "pac",
  ["canvas", "pack", "--sources", "src/canvas-app/TravelDesk", "--msapp", "artifacts/TravelDesk.msapp"],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
fs.copyFileSync(path.join(root, "artifacts", "TravelDesk.msapp"), path.join(canvasApps, `${schemaName}_DocumentUri.msapp`));
fs.writeFileSync(path.join(canvasApps, `${schemaName}_BackgroundImageUri`), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+G9sK9QAAAABJRU5ErkJggg==", "base64"));
const databaseReferences = {
  "default.cds": {
    databaseDetails: { referenceType: "Environmental", environmentName: "default.cds", overrideValues: { status: "NotSpecified" } },
    dataSources: Object.fromEntries(Object.entries(dataSources).map(([name, [logicalName, entitySetName]]) => [name, { entitySetName, logicalName }]))
  }
};
fs.writeFileSync(path.join(canvasApps, `${schemaName}.meta.xml`), `<?xml version="1.0" encoding="utf-8"?>
<CanvasApp xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Name>${schemaName}</Name>
  <AppVersion>${new Date().toISOString().replaceAll("-", "").replaceAll(":", "").replaceAll("T", "T").slice(0, 17)}Z</AppVersion>
  <Status>Ready</Status>
  <CreatedByClientVersion>3.26111.14.0</CreatedByClientVersion>
  <MinClientVersion>3.26111.14.0</MinClientVersion>
  <Tags>{"primaryDeviceWidth":"1366","primaryDeviceHeight":"768","supportsPortrait":"true","supportsLandscape":"true","primaryFormFactor":"Tablet","showStatusBar":"false","hasComponent":"false","isUnifiedRootApp":"false","sienaVersion":"20261130T000000Z-3.26111.14.0"}</Tags>
  <IsCdsUpgraded>0</IsCdsUpgraded>
  <GalleryItemId xsi:nil="true"></GalleryItemId>
  <BackgroundColor>RGBA(0,103,184,1)</BackgroundColor>
  <DisplayName>Travel Desk</DisplayName>
  <Description>Enterprise travel request and expense approval Canvas App.</Description>
  <CommitMessage xsi:nil="true"></CommitMessage><Publisher></Publisher>
  <AuthorizationReferences>[]</AuthorizationReferences><ConnectionReferences>{}</ConnectionReferences>
  <DatabaseReferences>${JSON.stringify(databaseReferences).replaceAll("&", "&amp;")}</DatabaseReferences>
  <AppComponents>[]</AppComponents><AppComponentDependencies>[]</AppComponentDependencies>
  <CanConsumeAppPass>1</CanConsumeAppPass><CanvasAppType>0</CanvasAppType><BypassConsent>0</BypassConsent>
  <AdminControlBypassConsent>0</AdminControlBypassConsent><EmbeddedApp xsi:nil="true"></EmbeddedApp>
  <IntroducedVersion>1.1.0.0</IntroducedVersion>
  <CdsDependencies>{"cdsdependencies":[${Object.values(dataSources).map(([logicalName]) => JSON.stringify({ logicalname: logicalName, componenttype: 1 })).join(",")}]}</CdsDependencies>
  <IsCustomizable>1</IsCustomizable><BackgroundImageUri>/CanvasApps/${schemaName}_BackgroundImageUri</BackgroundImageUri>
  <DocumentUri>/CanvasApps/${schemaName}_DocumentUri.msapp</DocumentUri>
</CanvasApp>`);

console.log(JSON.stringify({ screens: Object.keys(screens), dataSources: Object.keys(dataSources), app }, null, 2));
