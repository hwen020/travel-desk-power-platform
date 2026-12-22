import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const coreOnly = process.env.PP_CORE_ONLY === "1";
const appOnly = process.env.PP_APP_ONLY === "1";
const rolesOnly = process.env.PP_ROLES_ONLY === "1";
const flowsOnly = process.env.PP_FLOWS_ONLY === "1";
const envOnly = process.env.PP_ENV_ONLY === "1";
const solution = path.join(root, "src", "solution", "src");
const stamp = new Date().toISOString();
const xmlEscape = value => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");
const attr = (name, type, display, extra = "") =>
  `    <attribute PhysicalName="${name}">
      <Type>${type}</Type><Name>${name}</Name><LogicalName>${name}</LogicalName><IsCustomField>${type === "primarykey" ? 0 : 1}</IsCustomField>
      <RequiredLevel>${type === "primarykey" ? "systemrequired" : "none"}</RequiredLevel><DisplayMask>ValidForAdvancedFind|ValidForForm|ValidForGrid</DisplayMask>
      <ImeMode>auto</ImeMode><ValidForUpdateApi>1</ValidForUpdateApi><ValidForReadApi>1</ValidForReadApi><ValidForCreateApi>1</ValidForCreateApi>
      <IsAuditEnabled>${type === "primarykey" ? 0 : 1}</IsAuditEnabled><IsSecured>0</IsSecured><IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable><IsRenameable>1</IsRenameable><CanModifySearchSettings>1</CanModifySearchSettings>
      <CanModifyRequirementLevelSettings>${type === "primarykey" ? 0 : 1}</CanModifyRequirementLevelSettings><CanModifyAdditionalSettings>1</CanModifyAdditionalSettings>
      <SourceType>0</SourceType><IsGlobalFilterEnabled>0</IsGlobalFilterEnabled><IsSortableEnabled>0</IsSortableEnabled>
      <CanModifyGlobalFilterSettings>1</CanModifyGlobalFilterSettings><CanModifyIsSortableSettings>1</CanModifyIsSortableSettings>
      <IsDataSourceSecret>0</IsDataSourceSecret><AutoNumberFormat></AutoNumberFormat><IsSearchable>${type === "primarykey" ? 0 : 1}</IsSearchable>
      <IsFilterable>${type === "primarykey" ? 1 : 0}</IsFilterable><IsRetrievable>1</IsRetrievable><IsLocalizable>0</IsLocalizable>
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

const optionValues = {
  td_status_options_v11: [["Draft", 795710000], ["Pending Manager", 795710001], ["Pending Finance", 795710002], ["Approved", 795710003], ["Returned", 795710004], ["Rejected", 795710005], ["Cancelled", 795710006]],
  td_category_options_v11: [["Air", 795710100], ["Rail", 795710101], ["Hotel", 795710102], ["Ground", 795710103], ["Meals", 795710104], ["Other", 795710105]],
  td_stage_options_v11: [["Manager", 795710200], ["Finance", 795710201]],
  td_decision_options_v11: [["Pending", 795710300], ["Approved", 795710301], ["Returned", 795710302], ["Rejected", 795710303]],
  td_severity_options_v11: [["Information", 795710400], ["Warning", 795710401], ["Error", 795710402], ["Security", 795710403]]
};

function fieldXml([name, type, display, length], entityName) {
  let extra = "";
  if (type === "nvarchar") extra = `<MaxLength>${length || 100}</MaxLength><Format>text</Format>`;
  if (type === "money") extra = "<Precision>2</Precision><PrecisionSource>2</PrecisionSource>";
  if (type === "lookup") extra = '<DisplayMask>ValidForAdvancedFind</DisplayMask>';
  if (type === "bit") {
    extra = `<AppDefaultValue>-1</AppDefaultValue><optionset Name="${entityName}_${name}"><OptionSetType>bit</OptionSetType><IntroducedVersion>1.0.0.0</IntroducedVersion><IsCustomizable>1</IsCustomizable><displaynames><displayname description="${display}" languagecode="1033" /></displaynames><options><option value="0"><labels><label description="No" languagecode="1033" /></labels></option><option value="1"><labels><label description="Yes" languagecode="1033" /></labels></option></options></optionset>`;
  }
  if (type === "picklist") {
    const optionName = `${name}_options_v11`;
    const values = optionValues[optionName] || [];
    extra = `<optionset Name="${optionName}"><OptionSetType>picklist</OptionSetType><IsGlobal>0</IsGlobal><IntroducedVersion>1.0.0.0</IntroducedVersion><IsCustomizable>1</IsCustomizable><displaynames><displayname description="${display}" languagecode="1033" /></displaynames><options>${values.map(([text, value]) => `<option value="${value}"><labels><label description="${text}" languagecode="1033" /></labels><Descriptions><Description description="" languagecode="1033" /></Descriptions></option>`).join("")}</options></optionset>`;
  }
  const xml = attr(name, type, display, extra);
  return name === "td_name"
    ? xml.replace("<DisplayMask>ValidForAdvancedFind|ValidForForm|ValidForGrid</DisplayMask>", "<DisplayMask>PrimaryName|ValidForAdvancedFind|ValidForForm|ValidForGrid|RequiredForForm</DisplayMask>")
      .replace("<RequiredLevel>none</RequiredLevel>", "<RequiredLevel>required</RequiredLevel>")
    : xml;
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
        ${config.fields.map(field => fieldXml(field, name)).join("\n")}
      </attributes>
      <EntitySetName>${name}s</EntitySetName>
      <IsDuplicateCheckSupported>0</IsDuplicateCheckSupported><IsBusinessProcessEnabled>0</IsBusinessProcessEnabled>
      <IsRequiredOffline>0</IsRequiredOffline><IsInteractionCentricEnabled>0</IsInteractionCentricEnabled>
      <IsCollaboration>0</IsCollaboration><AutoRouteToOwnerQueue>0</AutoRouteToOwnerQueue><IsConnectionsEnabled>0</IsConnectionsEnabled>
      <IsDocumentManagementEnabled>0</IsDocumentManagementEnabled><IsOneNoteIntegrationEnabled>0</IsOneNoteIntegrationEnabled>
      <IsKnowledgeManagementEnabled>0</IsKnowledgeManagementEnabled><IsSLAEnabled>0</IsSLAEnabled><IsDocumentRecommendationsEnabled>0</IsDocumentRecommendationsEnabled>
      <IsBPFEntity>0</IsBPFEntity><OwnershipTypeMask>OrgOwned</OwnershipTypeMask><IsAuditEnabled>1</IsAuditEnabled>
      <IsRetrieveAuditEnabled>1</IsRetrieveAuditEnabled><IsRetrieveMultipleAuditEnabled>1</IsRetrieveMultipleAuditEnabled>
      <IsActivity>0</IsActivity><ActivityTypeMask></ActivityTypeMask><IsActivityParty>0</IsActivityParty>
      <IsReplicated>0</IsReplicated><IsReplicationUserFiltered>0</IsReplicationUserFiltered>
      <IsMailMergeEnabled>0</IsMailMergeEnabled><IsVisibleInMobile>1</IsVisibleInMobile><IsVisibleInMobileClient>1</IsVisibleInMobileClient>
      <IsReadOnlyInMobileClient>0</IsReadOnlyInMobileClient><IsOfflineInMobileClient>0</IsOfflineInMobileClient>
      <DaysSinceRecordLastModified>0</DaysSinceRecordLastModified><MobileOfflineFilters></MobileOfflineFilters>
      <IsMapiGridEnabled>1</IsMapiGridEnabled><IsReadingPaneEnabled>1</IsReadingPaneEnabled><IsQuickCreateEnabled>1</IsQuickCreateEnabled>
      <SyncToExternalSearchIndex>0</SyncToExternalSearchIndex><IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable><IsRenameable>1</IsRenameable><IsMappable>1</IsMappable>
      <CanModifyAuditSettings>1</CanModifyAuditSettings><CanModifyMobileVisibility>1</CanModifyMobileVisibility>
      <CanModifyMobileClientVisibility>1</CanModifyMobileClientVisibility><CanModifyMobileClientReadOnly>1</CanModifyMobileClientReadOnly>
      <CanModifyMobileClientOffline>1</CanModifyMobileClientOffline><CanModifyConnectionSettings>1</CanModifyConnectionSettings>
      <CanModifyDuplicateDetectionSettings>1</CanModifyDuplicateDetectionSettings><CanModifyMailMergeSettings>1</CanModifyMailMergeSettings>
      <CanModifyQueueSettings>1</CanModifyQueueSettings><CanCreateAttributes>1</CanCreateAttributes><CanCreateForms>1</CanCreateForms>
      <CanCreateCharts>1</CanCreateCharts><CanCreateViews>1</CanCreateViews><CanModifyAdditionalSettings>1</CanModifyAdditionalSettings>
      <CanEnableSyncToExternalSearchIndex>1</CanEnableSyncToExternalSearchIndex><EnforceStateTransitions>0</EnforceStateTransitions>
    </entity>
  </EntityInfo>
  <RibbonDiffXml /><SavedQueries /><Visualizations /><Forms />
</Entity>`;
  fs.writeFileSync(path.join(dir, "Entity.xml"), xml);
}

