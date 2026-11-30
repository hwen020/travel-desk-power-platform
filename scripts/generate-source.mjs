import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const solution = path.join(root, "src", "solution", "src");
const stamp = new Date().toISOString();
const xmlEscape = value => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");
const attr = (name, type, display, extra = "") =>
  `    <attribute PhysicalName="${name}">
      <Type>${type}</Type><Name>${name}</Name><LogicalName>${name}</LogicalName><IsCustomField>1</IsCustomField>
      <RequiredLevel>none</RequiredLevel><DisplayMask>ValidForAdvancedFind|ValidForForm|ValidForGrid</DisplayMask>
      <ImeMode>auto</ImeMode><ValidForUpdateApi>1</ValidForUpdateApi><ValidForReadApi>1</ValidForReadApi><ValidForCreateApi>1</ValidForCreateApi>
      <displaynames><displayname description="${xmlEscape(display)}" languagecode="1033" /></displaynames>
      ${extra}
    </attribute>`;

const entities = {
  td_employee: {
    label: "Employee", plural: "Employees",
    fields: [
      ["td_employeeid", "primarykey", "Employee"],
      ["td_name", "nvarchar", "Employee Name", 150],
      ["td_email", "nvarchar", "Work Email", 255],
      ["td_entraidobjectid", "nvarchar", "Entra Object ID", 100],
      ["td_role", "nvarchar", "Application Role", 30],
      ["td_departmentid", "lookup", "Department"],
      ["td_managerid", "lookup", "Manager"]
    ]
  },
  td_department: {
    label: "Department", plural: "Departments",
    fields: [
      ["td_departmentid", "primarykey", "Department"],
      ["td_name", "nvarchar", "Department Name", 100],
      ["td_code", "nvarchar", "Department Code", 20],
      ["td_annualbudget", "money", "Annual Travel Budget"],
      ["td_financeapproverobjectid", "nvarchar", "Finance Approver Object ID", 100]
    ]
  },
  td_travelpolicy: {
    label: "Travel Policy", plural: "Travel Policies",
    fields: [
      ["td_travelpolicyid", "primarykey", "Travel Policy"],
      ["td_name", "nvarchar", "Policy Name", 120],
      ["td_singleapprovalthreshold", "money", "Single Approval Threshold"],
      ["td_requestcap", "money", "Request Cap"],
      ["td_dailyhotelcap", "money", "Daily Hotel Cap"],
      ["td_effectivefrom", "datetime", "Effective From"],
      ["td_effectiveuntil", "datetime", "Effective Until"],
      ["td_departmentid", "lookup", "Department"],
      ["td_active", "bit", "Active"]
    ]
  },
  td_travelrequest: {
    label: "Travel Request", plural: "Travel Requests",
    fields: [
      ["td_travelrequestid", "primarykey", "Travel Request"],
      ["td_name", "nvarchar", "Request Number", 30],
      ["td_employeeid", "lookup", "Employee"],
      ["td_departmentid", "lookup", "Department"],
      ["td_destination", "nvarchar", "Destination", 150],
      ["td_businesspurpose", "nvarchar", "Business Purpose", 500],
      ["td_startdate", "datetime", "Start Date"],
      ["td_enddate", "datetime", "End Date"],
      ["td_estimatedamount", "money", "Estimated Amount"],
      ["td_policyid", "lookup", "Policy Snapshot Source"],
      ["td_status", "picklist", "Request Status"],
      ["td_submissionversion", "int", "Submission Version"],
      ["td_idempotencykey", "nvarchar", "Idempotency Key", 100],
      ["td_overbudget", "bit", "Over Budget"],
      ["td_returnreason", "nvarchar", "Return Reason", 500],
      ["td_submittedon", "datetime", "Submitted On"],
      ["td_lastflowrunid", "nvarchar", "Last Flow Run ID", 100]
    ]
  },
  td_expenseitem: {
    label: "Expense Item", plural: "Expense Items",
    fields: [
      ["td_expenseitemid", "primarykey", "Expense Item"],
      ["td_name", "nvarchar", "Expense Description", 200],
      ["td_travelrequestid", "lookup", "Travel Request"],
      ["td_category", "picklist", "Expense Category"],
      ["td_amount", "money", "Amount"],
      ["td_expensedate", "datetime", "Expense Date"],
      ["td_receiptreference", "nvarchar", "Receipt Reference", 200],
      ["td_sharepointitemid", "int", "SharePoint Item ID"]
    ]
  },
  td_approvalrecord: {
    label: "Approval Record", plural: "Approval Records",
    fields: [
      ["td_approvalrecordid", "primarykey", "Approval Record"],
      ["td_name", "nvarchar", "Approval Number", 40],
      ["td_travelrequestid", "lookup", "Travel Request"],
      ["td_stage", "picklist", "Approval Stage"],
      ["td_decision", "picklist", "Decision"],
      ["td_approverobjectid", "nvarchar", "Approver Object ID", 100],
      ["td_approvedat", "datetime", "Approved At"],
      ["td_comment", "nvarchar", "Comment", 1000],
      ["td_durationminutes", "int", "Duration Minutes"]
    ]
  },
  td_auditlog: {
    label: "Audit Log", plural: "Audit Logs",
    fields: [
      ["td_auditlogid", "primarykey", "Audit Log"],
      ["td_name", "nvarchar", "Event Name", 120],
      ["td_travelrequestid", "lookup", "Travel Request"],
      ["td_actorobjectid", "nvarchar", "Actor Object ID", 100],
      ["td_action", "nvarchar", "Action", 100],
      ["td_oldvalue", "nvarchar", "Old Value", 2000],
      ["td_newvalue", "nvarchar", "New Value", 2000],
      ["td_correlationid", "nvarchar", "Correlation ID", 100],
      ["td_flowrunid", "nvarchar", "Flow Run ID", 100],
      ["td_occurredon", "datetime", "Occurred On"],
      ["td_severity", "picklist", "Severity"]
    ]
  }
};

