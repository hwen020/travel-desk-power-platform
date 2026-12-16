import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, "src", "canvas-app", "TravelDesk");
const src = path.join(app, "Src");
fs.rmSync(path.join(src, "EditorState"), { recursive: true, force: true });
fs.rmSync(path.join(app, "Entropy"), { recursive: true, force: true });
fs.rmSync(path.join(app, "Assets"), { recursive: true, force: true });
fs.mkdirSync(path.join(app, "Connections"), { recursive: true });
fs.writeFileSync(path.join(app, "Connections", "Connections.json"), "{}\n");

const manifestPath = path.join(app, "CanvasManifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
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
manifest.Properties.DocumentLayoutScaleToFit = true;
manifest.PublishInfo.AppName = "Travel Desk";
manifest.PublishInfo.IconName = "Plane";
manifest.ScreenOrder = [
  "EmployeeDashboard", "NewTravelRequest", "ExpenseItems", "RequestHistory",
  "ManagerApproval", "FinanceApproval", "PolicyAdministration", "AuditHistory"
];
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

fs.rmSync(path.join(app, "DataSources"), { recursive: true, force: true });
fs.rmSync(path.join(app, "pkgs", "TableDefinitions"), { recursive: true, force: true });
fs.mkdirSync(path.join(app, "DataSources"), { recursive: true });
fs.mkdirSync(path.join(app, "pkgs", "TableDefinitions"), { recursive: true });

const dataSources = {
  "Travel Requests": ["td_travelrequest", "td_travelrequests", {
    td_travelrequestid: "Travel Request", td_name: "Request Number", td_destination: "Destination",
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
    td_requestcap: "Request Cap", td_dailyhotelcap: "Daily Hotel Cap", td_active: "Active"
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

const commonHeader = screenName => `${screenName} As screen:
    Fill: =RGBA(245, 248, 252, 1)
    LoadingSpinnerColor: =RGBA(0, 120, 212, 1)

    lblHeader${screenName} As label:
        Align: =Align.Left
        Fill: =RGBA(0, 103, 184, 1)
        Color: =RGBA(255, 255, 255, 1)
        Font: =Font.'Segoe UI'
        FontWeight: =FontWeight.Bold
        Height: =72
        Size: =24
        Text: ="Travel Desk — ${screenName.replaceAll(/([a-z])([A-Z])/g, "$1 $2")}"
        Width: =App.Width
        X: =0
        Y: =0
        ZIndex: =1

    btnHome${screenName} As button:
        Fill: =RGBA(255, 255, 255, 1)
        Color: =RGBA(0, 103, 184, 1)
        Height: =44
        OnSelect: =Navigate(EmployeeDashboard, ScreenTransition.Fade)
        Text: ="Home"
        Width: =100
        X: =App.Width-Self.Width-20
        Y: =14
        ZIndex: =2
`;

const screens = {};
screens.EmployeeDashboard = `${commonHeader("EmployeeDashboard")}
    btnNew As button:
        Fill: =RGBA(0, 120, 212, 1)
        Height: =64
        OnSelect: =Navigate(NewTravelRequest, ScreenTransition.Cover)
        Size: =18
        Text: ="New Travel Request"
        Width: =If(App.Width < 640, App.Width-40, 280)
        X: =20
        Y: =100
        ZIndex: =3

    btnHistory As button:
        Fill: =RGBA(16, 124, 16, 1)
        Height: =64
        OnSelect: =Navigate(RequestHistory, ScreenTransition.Cover)
        Text: ="Request History"
        Width: =If(App.Width < 640, App.Width-40, 280)
        X: =If(App.Width < 640, 20, 320)
        Y: =If(App.Width < 640, 180, 100)
        ZIndex: =4

    btnManager As button:
        Height: =56
        OnSelect: =Navigate(ManagerApproval, ScreenTransition.Cover)
        Text: ="Manager Workbench"
        Visible: =varCurrentRole = "Manager" Or varCurrentRole = "Administrator"
        Width: =240
        X: =20
        Y: =280
        ZIndex: =5

    btnFinance As button:
        Height: =56
        OnSelect: =Navigate(FinanceApproval, ScreenTransition.Cover)
        Text: ="Finance Workbench"
        Visible: =varCurrentRole = "Finance" Or varCurrentRole = "Administrator"
        Width: =240
        X: =280
        Y: =280
        ZIndex: =6

    btnPolicy As button:
        Height: =56
        OnSelect: =Navigate(PolicyAdministration, ScreenTransition.Cover)
        Text: ="Policy Administration"
        Visible: =varCurrentRole = "Administrator"
        Width: =240
        X: =540
        Y: =280
        ZIndex: =7
`;

screens.NewTravelRequest = `${commonHeader("NewTravelRequest")}
    txtDestination As text:
        HintText: ="Destination"
        Width: =Min(600,App.Width-40)
        X: =20
        Y: =100
        ZIndex: =3

    txtPurpose As text:
        HintText: ="Business purpose"
        Mode: =TextMode.MultiLine
        Height: =90
        Width: =Min(600,App.Width-40)
        X: =20
        Y: =170
        ZIndex: =4

    txtAmount As text:
        HintText: ="Estimated amount"
        Format: =TextFormat.Number
        Width: =280
        X: =20
        Y: =280
        ZIndex: =5

    dtStart As datePicker:
        Width: =280
        X: =20
        Y: =350
        ZIndex: =6

    dtEnd As datePicker:
        Width: =280
        X: =320
        Y: =350
        ZIndex: =7

    btnSubmit As button:
        OnSelect: =With({amount:IfError(Value(txtAmount.Text),Blank())},If(IsBlank(txtDestination.Text) Or IsBlank(txtPurpose.Text) Or IsBlank(amount) Or amount<=0 Or IsBlank(dtStart.SelectedDate) Or IsBlank(dtEnd.SelectedDate) Or dtStart.SelectedDate>dtEnd.SelectedDate,Notify("Complete the request. Amount must be positive and dates must be valid.",NotificationType.Error),Set(varPolicy,First(Filter('Travel Policies',Active=true)));If(IsBlank(varCurrentEmployee) Or IsBlank(varCurrentEmployee.Department),Notify("The signed-in employee and department must be configured.",NotificationType.Error),IsBlank(varPolicy) Or IsBlank(varPolicy.'Request Cap'),Notify("No active travel policy is configured.",NotificationType.Error),amount>varPolicy.'Request Cap',Notify("Request exceeds policy cap.",NotificationType.Error),Set(varNewRequest,IfError(Patch('Travel Requests',Defaults('Travel Requests'),{'Request Number':"TD-"&Text(Now(),"yyyymmdd-hhmmss"),Employee:varCurrentEmployee,Department:varCurrentEmployee.Department,Destination:txtDestination.Text,'Business Purpose':txtPurpose.Text,'Start Date':dtStart.SelectedDate,'End Date':dtEnd.SelectedDate,'Estimated Amount':amount,'Request Status':'Request Status (Travel Requests)'.'Pending Manager','Submission Version':1,'Idempotency Key':Text(GUID()),'Submitted On':Now()}),Notify("The request could not be saved.",NotificationType.Error);Blank()));If(!IsBlank(varNewRequest),Notify("Request submitted.",NotificationType.Success);Navigate(RequestHistory,ScreenTransition.Fade)))))
        Text: ="Submit Request"
        Width: =240
        X: =20
        Y: =440
        ZIndex: =8
`;

function galleryScreen(name, title, dataExpr, labelExpr, statusExpr) {
  return `${commonHeader(name)}
    lbl${name}Title As label:
        FontWeight: =FontWeight.Semibold
        Height: =50
        Size: =20
        Text: ="${title}"
        Width: =App.Width-40
        X: =20
        Y: =82
        ZIndex: =3

    "gal${name}Items As gallery.'BrowseLayout_Vertical_TwoTextVariant_ver5.0'":
        Height: =App.Height-150
        Items: =${dataExpr}
        Layout: =Layout.Vertical
        TemplateSize: =100
        Width: =App.Width-40
        X: =20
        Y: =140
        ZIndex: =4

        lbl${name}Item As label:
            Height: =40
            Text: =${labelExpr}
            Width: =Parent.TemplateWidth-40
            X: =20
            Y: =10
            ZIndex: =1

        lbl${name}Status As label:
            Color: =RGBA(96,94,92,1)
            Height: =32
            Text: =${statusExpr}
            Width: =Parent.TemplateWidth-40
            X: =20
            Y: =50
            ZIndex: =2
`;
}

screens.ExpenseItems = `${galleryScreen("ExpenseItems","Expense Items",'Expense Items', "ThisItem.'Expense Description'", "\"$\" & Text(ThisItem.Amount)")}
    btnExpense As button:
        OnSelect: =Patch('Expense Items',Defaults('Expense Items'),{'Expense Description':"New fictional receipt",'Expense Date':Today(),Amount:25.00})
        Text: ="Add Test Expense"
        X: =App.Width-Self.Width-20
        Y: =App.Height-Self.Height-20
        ZIndex: =5
`;
screens.RequestHistory = galleryScreen("RequestHistory","Request History","Sort('Travel Requests','Submitted On',SortOrder.Descending)","ThisItem.'Request Number' & \" — \" & ThisItem.Destination","Text(ThisItem.'Request Status') & \" • $\" & Text(ThisItem.'Estimated Amount')");

for (const [screen, stage, condition] of [
  ["ManagerApproval","Manager","Request Status (Travel Requests)'.'Pending Manager"],
  ["FinanceApproval","Finance","Request Status (Travel Requests)'.'Pending Finance"]
]) {
  screens[screen] = `${galleryScreen(screen,`${stage} Approval Workbench`,"Filter('Travel Requests',Text('Request Status')=\"" + condition + "\")","ThisItem.'Request Number' & \" — \" & ThisItem.Destination","\"$\" & Text(ThisItem.'Estimated Amount') & \" • \" & ThisItem.'Business Purpose'")}
    btnApprove${screen} As button:
        OnSelect: =Patch('Approval Records',Defaults('Approval Records'),{'Approval Number':"APR-"&Text(Now(),"yyyymmddhhmmss"),'Travel Request':gal${screen}Items.Selected,'Approval Stage':"${stage}",Decision:"Approved",'Approved At':Now(),'Approver Object ID':User().EntraObjectId});Patch('Travel Requests',gal${screen}Items.Selected,{'Request Status':If("${stage}"="Manager" And gal${screen}Items.Selected.'Estimated Amount'>=1000,'Request Status (Travel Requests)'.'Pending Finance','Request Status (Travel Requests)'.Approved)});Patch('Audit Logs',Defaults('Audit Logs'),{'Event Name':"${stage} approval",Action:"APPROVED",'Occurred On':Now(),'Correlation ID':gal${screen}Items.Selected.'Idempotency Key'})
        Text: ="Approve"
        X: =20
        Y: =App.Height-Self.Height-20
        ZIndex: =5

    btnReturn${screen} As button:
        Fill: =RGBA(202,80,16,1)
        OnSelect: =Patch('Travel Requests',gal${screen}Items.Selected,{'Request Status':'Request Status (Travel Requests)'.Returned,'Return Reason':"Revision requested"})
        Text: ="Return"
        X: =260
        Y: =App.Height-Self.Height-20
        ZIndex: =6

    btnReject${screen} As button:
        Fill: =RGBA(168,0,0,1)
        OnSelect: =Patch('Travel Requests',gal${screen}Items.Selected,{'Request Status':'Request Status (Travel Requests)'.Rejected})
        Text: ="Reject"
        X: =500
        Y: =App.Height-Self.Height-20
        ZIndex: =7
`;
}

screens.PolicyAdministration = galleryScreen("PolicyAdministration","Travel Policies","'Travel Policies'","ThisItem.'Policy Name'","\"Request cap $\" & Text(ThisItem.'Request Cap') & \" • Finance above $\" & Text(ThisItem.'Single Approval Threshold')");
screens.AuditHistory = galleryScreen("AuditHistory","Audit History","Sort('Audit Logs','Occurred On',SortOrder.Descending)","ThisItem.'Event Name'","Text(ThisItem.'Occurred On',DateTimeFormat.ShortDateTime) & \" • \" & ThisItem.Action");

for (const old of fs.readdirSync(src).filter(name => name.endsWith(".fx.yaml"))) fs.rmSync(path.join(src, old));
for (const [name, yaml] of Object.entries(screens)) fs.writeFileSync(path.join(src, `${name}.fx.yaml`), yaml);
fs.writeFileSync(path.join(src, "App.fx.yaml"), `App As appinfo:
    BackEnabled: =true
    OnStart: =Set(varCurrentEmployee,LookUp(Employees,'Work Email'=User().Email));Set(varCurrentRole,Coalesce(varCurrentEmployee.'Application Role',"Employee"));Set(varIsMobile,App.Width<640)
    Theme: =PowerAppsTheme

    Host As hostControl.DefaultHostControlVariant:
        OnCancel: =false
        OnEdit: =false
        OnNew: =false
        OnSave: =false
        OnView: =false
`);

const canvasApps = path.join(root, "src", "solution", "src", "CanvasApps");
fs.mkdirSync(canvasApps, { recursive: true });
const schemaName = "td_traveldesk_00001";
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