const relationshipDefs = [
  ["td_department_employee", "td_employee", "td_department", "td_departmentid"],
  ["td_employee_manager", "td_employee", "td_employee", "td_managerid"],
  ["td_department_policy", "td_travelpolicy", "td_department", "td_departmentid"],
  ["td_employee_travelrequest", "td_travelrequest", "td_employee", "td_employeeid"],
  ["td_travelpolicy_travelrequest", "td_travelrequest", "td_travelpolicy", "td_policyid"],
  ["td_department_travelrequest", "td_travelrequest", "td_department", "td_departmentid"],
  ["td_request_expenseitem", "td_expenseitem", "td_travelrequest", "td_travelrequestid"],
  ["td_request_approval", "td_approvalrecord", "td_travelrequest", "td_travelrequestid"],
  ["td_request_audit", "td_auditlog", "td_travelrequest", "td_travelrequestid"]
];
const relationshipXml = ([name, referencingEntity, referencedEntity, referencingAttribute]) => `  <EntityRelationship Name="${name}">
    <EntityRelationshipType>OneToMany</EntityRelationshipType>
    <IsCustomizable>1</IsCustomizable><IntroducedVersion>1.0.0.0</IntroducedVersion><IsHierarchical>0</IsHierarchical>
    <ReferencingEntityName>${referencingEntity}</ReferencingEntityName><ReferencedEntityName>${referencedEntity}</ReferencedEntityName>
    <CascadeAssign>NoCascade</CascadeAssign><CascadeDelete>RemoveLink</CascadeDelete><CascadeArchive>RemoveLink</CascadeArchive>
    <CascadeReparent>NoCascade</CascadeReparent><CascadeShare>NoCascade</CascadeShare><CascadeUnshare>NoCascade</CascadeUnshare>
    <CascadeRollupView>NoCascade</CascadeRollupView><IsValidForAdvancedFind>1</IsValidForAdvancedFind>
    <ReferencingAttributeName>${referencingAttribute}</ReferencingAttributeName>
    <RelationshipDescription><Descriptions><Description description="" languagecode="1033" /></Descriptions></RelationshipDescription>
    <EntityRelationshipRoles>
      <EntityRelationshipRole><NavPaneDisplayOption>UseCollectionName</NavPaneDisplayOption><NavPaneArea>Details</NavPaneArea><NavPaneOrder>10000</NavPaneOrder><NavigationPropertyName>${referencingAttribute}</NavigationPropertyName><RelationshipRoleType>1</RelationshipRoleType></EntityRelationshipRole>
      <EntityRelationshipRole><NavigationPropertyName>${name}</NavigationPropertyName><RelationshipRoleType>0</RelationshipRoleType></EntityRelationshipRole>
    </EntityRelationshipRoles>
  </EntityRelationship>`;