function fieldXml([name, type, display, length]) {
  let extra = "";
  if (type === "nvarchar") extra = `<MaxLength>${length || 100}</MaxLength><Format>text</Format>`;
  if (type === "money") extra = "<Precision>2</Precision><PrecisionSource>2</PrecisionSource>";
  if (type === "lookup") extra = '<DisplayMask>ValidForAdvancedFind</DisplayMask>';
  if (type === "picklist") extra = `<optionset Name="${name}_options"><OptionSetType>Picklist</OptionSetType><IsGlobal>1</IsGlobal></optionset>`;
  return attr(name, type, display, extra);
}

for (const [name, config] of Object.entries(entities)) {
  const dir = path.join(solution, "Entities", name);
  fs.mkdirSync(dir, { recursive: true });
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<Entity xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Name LocalizedName="${config.label}" OriginalName="${config.label}">${name}</Name>
  <EntityInfo>
    <entity Name="${name}">
      <LocalizedNames><LocalizedName description="${config.label}" languagecode="1033" /></LocalizedNames>
      <LocalizedCollectionNames><LocalizedCollectionName description="${config.plural}" languagecode="1033" /></LocalizedCollectionNames>
      <Descriptions><Description description="Fictional ${config.label.toLowerCase()} data for Travel Desk." languagecode="1033" /></Descriptions>
      <attributes>
        ${config.fields.map(fieldXml).join("\n")}
      </attributes>
    </entity>
  </EntityInfo>
  <OwnershipTypeMask>OrgOwned</OwnershipTypeMask>
  <IsActivity>0</IsActivity><IsAuditEnabled>1</IsAuditEnabled><CanCreateAttributes>1</CanCreateAttributes>
  <CanCreateForms>1</CanCreateForms><CanCreateCharts>1</CanCreateCharts><CanCreateViews>1</CanCreateViews>
  <IsVisibleInMobile>1</IsVisibleInMobile><IsVisibleInMobileClient>1</IsVisibleInMobileClient>
  <RibbonDiffXml /><SavedQueries /><Visualizations /><Forms />
</Entity>`;
  fs.writeFileSync(path.join(dir, "Entity.xml"), xml);
}

const relationships = `<?xml version="1.0" encoding="utf-8"?>
<EntityRelationships xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <EntityRelationship Name="td_department_employee" Type="OneToMany">
    <ReferencingEntityName>td_employee</ReferencingEntityName><ReferencedEntityName>td_department</ReferencedEntityName>
    <ReferencingAttributeName>td_departmentid</ReferencingAttributeName><RelationshipBehavior>0</RelationshipBehavior>
  </EntityRelationship>
  <EntityRelationship Name="td_department_policy" Type="OneToMany">
    <ReferencingEntityName>td_travelpolicy</ReferencingEntityName><ReferencedEntityName>td_department</ReferencedEntityName>
    <ReferencingAttributeName>td_departmentid</ReferencingAttributeName><RelationshipBehavior>0</RelationshipBehavior>
  </EntityRelationship>
  <EntityRelationship Name="td_employee_travelrequest" Type="OneToMany">
    <ReferencingEntityName>td_travelrequest</ReferencingEntityName><ReferencedEntityName>td_employee</ReferencedEntityName>
    <ReferencingAttributeName>td_employeeid</ReferencingAttributeName><RelationshipBehavior>0</RelationshipBehavior>
  </EntityRelationship>
  <EntityRelationship Name="td_request_expenseitem" Type="OneToMany">
    <ReferencingEntityName>td_expenseitem</ReferencingEntityName><ReferencedEntityName>td_travelrequest</ReferencedEntityName>
    <ReferencingAttributeName>td_travelrequestid</ReferencingAttributeName><RelationshipBehavior>1</RelationshipBehavior>
  </EntityRelationship>
  <EntityRelationship Name="td_request_approval" Type="OneToMany">
    <ReferencingEntityName>td_approvalrecord</ReferencingEntityName><ReferencedEntityName>td_travelrequest</ReferencedEntityName>
    <ReferencingAttributeName>td_travelrequestid</ReferencingAttributeName><RelationshipBehavior>1</RelationshipBehavior>
  </EntityRelationship>
  <EntityRelationship Name="td_request_audit" Type="OneToMany">
    <ReferencingEntityName>td_auditlog</ReferencingEntityName><ReferencedEntityName>td_travelrequest</ReferencedEntityName>
    <ReferencingAttributeName>td_travelrequestid</ReferencingAttributeName><RelationshipBehavior>1</RelationshipBehavior>
  </EntityRelationship>
</EntityRelationships>`;
fs.writeFileSync(path.join(solution, "Other", "Relationships.xml"), relationships);

const optionValues = {
  td_status_options: [["Draft", 795710000], ["Pending Manager", 795710001], ["Pending Finance", 795710002], ["Approved", 795710003], ["Returned", 795710004], ["Rejected", 795710005], ["Cancelled", 795710006]],
  td_category_options: [["Air", 795710100], ["Rail", 795710101], ["Hotel", 795710102], ["Ground", 795710103], ["Meals", 795710104], ["Other", 795710105]],
  td_stage_options: [["Manager", 795710200], ["Finance", 795710201]],
  td_decision_options: [["Pending", 795710300], ["Approved", 795710301], ["Returned", 795710302], ["Rejected", 795710303]],
  td_severity_options: [["Information", 795710400], ["Warning", 795710401], ["Error", 795710402], ["Security", 795710403]]
};
const optionsets = Object.entries(optionValues).map(([name, values]) =>
  `<optionset Name="${name}" OptionSetType="Picklist" IsCustomOptionSet="0" IsGlobal="0"><OptionSetType>Picklist</OptionSetType><Options>${values.map(([text, value]) => `<option value="${value}"><labels><label description="${text}" languagecode="1033" /></labels></option>`).join("")}</Options></optionset>`
).join("");

const roles = [
  ["td_travel_employee", "Travel Desk Employee", "<EntityPermission entityname=\"td_travelrequest\"><ReadAccessLevel>Basic</ReadAccessLevel><WriteAccessLevel>Basic</WriteAccessLevel><AppendAccessLevel>Basic</AppendAccessLevel><AppendToAccessLevel>Basic</AppendToAccessLevel><CreateAccessLevel>Basic</CreateAccessLevel></EntityPermission>"],
  ["td_travel_manager", "Travel Desk Manager", "<EntityPermission entityname=\"td_travelrequest\"><ReadAccessLevel>Local</ReadAccessLevel><WriteAccessLevel>Local</WriteAccessLevel><AppendToAccessLevel>Local</AppendToAccessLevel></EntityPermission><EntityPermission entityname=\"td_approvalrecord\"><ReadAccessLevel>Local</ReadAccessLevel><WriteAccessLevel>Local</WriteAccessLevel><CreateAccessLevel>Local</CreateAccessLevel></EntityPermission>"],
  ["td_travel_finance", "Travel Desk Finance", "<EntityPermission entityname=\"td_travelrequest\"><ReadAccessLevel>Deep</ReadAccessLevel></EntityPermission><EntityPermission entityname=\"td_approvalrecord\"><ReadAccessLevel>Deep</ReadAccessLevel><WriteAccessLevel>Deep</WriteAccessLevel><CreateAccessLevel>Deep</CreateAccessLevel></EntityPermission>"],
  ["td_travel_admin", "Travel Desk Admin", "<EntityPermission entityname=\"td_travelpolicy\"><ReadAccessLevel>Global</ReadAccessLevel><WriteAccessLevel>Global</WriteAccessLevel><CreateAccessLevel>Global</CreateAccessLevel></EntityPermission>"]
].map(([id, label, permissions], index) => `<Role RoleId="{00000000-0000-0000-0000-00000000000${index + 1}}" Name="${id}"><LocalizedNames><LocalizedName description="${label}" languagecode="1033" /></LocalizedNames><EntityPrivileges>${permissions}</EntityPrivileges></Role>`).join("");

const variables = [
  ["td_SingleApprovalThreshold", "1000.00", "Decimal", "Default threshold; Finance approval required above this amount."],
  ["td_SharePointSiteUrl", "https://tenant.sharepoint.com/sites/travel-desk", "String", "Deployment-specific Travel Desk document library site URL."],
  ["td_ApprovalReminderHours", "24", "Number", "Hours before an approval reminder is sent."],
  ["td_OutlookSenderMailbox", "travel-desk-notifications@example.invalid", "String", "Fictional placeholder replaced during deployment."]
].map(([schema, current, type, description]) =>
  `<environmentvariabledefinition schemaname="${schema}"><displayname>${schema}</displayname><description>${description}</description><type>${type}</type><defaultvalue>${current}</defaultvalue></environmentvariabledefinition>`
).join("");

fs.writeFileSync(path.join(solution, "Other", "Customizations.xml"), `<?xml version="1.0" encoding="utf-8"?>
<ImportExportXml xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Entities />
  <Roles />
  <Workflows />
  <FieldSecurityProfiles />
  <Templates />
  <EntityMaps />
  <EntityRelationships />
  <OrganizationSettings />
  <optionsets />
  <environmentvariabledefinitions>${variables}</environmentvariabledefinitions>
  <connectionreferences>
    <connectionreference connectionreferencelogicalname="td_sharedcommondataserviceforapps" connectorid="/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps" />
    <connectionreference connectionreferencelogicalname="td_sharedapprovals" connectorid="/providers/Microsoft.PowerApps/apis/shared_approvals" />
    <connectionreference connectionreferencelogicalname="td_sharedoffice365users" connectorid="/providers/Microsoft.PowerApps/apis/shared_office365users" />
    <connectionreference connectionreferencelogicalname="td_sharedoffice365" connectorid="/providers/Microsoft.PowerApps/apis/shared_office365" />
    <connectionreference connectionreferencelogicalname="td_sharedsharepointonline" connectorid="/providers/Microsoft.PowerApps/apis/shared_sharepointonline" />
  </connectionreferences>
  <CustomControls />
  <SolutionPluginAssemblies />
  <EntityDataProviders />
  <Languages><Language>1033</Language></Languages>
</ImportExportXml>`);

const components = Object.keys(entities).map(name => `<RootComponent type="1" schemaName="${name}" behavior="0" />`).join("");
fs.writeFileSync(path.join(solution, "Other", "Solution.xml"), `<?xml version="1.0" encoding="utf-8"?>
<ImportExportXml version="9.1.0.643" SolutionPackageVersion="9.1" languagecode="1033" generatedBy="TravelDeskLab" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <SolutionManifest>
    <UniqueName>TravelDeskPowerPlatform</UniqueName>
    <LocalizedNames><LocalizedName description="Travel Desk - Power Platform" languagecode="1033" /></LocalizedNames>
    <Descriptions><Description description="Enterprise travel and expense approval solution using fictional data." languagecode="1033" /></Descriptions>
    <Version>1.0.0.0</Version><Managed>2</Managed>
    <Publisher>
      <UniqueName>TravelDeskLab</UniqueName>
      <LocalizedNames><LocalizedName description="Travel Desk Lab" languagecode="1033" /></LocalizedNames>
      <Descriptions><Description description="Portfolio engineering publisher; fictional data only." languagecode="1033" /></Descriptions>
      <EMailAddress xsi:nil="true" /><SupportingWebsiteUrl xsi:nil="true" />
      <CustomizationPrefix>td</CustomizationPrefix><CustomizationOptionValuePrefix>79571</CustomizationOptionValuePrefix>
      <Addresses />
    </Publisher>
    <RootComponents>${components}<RootComponent type="9" schemaName="td_status_options" behavior="0" /><RootComponent type="9" schemaName="td_category_options" behavior="0" /><RootComponent type="9" schemaName="td_stage_options" behavior="0" /><RootComponent type="9" schemaName="td_decision_options" behavior="0" /><RootComponent type="9" schemaName="td_severity_options" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000001}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000002}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000003}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000004}" behavior="0" /><RootComponent type="29" id="{f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b001}" behavior="0" /><RootComponent type="29" id="{f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b002}" behavior="0" /></RootComponents>
    <MissingDependencies />
  </SolutionManifest>