const relationships = `<?xml version="1.0" encoding="utf-8"?>
<EntityRelationships xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${relationshipDefs.map(relationshipXml).join("\n")}
</EntityRelationships>`;
fs.writeFileSync(path.join(solution, "Other", "Relationships.xml"), relationships);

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
  <CanvasApps />
  <Roles />
  <Workflows />
  <FieldSecurityProfiles />
  <Templates />
  <EntityMaps />
  <EntityRelationships />
  <OrganizationSettings />
  <EnvironmentVariables />
  <optionsets />
  ${flowsOnly || (!coreOnly && !appOnly && !rolesOnly && !envOnly) ? `<connectionreferences>
    <connectionreference connectionreferencelogicalname="td_sharedcommondataserviceforapps">
      <connectionreferencedisplayname>Microsoft Dataverse</connectionreferencedisplayname><connectorid>/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps</connectorid><iscustomizable>1</iscustomizable><statecode>0</statecode><statuscode>1</statuscode>
    </connectionreference>
    <connectionreference connectionreferencelogicalname="td_sharedapprovals">
      <connectionreferencedisplayname>Approvals</connectionreferencedisplayname><connectorid>/providers/Microsoft.PowerApps/apis/shared_approvals</connectorid><iscustomizable>1</iscustomizable><statecode>0</statecode><statuscode>1</statuscode>
    </connectionreference>
    <connectionreference connectionreferencelogicalname="td_sharedoffice365">
      <connectionreferencedisplayname>Office 365 Outlook</connectionreferencedisplayname><connectorid>/providers/Microsoft.PowerApps/apis/shared_office365</connectorid><iscustomizable>1</iscustomizable><statecode>0</statecode><statuscode>1</statuscode>
    </connectionreference>
    <connectionreference connectionreferencelogicalname="td_sharedsharepointonline">
      <connectionreferencedisplayname>SharePoint</connectionreferencedisplayname><connectorid>/providers/Microsoft.PowerApps/apis/shared_sharepointonline</connectorid><iscustomizable>1</iscustomizable><statecode>0</statecode><statuscode>1</statuscode>
    </connectionreference>
  </connectionreferences>` : ""}
  <CustomControls />
  <SolutionPluginAssemblies />
  <EntityDataProviders />
  <Languages><Language>1033</Language></Languages>
</ImportExportXml>`);

const components = Object.keys(entities).map(name => `<RootComponent type="1" schemaName="${name}" behavior="0" />`).join("");
const environmentComponents = [
  `<RootComponent type="380" schemaName="td_SingleApprovalThreshold" behavior="0" />`,
  `<RootComponent type="380" schemaName="td_SharePointSiteUrl" behavior="0" />`,
  `<RootComponent type="380" schemaName="td_ApprovalReminderHours" behavior="0" />`,
  `<RootComponent type="380" schemaName="td_OutlookSenderMailbox" behavior="0" />`,
  `<RootComponent type="381" id="{10000000-0000-0000-0000-000000000001}" behavior="0" />`,
  `<RootComponent type="381" id="{10000000-0000-0000-0000-000000000002}" behavior="0" />`,
  `<RootComponent type="381" id="{10000000-0000-0000-0000-000000000003}" behavior="0" />`,
  `<RootComponent type="381" id="{10000000-0000-0000-0000-000000000004}" behavior="0" />`
].join("");
fs.writeFileSync(path.join(solution, "Other", "Solution.xml"), `<?xml version="1.0" encoding="utf-8"?>
<ImportExportXml version="9.1.0.643" SolutionPackageVersion="9.1" languagecode="1033" generatedBy="TravelDeskLab" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <SolutionManifest>
    <UniqueName>TravelDeskPowerPlatform</UniqueName>
    <LocalizedNames><LocalizedName description="Travel Desk - Power Platform" languagecode="1033" /></LocalizedNames>
    <Descriptions><Description description="Enterprise travel and expense approval solution using fictional data." languagecode="1033" /></Descriptions>
    <Version>1.1.0.0</Version><Managed>2</Managed>
    <Publisher>
      <UniqueName>TravelDeskLab</UniqueName>
      <LocalizedNames><LocalizedName description="Travel Desk Lab" languagecode="1033" /></LocalizedNames>
      <Descriptions><Description description="Portfolio engineering publisher; fictional data only." languagecode="1033" /></Descriptions>
      <EMailAddress xsi:nil="true" /><SupportingWebsiteUrl xsi:nil="true" />
      <CustomizationPrefix>td</CustomizationPrefix><CustomizationOptionValuePrefix>79571</CustomizationOptionValuePrefix>
      <Addresses />
    </Publisher>
    <RootComponents>${components}${envOnly ? environmentComponents : appOnly ? `<RootComponent type="300" schemaName="td_traveldesk_00001" behavior="0" />` : rolesOnly ? `<RootComponent type="20" id="{00000000-0000-0000-0000-000000000001}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000002}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000003}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000004}" behavior="0" />` : flowsOnly ? `<RootComponent type="29" id="{f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b001}" behavior="0" /><RootComponent type="29" id="{f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b002}" behavior="0" />` : coreOnly ? "" : `${environmentComponents}<RootComponent type="20" id="{00000000-0000-0000-0000-000000000001}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000002}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000003}" behavior="0" /><RootComponent type="20" id="{00000000-0000-0000-0000-000000000004}" behavior="0" /><RootComponent type="29" id="{f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b001}" behavior="0" /><RootComponent type="29" id="{f3a4f4c1-d7b2-4f20-b08a-cf4ca5c2b002}" behavior="0" /><RootComponent type="300" schemaName="td_traveldesk_00001" behavior="0" />`}</RootComponents>
    <MissingDependencies />
  </SolutionManifest>