</ImportExportXml>`);

const flowDirectory = path.join(root, "src", "flows");
fs.mkdirSync(flowDirectory, { recursive: true });
const solutionFlowDirectory = path.join(solution, "Workflows");
const roleDirectory = path.join(solution, "Roles");
const optionSetDirectory = path.join(solution, "OptionSets");
fs.mkdirSync(solutionFlowDirectory, { recursive: true });
fs.mkdirSync(roleDirectory, { recursive: true });
fs.mkdirSync(optionSetDirectory, { recursive: true });
[
  ["td_travel_employee", "Travel Desk Employee", 1],
  ["td_travel_manager", "Travel Desk Manager", 2],
  ["td_travel_finance", "Travel Desk Finance", 3],
  ["td_travel_admin", "Travel Desk Admin", 4]
].forEach(([id, label, number]) => fs.writeFileSync(path.join(roleDirectory, `${id}.xml`),
  `<?xml version="1.0" encoding="utf-8"?>\n<Role id="{00000000-0000-0000-0000-00000000000${number}}" name="${label}" isinherited="1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><IsCustomizable>1</IsCustomizable><RolePrivileges>${[
    ["Read", number === 1 ? "Basic" : number === 2 ? "Local" : "Global", "td_travelrequest"],
    ["Write", number === 1 ? "Basic" : number === 2 ? "Local" : "Global", "td_travelrequest"],
    ["Create", number === 1 ? "Basic" : number === 4 ? "Global" : "None", "td_travelrequest"],
    ["Read", number === 3 ? "Global" : "Basic", "td_approvalrecord"],
    ["Write", number === 3 || number === 2 ? "Global" : "None", "td_approvalrecord"],
    ["Create", number === 3 || number === 2 ? "Global" : "None", "td_approvalrecord"],
    ["Read", number === 4 ? "Global" : "Basic", "td_auditlog"],
    ["Write", number === 4 ? "Global" : "None", "td_travelpolicy"],
    ["Read", "Global", "td_travelpolicy"],
    ["Create", number === 4 ? "Global" : "None", "td_travelpolicy"]
  ].filter(([, level]) => level !== "None").map(([action, level, entity]) => `<RolePrivilege name="prv${action}${entity}" level="${level}" />`).join("")}</RolePrivileges></Role>`));
Object.entries(optionValues).forEach(([name, values]) => fs.writeFileSync(path.join(optionSetDirectory, `${name}.xml`),
  `<?xml version="1.0" encoding="utf-8"?>\n<optionset Name="${name}" localizedName="${name}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><OptionSetType>picklist</OptionSetType><IsGlobal>1</IsGlobal><IntroducedVersion>1.0.0.0</IntroducedVersion><IsCustomizable>1</IsCustomizable><ExternalTypeName></ExternalTypeName><displaynames><displayname description="${name}" languagecode="1033" /></displaynames><options>${values.map(([text, value]) => `<option value="${value}" ExternalValue=""><labels><label description="${text}" languagecode="1033" /></labels><Descriptions><Description description="" languagecode="1033" /></Descriptions></option>`).join("")}</options></optionset>`));
const routeFlow = {
  properties: {
    displayName: "TD - Travel Request Approval Orchestrator",
    state: "Stopped",
    connectionReferences: {
      td_sharedcommondataserviceforapps: { connectionName: "td_sharedcommondataserviceforapps", api: { name: "shared_commondataserviceforapps" }, runtimeSource: "embedded" },
      td_sharedapprovals: { connectionName: "td_sharedapprovals", api: { name: "shared_approvals" }, runtimeSource: "embedded" },
      td_sharedoffice365: { connectionName: "td_sharedoffice365", api: { name: "shared_office365" }, runtimeSource: "embedded" }
    },
    definition: {
      $schema: "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
      contentVersion: "1.0.0.0",
      triggers: {
        When_request_submitted_or_resubmitted: {
          type: "OpenApiConnectionWebhook",
          inputs: { host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "SubscribeWebhookTrigger" }, parameters: { "subscriptionRequest/entityname": "td_travelrequest", "subscriptionRequest/message": 4, "subscriptionRequest/scope": 4, "subscriptionRequest/filteringattributes": "td_status,td_submissionversion", "subscriptionRequest/filterexpression": "td_status eq 795710001" } }
        }
      },
      actions: {
        Scope_Try: {
          type: "Scope",
          actions: {
            Get_request: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "GetItem" }, parameters: { entityName: "td_travelrequests", recordId: "@triggerOutputs()?['body/td_travelrequestid']" } } },
            Guard_idempotency: {
              type: "If",
              expression: { equals: ["@outputs('Get_request')?['body/td_lastflowrunid']", "@workflow()['run']['name']"] },
              actions: {},
              else: { actions: {
                Log_started: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "CreateRecord" }, parameters: { entityName: "td_auditlogs", item: { td_name: "Approval orchestration started", td_action: "FLOW_STARTED", td_correlationid: "@outputs('Get_request')?['body/td_idempotencykey']", td_flowrunid: "@workflow()['run']['name']", td_occurredon: "@utcNow()" } } } },
                Manager_approval: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedapprovals", operationId: "CreateAndWaitForAnApproval" }, parameters: { approvalType: "CustomResponse", title: "Travel request @{outputs('Get_request')?['body/td_name']}", assignedTo: "@outputs('Get_request')?['body/_td_employeeid_value@Microsoft.Dynamics.CRM.lookuplogicalname']", details: "Destination: @{outputs('Get_request')?['body/td_destination']} Amount: @{outputs('Get_request')?['body/td_estimatedamount']}" } } },
                Route_finance_if_required: {
                  type: "If",
                  expression: { or: [{ greater: ["@outputs('Get_request')?['body/td_estimatedamount']", "@parameters('td_SingleApprovalThreshold')"] }, { equals: ["@outputs('Get_request')?['body/td_overbudget']", true] }] },
                  actions: {
                    Finance_approval: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedapprovals", operationId: "CreateAndWaitForAnApproval" }, parameters: { approvalType: "CustomResponse", title: "Finance review: @{outputs('Get_request')?['body/td_name']}", assignedTo: "@parameters('td_OutlookSenderMailbox')" } } }
                  },
                  else: { actions: {} }
                },
                Update_final_status: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "UpdateRecord" }, parameters: { entityName: "td_travelrequests", recordId: "@outputs('Get_request')?['body/td_travelrequestid']", item: { td_status: 795710003, td_lastflowrunid: "@workflow()['run']['name']" } } }, runAfter: { Route_finance_if_required: ["Succeeded"] } },
                Notify_requestor: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedoffice365", operationId: "SendEmailV2" }, parameters: { to: "@parameters('td_OutlookSenderMailbox')", subject: "Travel request @{outputs('Get_request')?['body/td_name']} approved", body: "<p>The request was approved.</p>" } }, runAfter: { Update_final_status: ["Succeeded"] } }
              }}
            }
          }
        },
        Scope_Catch: {
          type: "Scope",
          actions: {
            Create_failure_audit: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "CreateRecord" }, parameters: { entityName: "td_auditlogs", item: { td_name: "Approval orchestration failed", td_action: "FLOW_FAILED", td_flowrunid: "@workflow()['run']['name']", td_newvalue: "@result('Scope_Try')", td_occurredon: "@utcNow()", td_severity: 795710402 } } } },
            Notify_support: { type: "OpenApiConnection", inputs: { host: { connectionName: "td_sharedoffice365", operationId: "SendEmailV2" }, parameters: { to: "@parameters('td_OutlookSenderMailbox')", subject: "Travel Desk workflow failure", body: "<p>Run ID: @{workflow()['run']['name']}</p>" } } }
          },
          runAfter: { Scope_Try: ["Failed", "TimedOut"] }
        }
      }
    }
  }
};
const orchestratorActions = routeFlow.properties.definition.actions.Scope_Try.actions.Guard_idempotency.else.actions;
orchestratorActions.Manager_approval.runAfter = { Log_started: ["Succeeded"] };
const financeRoute = orchestratorActions.Route_finance_if_required;
const finalUpdate = orchestratorActions.Update_final_status;
const successNotice = orchestratorActions.Notify_requestor;
delete finalUpdate.runAfter;
delete orchestratorActions.Route_finance_if_required;
delete orchestratorActions.Update_final_status;
delete orchestratorActions.Notify_requestor;
financeRoute.actions.Finance_decision_gate = {
  type: "If",
  expression: { equals: ["@outputs('Finance_approval')?['body/outcome']", "Approve"] },
  actions: {
    Update_final_status: finalUpdate,
    Notify_requestor: successNotice
  },
  else: {
    actions: {
      Update_finance_rejected_or_returned_status: {
        type: "OpenApiConnection",
        inputs: {
          host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "UpdateRecord" },
          parameters: {
            entityName: "td_travelrequests",
            recordId: "@outputs('Get_request')?['body/td_travelrequestid']",
            item: {
              td_status: "@if(startsWith(first(outputs('Finance_approval')?['body/responses'])?['comments'], 'RETURN:'), 795710004, 795710005)",
              td_returnreason: "@first(outputs('Finance_approval')?['body/responses'])?['comments']",
              td_lastflowrunid: "@workflow()['run']['name']"
            }
          }
        }
      },
      Notify_finance_rejected_or_returned: {
        type: "OpenApiConnection",
        inputs: {
          host: { connectionName: "td_sharedoffice365", operationId: "SendEmailV2" },
          parameters: {
            to: "@parameters('td_OutlookSenderMailbox')",
            subject: "Travel request requires action",
            body: "<p>Finance Rejected or Returned the travel request. The approver comment identifies the next step.</p>"
          }
        },
        runAfter: { Update_finance_rejected_or_returned_status: ["Succeeded"] }
      }
    }
  },
  runAfter: { Finance_approval: ["Succeeded"] }
};
financeRoute.else.actions = {
  Update_final_status: finalUpdate,
  Notify_requestor: successNotice
};
orchestratorActions.Manager_decision_gate = {
  type: "If",
  expression: { equals: ["@outputs('Manager_approval')?['body/outcome']", "Approve"] },
  actions: {
    Route_finance_if_required: financeRoute
  },
  else: {
    actions: {
      Update_rejected_or_returned_status: {
        type: "OpenApiConnection",
        inputs: {
          host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "UpdateRecord" },
          parameters: {
            entityName: "td_travelrequests",
            recordId: "@outputs('Get_request')?['body/td_travelrequestid']",
            item: {
              td_status: "@if(startsWith(first(outputs('Manager_approval')?['body/responses'])?['comments'], 'RETURN:'), 795710004, 795710005)",
              td_returnreason: "@first(outputs('Manager_approval')?['body/responses'])?['comments']"
            }
          }
        }
      },
      Notify_rejected_or_returned: {
        type: "OpenApiConnection",
        inputs: {
          host: { connectionName: "td_sharedoffice365", operationId: "SendEmailV2" },
          parameters: {
            to: "@parameters('td_OutlookSenderMailbox')",
            subject: "Travel request requires action",
            body: "<p>The travel request was Rejected or Returned. The approver comment identifies the next step.</p>"
          }
        },
        runAfter: { Update_rejected_or_returned_status: ["Succeeded"] }
      }
    }
  },
  runAfter: { Manager_approval: ["Succeeded"] }
};
fs.writeFileSync(path.join(flowDirectory, "TD-TravelRequestApproval.definition.json"), JSON.stringify(routeFlow, null, 2));
const reminderFlow = {
  properties: {
    displayName: "TD - Overdue Approval Reminder",
    state: "Stopped",
    connectionReferences: {
      td_sharedcommondataserviceforapps: { connectionName: "td_sharedcommondataserviceforapps", api: { name: "shared_commondataserviceforapps" }, runtimeSource: "embedded" },
      td_sharedoffice365: { connectionName: "td_sharedoffice365", api: { name: "shared_office365" }, runtimeSource: "embedded" }
    },
    definition: {
      triggers: {
        Recurrence: { type: "Recurrence", recurrence: { frequency: "Hour", interval: 12 } }
      },
      actions: {
        List_pending_requests: {
          type: "OpenApiConnection",
          inputs: {
            host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "ListRecords" },
            parameters: {
              entityName: "td_travelrequests",
              "$filter": "(td_status eq 795710001 or td_status eq 795710002) and td_submittedon lt @{addHours(utcNow(), mul(-1, int(parameters('td_ApprovalReminderHours'))))}"
            }
          }
        },
        For_each_pending: {
          type: "Foreach",
          foreach: "@outputs('List_pending_requests')?['body/value']",
          actions: {
            Send_reminder: {
              type: "OpenApiConnection",
              inputs: {
                host: { connectionName: "td_sharedoffice365", operationId: "SendEmailV2" },
                parameters: {
                  to: "@parameters('td_OutlookSenderMailbox')",
                  subject: "Overdue travel approval",
                  body: "@items('For_each_pending')?['td_name'] remains pending."
                }
              }
            },
            Log_reminder: {
              type: "OpenApiConnection",
              inputs: {
                host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "CreateRecord" },
                parameters: {
                  entityName: "td_auditlogs",
                  item: {
                    td_name: "Approval reminder",
                    td_action: "REMINDER_SENT",
                    td_correlationid: "@items('For_each_pending')?['td_idempotencykey']",
                    td_flowrunid: "@workflow()['run']['name']",
                    td_occurredon: "@utcNow()"
                  }
                }
              }
            }
          }
        }
      }
    }
  }
};
fs.writeFileSync(path.join(flowDirectory, "TD-ApprovalReminder.definition.json"), JSON.stringify(reminderFlow, null, 2));