</ImportExportXml>`);

const flowDirectory = path.join(root, "src", "flows");
fs.mkdirSync(flowDirectory, { recursive: true });
const solutionFlowDirectory = path.join(solution, "Workflows");
const roleDirectory = path.join(solution, "Roles");
const optionSetDirectory = path.join(solution, "OptionSets");
const envDirectory = path.join(solution, "EnvironmentVariables");
fs.mkdirSync(solutionFlowDirectory, { recursive: true });
fs.mkdirSync(roleDirectory, { recursive: true });
fs.mkdirSync(optionSetDirectory, { recursive: true });
fs.mkdirSync(envDirectory, { recursive: true });
fs.rmSync(envDirectory, { recursive: true, force: true });
fs.mkdirSync(envDirectory, { recursive: true });
fs.rmSync(path.join(solution, "environmentvariabledefinitions"), { recursive: true, force: true });
for (const existing of fs.readdirSync(optionSetDirectory)) {
  fs.rmSync(path.join(optionSetDirectory, existing), { recursive: true, force: true });
}
[
  ["td_travel_employee", "Travel Desk Employee", 1],
  ["td_travel_manager", "Travel Desk Manager", 2],
  ["td_travel_finance", "Travel Desk Finance", 3],
  ["td_travel_admin", "Travel Desk Admin", 4]
].forEach(([id, label, number]) => fs.writeFileSync(path.join(roleDirectory, `${id}.xml`),
  `<?xml version="1.0" encoding="utf-8"?>\n<Role id="{00000000-0000-0000-0000-00000000000${number}}" name="${label}" isinherited="1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><IsCustomizable>1</IsCustomizable><RolePrivileges>${[
    ["Read", "Global", "td_travelrequest"],
    ["Write", "Global", "td_travelrequest"],
    ["Create", number === 1 || number === 4 ? "Global" : "None", "td_travelrequest"],
    ["Read", "Global", "td_approvalrecord"],
    ["Write", number === 3 || number === 2 ? "Global" : "None", "td_approvalrecord"],
    ["Create", number === 3 || number === 2 ? "Global" : "None", "td_approvalrecord"],
    ["Read", "Global", "td_auditlog"],
    ["Write", number === 4 ? "Global" : "None", "td_travelpolicy"],
    ["Read", "Global", "td_travelpolicy"],
    ["Create", number === 4 ? "Global" : "None", "td_travelpolicy"]
  ].filter(([, level]) => level !== "None").map(([action, level, entity]) => `<RolePrivilege name="prv${action}${entity}" level="${level}" />`).join("")}</RolePrivileges></Role>`));

const environmentVariables = [
  ["td_SingleApprovalThreshold", "Single Approval Threshold", "1000", "100000001", "10000000-0000-0000-0000-000000000001"],
  ["td_SharePointSiteUrl", "SharePoint Site URL", "https://tenant.sharepoint.com/sites/travel-desk", "100000000", "10000000-0000-0000-0000-000000000002"],
  ["td_ApprovalReminderHours", "Approval Reminder Hours", "24", "100000001", "10000000-0000-0000-0000-000000000003"],
  ["td_OutlookSenderMailbox", "Outlook Sender Mailbox", "travel-desk-notifications@example.invalid", "100000000", "10000000-0000-0000-0000-000000000004"]
];
for (const [schema, display, value, type] of environmentVariables) {
  fs.writeFileSync(path.join(envDirectory, `${schema}.xml`), `<?xml version="1.0" encoding="utf-8"?>