[
  ["TD-TravelRequestApproval", "f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b001", routeFlow],
  ["TD-ApprovalReminder", "f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b002", reminderFlow]
].forEach(([name, id, definition]) => {
  const baseName = `${name}-${id.toUpperCase()}`;
  const jsonName = `${baseName}.json`;
  fs.writeFileSync(path.join(solutionFlowDirectory, jsonName), JSON.stringify(definition, null, 2));
  fs.writeFileSync(path.join(solutionFlowDirectory, `${baseName}.json.data.xml`), `<?xml version="1.0" encoding="utf-8"?>
<Workflow WorkflowId="{${id}}" Name="${name}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <JsonFileName>/Workflows/${jsonName}</JsonFileName>
  <Type>1</Type><Subprocess>0</Subprocess><Category>5</Category><Mode>0</Mode><Scope>4</Scope>
  <OnDemand>0</OnDemand><TriggerOnCreate>0</TriggerOnCreate><TriggerOnDelete>0</TriggerOnDelete>
  <AsyncAutodelete>0</AsyncAutodelete><SyncWorkflowLogOnFailure>0</SyncWorkflowLogOnFailure>
  <StateCode>0</StateCode><StatusCode>1</StatusCode><RunAs>1</RunAs><IsTransacted>1</IsTransacted>
  <IntroducedVersion>1.0.0.0</IntroducedVersion><IsCustomizable>1</IsCustomizable>
  <BusinessProcessType>0</BusinessProcessType><IsCustomProcessingStepAllowedForOtherPublishers>1</IsCustomProcessingStepAllowedForOtherPublishers>
  <ModernFlowType>0</ModernFlowType><PrimaryEntity>none</PrimaryEntity>
  <LocalizedNames><LocalizedName languagecode="1033" description="${name}" /></LocalizedNames>
</Workflow>`);
});

const fx = `// Employee Request screen
With(
  {
    startDate: dteStartDate.SelectedDate,
    endDate: dteEndDate.SelectedDate,
    amount: Value(txtEstimatedAmount.Text)
  },
  If(
    IsBlank(txtDestination.Text) ||
    IsBlank(txtPurpose.Text) ||
    amount <= 0 ||
    startDate > endDate,
    Notify("Complete all fields. Amount must be positive and end date cannot precede start date.", NotificationType.Error),
    Set(varPolicy, First(Filter('Travel Policies', Department.Department = varCurrentEmployee.Department.Department And Active = true)));
    If(amount > varPolicy.'Request Cap',
      Notify("Request exceeds the department policy cap.", NotificationType.Error),
      Patch('Travel Requests', Defaults('Travel Requests'), {
        Employee: varCurrentEmployee,
        Department: varCurrentEmployee.Department,
        Destination: txtDestination.Text,
        'Business Purpose': txtPurpose.Text,
        'Start Date': startDate,
        'End Date': endDate,
        'Estimated Amount': amount,
        'Request Status': 'Request Status (Travel Requests)'.'Pending Manager',
        'Submission Version': 1,
        'Idempotency Key': GUID(),
        'Submitted On': Now()
      });
      Navigate(scrHistory, ScreenTransition.Fade)
    )
  )
);

// Resubmit
Patch('Travel Requests', LookUp('Travel Requests', 'Travel Request' = varSelectedRequest.'Travel Request'), {
  'Request Status': 'Request Status (Travel Requests)'.'Pending Manager',
  'Submission Version': varSelectedRequest.'Submission Version' + 1,
  'Return Reason': Blank(),
  'Idempotency Key': GUID(),
  'Submitted On': Now()
});

// Manager/Finance decision; server flow and Dataverse roles remain authoritative.
Patch('Approval Records', Defaults('Approval Records'), {
  'Travel Request': varSelectedRequest,
  Stage: varApprovalStage,
  Decision: drpDecision.Selected.Value,
  Comment: txtApprovalComment.Text,
  'Approved At': Now(),
  'Approver Object ID': varCurrentEmployee.'Entra Object ID'
});

// Responsive breakpoints
Set(varLayoutColumns, If(App.Width < 640, 1, If(App.Width < 1000, 2, 3)));
Set(varIsMobile, App.Width < 640);
Set(varStatusFill, Switch(varSelectedRequest.'Request Status',
  'Request Status (Travel Requests)'.Approved, RGBA(16,124,65,1),
  'Request Status (Travel Requests)'.Rejected, RGBA(168,0,0,1),
  'Request Status (Travel Requests)'.Returned, RGBA(202,80,16,1),
  RGBA(0,103,184,1)
));`;
const canvasDir = path.join(root, "src", "canvas-app");
fs.mkdirSync(path.join(canvasDir, "Src"), { recursive: true });
fs.writeFileSync(path.join(canvasDir, "PowerFx.fx"), fx);
fs.writeFileSync(path.join(canvasDir, "README.md"), "# Canvas App source\n\nThis directory contains the Power Fx implementation and screen inventory. Connect it to Dataverse, then use the PAC Canvas source format generated by `pac canvas unpack` from the imported app. Platform packaging is blocked until an authenticated developer environment is available.\n");
fs.writeFileSync(path.join(canvasDir, "screens.json"), JSON.stringify({
  app: "Travel Desk",
  responsive: true,
  screens: [
    "scrHome", "scrEmployeeRequest", "scrExpenseItems", "scrHistory", "scrManagerWorkbench",
    "scrFinanceWorkbench", "scrPolicyAdmin", "scrRequestDetail"
  ],
  dataSources: ["td_employees", "td_departments", "td_travelrequests", "td_expenseitems", "td_travelpolicies", "td_approvalrecords", "td_auditlogs"],
  connectionReferences: ["td_sharedcommondataserviceforapps", "td_sharedsharepointonline", "td_sharedoffice365"]
}, null, 2));