<Definition IntroducedVersion="1.0.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <SchemaName>${schema}</SchemaName><IsRequired>0</IsRequired><Type>${type}</Type><DefaultValue>${xmlEscape(value)}</DefaultValue>
  <DisplayName><LocalizedNames><LocalizedName description="${display}" languagecode="1033" /></LocalizedNames></DisplayName>
  <Description><LocalizedNames><LocalizedName description="${display}" languagecode="1033" /></LocalizedNames></Description>
</Definition>`);
}
fs.writeFileSync(path.join(envDirectory, "environment_variable_values.json"), JSON.stringify({
  EnvironmentVariableValues: environmentVariables.map(([schema,, value,, valueId]) => ({
    "EnvironmentVariableDefinition.SchemaName": schema, EnvironmentVariableValueId: valueId, Value: value
  }))
}, null, 2));

const routeFlow = {
  properties: {
    displayName: "TD - Travel Request Approval Orchestrator",
    state: "Stopped",
    connectionReferences: {
      td_sharedcommondataserviceforapps: { connection: { connectionReferenceLogicalName: "td_sharedcommondataserviceforapps" }, api: { name: "shared_commondataserviceforapps" }, runtimeSource: "embedded" },
      td_sharedapprovals: { connection: { connectionReferenceLogicalName: "td_sharedapprovals" }, api: { name: "shared_approvals" }, runtimeSource: "embedded" },
      td_sharedoffice365: { connection: { connectionReferenceLogicalName: "td_sharedoffice365" }, api: { name: "shared_office365" }, runtimeSource: "embedded" }
    },
    definition: {
      $schema: "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
      contentVersion: "1.0.0.0",
      parameters: {
        "$connections": { defaultValue: {}, type: "Object" },
        "$authentication": { defaultValue: {}, type: "SecureObject" },
        "td_SingleApprovalThreshold": { defaultValue: "1000", type: "String" },
        "td_OutlookSenderMailbox": { defaultValue: "travel-desk-notifications@example.invalid", type: "String" }
      },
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
routeFlow.schemaVersion = "1.0.0.0";
const tryActions = routeFlow.properties.definition.actions.Scope_Try.actions;
const orchestratorActions = tryActions.Guard_idempotency.else.actions;
tryActions.Guard_idempotency.runAfter = { Get_request: ["Succeeded"] };
function getApprovalRow(entityName, recordId, predecessor) {
  return {
    type: "OpenApiConnection",
    inputs: {
      host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "GetItem" },
      parameters: { entityName, recordId }
    },
    ...(predecessor ? { runAfter: { [predecessor]: ["Succeeded"] } } : {})
  };
}
function useStandardApproval(action) {
  const { title, assignedTo, details } = action.inputs.parameters;
  action.type = "OpenApiConnectionWebhook";
  action.inputs.host.operationId = "StartAndWaitForAnApproval";
  action.inputs.parameters = {
    approvalType: "Basic",
    "WebhookApprovalCreationInput/title": title,
    "WebhookApprovalCreationInput/assignedTo": assignedTo,
    ...(details ? { "WebhookApprovalCreationInput/details": details } : {}),
    "WebhookApprovalCreationInput/enableReassignment": false
  };
}
orchestratorActions.Get_requestor = getApprovalRow(
  "td_employees", "@outputs('Get_request')?['body/_td_employeeid_value']", "Log_started"
);
orchestratorActions.Get_manager = getApprovalRow(
  "td_employees", "@outputs('Get_requestor')?['body/_td_managerid_value']", "Get_requestor"
);
orchestratorActions.Manager_approval.inputs.parameters.assignedTo = "@outputs('Get_manager')?['body/td_email']";
useStandardApproval(orchestratorActions.Manager_approval);
orchestratorActions.Manager_approval.runAfter = { Get_manager: ["Succeeded"] };
const financeRoute = orchestratorActions.Route_finance_if_required;
financeRoute.actions.Get_department = getApprovalRow(
  "td_departments", "@outputs('Get_request')?['body/_td_departmentid_value']"
);
financeRoute.actions.Set_pending_finance = {
  type: "OpenApiConnection",
  runAfter: { Get_department: ["Succeeded"] },
  inputs: {
    host: { connectionName: "td_sharedcommondataserviceforapps", operationId: "UpdateRecord" },
    parameters: {
      entityName: "td_travelrequests",
      recordId: "@outputs('Get_request')?['body/td_travelrequestid']",
      item: { td_status: 795710002 }
    }
  }
};
financeRoute.actions.Finance_approval.inputs.parameters.assignedTo =
  "@outputs('Get_department')?['body/td_financeapproverobjectid']";
useStandardApproval(financeRoute.actions.Finance_approval);
financeRoute.actions.Finance_approval.runAfter = { Set_pending_finance: ["Succeeded"] };
const finalUpdate = orchestratorActions.Update_final_status;
const successNotice = orchestratorActions.Notify_requestor;
const requestorEmail = "@outputs('Get_requestor')?['body/td_email']";
successNotice.inputs.parameters.to = requestorEmail;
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
            to: requestorEmail,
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
            to: requestorEmail,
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
      td_sharedcommondataserviceforapps: { connection: { connectionReferenceLogicalName: "td_sharedcommondataserviceforapps" }, api: { name: "shared_commondataserviceforapps" }, runtimeSource: "embedded" },
      td_sharedoffice365: { connection: { connectionReferenceLogicalName: "td_sharedoffice365" }, api: { name: "shared_office365" }, runtimeSource: "embedded" }
    },
    definition: {
      triggers: {
        Recurrence: { type: "Recurrence", recurrence: { frequency: "Hour", interval: 12 } }
      },
      parameters: {
        "$connections": { defaultValue: {}, type: "Object" },
        "$authentication": { defaultValue: {}, type: "SecureObject" },
        "td_ApprovalReminderHours": { defaultValue: "24", type: "String" },
        "td_OutlookSenderMailbox": { defaultValue: "travel-desk-notifications@example.invalid", type: "String" }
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
  },
  schemaVersion: "1.0.0.0"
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

if (coreOnly || appOnly || rolesOnly || flowsOnly || envOnly) {
  const staging = path.join(root, "artifacts", "core-source");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.cpSync(solution, staging, { recursive: true });
  if (!rolesOnly) fs.rmSync(path.join(staging, "Roles"), { recursive: true, force: true });
  if (!flowsOnly) fs.rmSync(path.join(staging, "Workflows"), { recursive: true, force: true });
  if (!appOnly) fs.rmSync(path.join(staging, "CanvasApps"), { recursive: true, force: true });
}

console.log(JSON.stringify({ generatedAt: stamp, solution, tables: Object.keys(entities), status: "generated" }, null, 2));