const pbi = path.join(root, "src", "power-bi");
fs.mkdirSync(path.join(pbi, "TravelDesk.Report", "definition"), { recursive: true });
fs.mkdirSync(path.join(pbi, "TravelDesk.SemanticModel", "definition", "tables"), { recursive: true });
fs.writeFileSync(path.join(pbi, "TravelDesk.pbip"), `version: 1.0\nartifacts:\n  - report: TravelDesk.Report\n  - semanticModel: TravelDesk.SemanticModel`);
fs.writeFileSync(path.join(pbi, "TravelDesk.Report", "definition.pbir"), JSON.stringify({ version: "4.0", datasetReference: { byPath: { path: "../TravelDesk.SemanticModel" } } }, null, 2));
fs.writeFileSync(path.join(pbi, "TravelDesk.Report", "definition", "report.json"), JSON.stringify({
  version: "1.0", title: "Travel Desk Executive Dashboard", theme: "TravelDesk",
  pages: [{ name: "Executive", visuals: ["Total Travel Expenses", "Budget vs Actual", "Average Approval Time", "Pending Requests", "Department Expense Breakdown", "Policy Compliance Rate", "Monthly Expense Trends"] }]
}, null, 2));
fs.writeFileSync(path.join(pbi, "TravelDesk.SemanticModel", "definition.pbism"), JSON.stringify({ version: "4.0", settings: { mode: "DirectQuery" } }, null, 2));
const dax = `table TravelDeskMetrics
    measure 'Total Travel Expenses' =
        CALCULATE(SUM('td_expenseitem'[td_amount]), 'td_expenseitem'[td_amount] > 0)
    measure 'Budget vs Actual' =
        [Total Travel Expenses] - SUM('td_travelrequest'[td_estimatedamount])
    measure 'Average Approval Time' =
        AVERAGEX('td_approvalrecord', 'td_approvalrecord'[td_durationminutes] / 60)
    measure 'Pending Requests' =
        CALCULATE(COUNTROWS('td_travelrequest'), 'td_travelrequest'[td_status] IN {795710001, 795710002})
    measure 'Department Expense Breakdown' =
        [Total Travel Expenses]
    measure 'Policy Compliance Rate' =
        DIVIDE(
            CALCULATE(COUNTROWS('td_travelrequest'), NOT 'td_travelrequest'[td_overbudget]),
            COUNTROWS('td_travelrequest')
        )
    measure 'Monthly Expense Trend' =
        [Total Travel Expenses]`;
fs.writeFileSync(path.join(pbi, "TravelDesk.SemanticModel", "definition", "tables", "TravelDeskMetrics.tmdl"), dax);

console.log(JSON.stringify({ generatedAt: stamp, solution, tables: Object.keys(entities), status: "generated" }, null, 2));
