# Data Model Guide

## M10. 独立数据库模型

desk schema 的 version 表记录版本 2。时间按 UTC 备份，金额用整数美分。以下字段细节以 001.sql 和 002.sql 为准。

|表|键与列|约束和访问|
|---|---|---|
|accounts|id、唯一 login、verifier、role、enabled、role_enabled、dept、manager|随机盐 scrypt，经理自引用。业务管理员只能启停预置非管理员资格|
|sessions|token 摘要、person、expires|8 小时有效，撤销时删除，恢复不迁移|
|departments|id、budget、finance|按出发年复查，同部门写入串行|
|policies|id、dept、rev、data|部门与名称唯一，含金额、阈值、有效期、启用状态|
|trips|id、owner_id、dept、destination、purpose、starts、ends、amount、status、version、rev、snapshot、updated|客户端 rev 等价条件版本，version 仅提交递增。snapshot 保存占用、阈值及财务分支|
|expenses|id、trip、label、amount、receipt|父级授权后按文件请求，凭证为 base64，非公开链接|
|tasks|id、trip、version、stage、assignee、assigned、outcome、note、decided|申请版本阶段唯一，未决且本人受派才能决策|
|audit|id、at、actor、kind、subject、detail|记录申请快照、政策、权限、失败和重试。应用账号不能更新旧审计|
|replay|actor、key、digest、result|主体与键唯一，同键不同载荷拒绝|
|outbox|id、recipient、event、body、state、failures、due|收件人和事件唯一，FOR UPDATE SKIP LOCKED 认领|
|inbox|id、recipient、body、delivered|主键引用 outbox，同事务写入后标记 sent|

审批平均耗时取已有 assigned 和 decided 的批准任务。旧任务缺少创建时间时不补造。总额按已提交申请的当前值汇总，合规率仅指未超预算占比。部门总览为跨年度，年度预算按出发年度分别执行。当前为服务端记录访问控制，未声称数据库 RLS。

---

## M9. 后端持久状态与微软数据边界

|对象|键、字段与约束|写入者及用途|
|---|---|---|
|keys|调用者、角色及幂等键的 SHA-256 索引，digest、correlation、value|服务先保存意图，已知成功重放结果。无键时按规范化请求计算。需要区分两次有意的相同操作时提供独立 Idempotency-Key|
|jobs|key、request、version、stage、principal、environment、etag、approval、phase、attempted、expires、failures、next、outcome、history|服务端轮询，毫秒时间值。环境标识用于上游，读取授权投影时换为 Dataverse 组织标识|
|roles / grants|申请 id、subject、role、previous、etag、status、proof，授权按对象 ID 取值|本人申请，已配置的管理员处理，不支持授予 Administrator，既有环境角色仍须验证|
|enrolled / log|授权进入轮询的申请 ID 列表及时间、事件、键、状态|限单实例私有文件，日志不含访问令牌。需由宿主限制读取和留存时长|
|模拟数据|tables、native、ids、cfg|仅 synthetic。真实模式不将模拟身份加载到机构配置|

角色审核通过使用 td_employee.td_role 的 ETag 条件更新与 QA_ROLE_GRANTED 审计。审批写回把 td_travelrequest.td_status、唯一 td_approvalrecord、QA_NATIVE_DECISION 放入同一批事务。原生任务 ID 与版本记录在 td_comment 及审计。经理通过时复核提交快照金额和财务标记。未新增真实 Dataverse 表。

---

## M8. 业务角色的管理边界

`td_employee.td_role` 为可选文本，最大长度 30。当前应用按工作邮箱查活动员工，候选服务还要匹配 Entra 对象 ID、活动状态、允许名单与业务角色。本次仅查到 Employee。Dataverse System Administrator 是环境权限。Travel Desk Scoped Admin 对员工表仅有基本读取。configure 维护员工标识、部门、经理及部门财务审批人，不授予角色。

未查到已授权的角色管理页面、本人委托或指定管理人。应由获委托的业务数据管理方配置隔离测试员工，由服务负责人核对 cfg.actor 与授权名单，保存授权及撤销记录。当前不能以开发者自批替代该委托。未证实必须由学校全局管理员办理。

---

## M7. 合成角色与真实响应人

|关联|两笔实测值或约束|后续使用|
|---|---|---|
|td_employee.td_role / td_entraidobjectid|Employee 与合法操作者绑定|不可改为 Administrator 以解锁页面|
|td_managerid / td_financeapproverobjectid|均空，保持原状|种子 synthetic 对象不得用于正式路由|
|td_travelrequest.td_status / td_submissionversion|两笔 Approved，版本仍为 1|禁止触发相同提交|
|td_lastflowrunid|每笔对应自己的原生审批运行|连接认领、决定和最终审核|
|td_approvalrecordid / td_approverobjectid|按请求、版本、阶段计算唯一键，响应人来自原生输出|有且仅有一条 Manager Approved|
|QA_NOTIFICATION_QUEUE|确定性键，每笔一条 held|恢复时禁止自动投递|

学校租户管理员负责租户策略。环境访问及 Dataverse System Administrator 负责平台资源。Travel Desk Administrator 依据应用映射和服务端角色决定写政策的资格。三者分开核实。

---

## M6. 属性差集与实测队列

逐表解析历史 Entity.xml 的 LogicalName，与 schema.json 及候选实体逐集合比较。七表都满足恢复字段集合等于候选显式字段集合，且均属于原导出。逐表差额为审批 13、审计 13、部门 16、员工 13、费用 16、政策 18、申请 16。

|属性来源|数量|恢复处理|
|---|---:|---|
|七表共有的创建修改及代理、组织、导入、时间、状态属性|7 × 13 = 91|平台重建。statecode 和 statuscode 不代表业务审批状态|
|四个金额表的 transactioncurrencyid 与 exchangerate|4 × 2 = 8|按 ISO 币种映射目标 Lookup，汇率由目标计算|
|年度预算、费用、酒店上限、申请上限、审批阈值、估算额的 _base|6|不写入换算列|
|显式字段|66|按 M2 类型、必填及关系恢复。合计 171|

本次沿用 td_auditlog，未加实体。td_auditlogid 为确定性 GUID 主键，td_correlationid 指向申请，td_action 区分 QUEUE、HELD、RECHECK、VERIFIED、CLAIM、ACCEPTED、DUPLICATE 等前缀为 QA_SNAPSHOT_ 的事件。td_newvalue 在队列行保存合成正文，其余成功事件引用队列键。td_flowrunid 关联运行。Message-ID 的 SHA-256 只进入保护索引，未写入 Dataverse。队列不是审批任务。

## M1. 从导出文件核对模型

本节逐项解析原环境受保护的 TravelDeskPowerPlatform 非托管导出、恢复字典和本地 TravelDeskScopedQA 的七份 Entity.xml。云端列指历史导出时可见的定义，不能推断当前环境全部系统列。独立安全试点的 td_qasec 前缀属于另一套空表，不合并计数。只有在新环境首次创建时才选择所有权。

|逻辑表|原导出所有权|导出属性|恢复字段|候选所有权|候选显式属性|
|---|---|---:|---:|---|---:|
|td_approvalrecord|OrgOwned|22|9|UserOwned|9|
|td_auditlog|OrgOwned|24|11|UserOwned|11|
|td_department|OrgOwned|21|5|OrgOwned|5|
|td_employee|OrgOwned|20|7|UserOwned|7|
|td_expenseitem|OrgOwned|24|8|UserOwned|8|
|td_travelpolicy|OrgOwned|27|9|OrgOwned|9|
|td_travelrequest|OrgOwned|33|17|UserOwned|17|

原导出共 **171 个表内属性**，其中恢复映射与候选显式字段集合一致，共 **66 个**。余下 105 个是导出额外属性，包括六个本位币金额列。下表逐表列出，重复系统列按所属表分别计数。新候选没有另建通知实体。平台在创建 UserOwned 表时还会生成所有者等列，需要从目标环境重新读取元数据。不能把这些列当成已部署。

## M2. 字段字典与默认值

在 Maker → Solutions → Tables → Columns 先对照显示名和 Name，再设置 Data type 与 Required。systemrequired 是平台必填，required 是业务必填，none 表示元数据未设必填。主键由平台生成 GUID 或受控导入保留原 GUID。未声明表示没有可复用的显式默认值。-1 为导出原始配置，不能据此认定 Boolean 为真或假。金额按交易币读取，_base 由平台维护。列定义以表内逻辑名为键，显示名可能随语言变化。

### td_approvalrecord · Approval Record

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_approvalrecordid|Approval Record|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Approval Number|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_travelrequestid|Travel Request|lookup / lookup|none / none|未声明 / 未声明|td_travelrequest|
|td_stage|Approval Stage|picklist / picklist|none / none|-1 / 未声明|应用列|
|td_decision|Decision|picklist / picklist|none / none|-1 / 未声明|应用列|
|td_approverobjectid|Approver Object ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_approvedat|Approved At|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_comment|Comment|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_durationminutes|Duration Minutes|int / int|none / none|未声明 / 未声明|应用列|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

### td_auditlog · Audit Log

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_auditlogid|Audit Log|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Event Name|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_travelrequestid|Travel Request|lookup / lookup|none / none|未声明 / 未声明|td_travelrequest|
|td_actorobjectid|Actor Object ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_action|Action|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_oldvalue|Old Value|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_newvalue|New Value|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_correlationid|Correlation ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_flowrunid|Flow Run ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_occurredon|Occurred On|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_severity|Severity|picklist / picklist|none / none|-1 / 未声明|应用列|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

### td_department · Department

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_departmentid|Department|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Department Name|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_code|Department Code|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_annualbudget|Annual Travel Budget|money / money|none / none|未声明 / 未声明|应用列|
|td_financeapproverobjectid|Finance Approver Object ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|exchangerate|Exchange Rate|decimal / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|td_annualbudget_base|Annual Travel Budget (Base)|money / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|transactioncurrencyid|Currency|lookup / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

### td_employee · Employee

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_employeeid|Employee|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Employee Name|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_email|Work Email|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_entraidobjectid|Entra Object ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_role|Application Role|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_departmentid|Department|lookup / lookup|none / none|未声明 / 未声明|td_department|
|td_managerid|Manager|lookup / lookup|none / none|未声明 / 未声明|td_employee|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

### td_expenseitem · Expense Item

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_expenseitemid|Expense Item|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Expense Description|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_travelrequestid|Travel Request|lookup / lookup|none / none|未声明 / 未声明|td_travelrequest|
|td_category|Expense Category|picklist / picklist|none / none|-1 / 未声明|应用列|
|td_amount|Amount|money / money|none / none|未声明 / 未声明|应用列|
|td_expensedate|Expense Date|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_receiptreference|Receipt Reference|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_sharepointitemid|SharePoint Item ID|int / int|none / none|未声明 / 未声明|应用列|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|exchangerate|Exchange Rate|decimal / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|td_amount_base|Amount (Base)|money / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|transactioncurrencyid|Currency|lookup / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

### td_travelpolicy · Travel Policy

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_travelpolicyid|Travel Policy|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Policy Name|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_singleapprovalthreshold|Single Approval Threshold|money / money|none / none|未声明 / 未声明|应用列|
|td_requestcap|Request Cap|money / money|none / none|未声明 / 未声明|应用列|
|td_dailyhotelcap|Daily Hotel Cap|money / money|none / none|未声明 / 未声明|应用列|
|td_effectivefrom|Effective From|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_effectiveuntil|Effective Until|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_departmentid|Department|lookup / lookup|none / none|未声明 / 未声明|td_department|
|td_active|Active|bit / bit|none / none|-1 / -1|应用列|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|exchangerate|Exchange Rate|decimal / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|td_dailyhotelcap_base|Daily Hotel Cap (Base)|money / —|none / —|未声明 / —|系统维护|
|td_requestcap_base|Request Cap (Base)|money / —|none / —|未声明 / —|系统维护|
|td_singleapprovalthreshold_base|Single Approval Threshold (Base)|money / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|transactioncurrencyid|Currency|lookup / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

### td_travelrequest · Travel Request

|逻辑名|显示名|导出类型 / 候选类型|必填级别（导出 / 候选）|默认值（导出 / 候选）|生成或关联|
|---|---|---|---|---|---|
|td_travelrequestid|Travel Request|primarykey / primarykey|systemrequired / systemrequired|未声明 / 未声明|PK · GUID|
|td_name|Request Number|nvarchar / nvarchar|required / required|未声明 / 未声明|应用列|
|td_employeeid|Employee|lookup / lookup|none / none|未声明 / 未声明|td_employee|
|td_departmentid|Department|lookup / lookup|none / none|未声明 / 未声明|td_department|
|td_destination|Destination|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_businesspurpose|Business Purpose|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_startdate|Start Date|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_enddate|End Date|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_estimatedamount|Estimated Amount|money / money|none / none|未声明 / 未声明|应用列|
|td_policyid|Policy|lookup / lookup|none / none|未声明 / 未声明|td_travelpolicy|
|td_status|Request Status|picklist / picklist|none / none|-1 / 未声明|应用列|
|td_submissionversion|Submission Version|int / int|none / none|未声明 / 未声明|应用列|
|td_idempotencykey|Idempotency Key|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_overbudget|Over Budget|bit / bit|none / none|-1 / -1|应用列|
|td_returnreason|Return Reason|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|td_submittedon|Submitted On|datetime / datetime|none / none|未声明 / 未声明|应用列|
|td_lastflowrunid|Last Flow Run ID|nvarchar / nvarchar|none / none|未声明 / 未声明|应用列|
|createdby|Created By|lookup / —|none / —|未声明 / —|系统维护|
|createdon|Created On|datetime / —|none / —|未声明 / —|系统维护|
|createdonbehalfby|Created By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|exchangerate|Exchange Rate|decimal / —|none / —|未声明 / —|系统维护|
|importsequencenumber|Import Sequence Number|int / —|none / —|未声明 / —|系统维护|
|modifiedby|Modified By|lookup / —|none / —|未声明 / —|系统维护|
|modifiedon|Modified On|datetime / —|none / —|未声明 / —|系统维护|
|modifiedonbehalfby|Modified By (Delegate)|lookup / —|none / —|未声明 / —|系统维护|
|organizationid|Organization Id|lookup / —|none / —|未声明 / —|系统维护|
|overriddencreatedon|Record Created On|datetime / —|none / —|未声明 / —|系统维护|
|statecode|Status|state / —|systemrequired / —|未声明 / —|系统维护|
|statuscode|Status Reason|status / —|none / —|未声明 / —|系统维护|
|td_estimatedamount_base|Estimated Amount (Base)|money / —|none / —|未声明 / —|系统维护|
|timezoneruleversionnumber|Time Zone Rule Version Number|int / —|none / —|未声明 / —|系统维护|
|transactioncurrencyid|Currency|lookup / —|none / —|未声明 / —|系统维护|
|utcconversiontimezonecode|UTC Conversion Time Zone Code|int / —|none / —|未声明 / —|系统维护|

## M3. 行版本、业务唯一性和安全边界

- 业务状态 td_status 从 795710000 草稿起，依次为经理待办、财务待办、已通过、退回、拒绝、取消。td_submissionversion 由应用显式初始化 0，首次接受为 1。修改后重新提交产生新版本，旧决定不能覆盖新版本。候选 submitDraft 只接受首次草稿，历史退回分支单独验证。
- 请求的 td_idempotencykey 是可读业务标识，不能单靠文本列保证唯一。operationId 使用请求 GUID、版本和操作名生成稳定主键。首版快照占用请求同值 GUID，经理和财务历史使用各自的操作主键。条件创建使用 `If-None-Match: *`。不宣称配置了新的 Dataverse Alternate Key。
- `@odata.etag` 来自响应元数据。更新时原样发送 `If-Match`，412 表示重新读取并比较。不能在用户确认前自动换用新版本。锁定部门行只约束使用同一写入协议的事务。
- 五张 UserOwned 表通过 ownerid 绑定 systemusers 或 teams。员工行属于对应真实账号，业务管理员只通过服务投影读取审计。systemuser 的 azureactivedirectoryobjectid、isdisabled、internalemailaddress、角色关联 roleid 和 transactioncurrencyid 均为平台依赖，未作为自定义字段重复创建。
- td_newvalue 承载紧凑 JSON。key、requestId、version、status、channel、fingerprint 是幂等及快照字段。state 为 pending、unknown、retry、reconcile 或 sent，failures 从 0 起，nextRetry 为 UTC 或空，receipt 保存提供方运行标识，proof 为复核摘要。审批投影还包含 principal、approval、stage、environment、active、expires。不得把这些 JSON 键建成同名表列。td_action、td_oldvalue、td_actorobjectid、td_occurredon、td_correlationid 共同支持回溯。原流程的 td_flowrunid 与本地测试编号分开。
- 恢复时通过 ManyToOneRelationships 查询导航名。员工的经理是同表自关联，先装载上级。申请依赖员工、部门和政策。费用、审批历史和关联审计依赖申请。SharePoint item ID 是外部整数标识，不是 Dataverse Lookup。先重建受限文件，再写新 ID。

下方历史字典保留选择值、长度、精度、显示名、真实错误和权限复核记录。

## Historical engineering record · earlier revisions

Read the dated sections below as checkpoints. The numbered walkthrough above and the two current matrices take precedence for deployment status.

## Final notification reconciliation

The private record connects the request GUID and submission audit primary key to the versioned pending-stage intent, payload digest, Message-ID digest and UTC header times. The SQLite history contains queued, attempted and received in order with exactly one attempted row. The negative test inserted no event. Dataverse contains the pre-existing submission snapshot. The web receipt lives in the protected ledger. Delivery does not advance business status or imply a manager decision.

## Mapping delta and mail custody

The two requests use one QA Employee. An enabled current systemuser matched its existing email and PAC operator ID. Only the employee directory object field changed. Direct readback returned one row with unchanged Employee role and department. Manager and Finance still lack independent principals. The earlier null-object diagnostic below predates this correction. A mapped operator cannot count as four test identities.

The private operator ledger uses a primary key over intent and step. Intent binds request, version and pending stage. The digest binds the generated subject and body. BEGIN IMMEDIATE serializes competing attempts. This SQLite record links to the request and its original Dataverse submission audit. It does not assert a new Dataverse notification event, Flow run or connector delivery.

## Live mapping diagnostics

For the two scoped requests, direct null-filter queries confirmed empty td_employee.td_entraidobjectid, td_employee.td_managerid and td_department.td_financeapproverobjectid. Both requests share the affected mapping. The current decisions do not require Finance. The missing employee identity and manager prevent independent routing. In a new approved environment verify the manager lookup, active status, resource-tenant object IDs and least-privilege assignments independently before a new submission. No identity was inferred from a display name.

The source snapshot keys v, a, t, c, b, u, e, o and f mean draft version, estimate, threshold, cap, budget, committed amount, expense total, over-budget flag and finance-required flag. The old value binds policy ID, start date, inclusive end date and active flag. Treat the audit value as historical text, even if its JSON is malformed.

## Independent target and operation contract

All 66 selected business field names matched the exported XML. The Finance Approver Object ID is on Department. The employee lookup follows Manager to the assigned employee's Entra Object ID. Enforce uniqueness of the resource tenant object ID and reject blank or inactive mappings. The approval service must check an active, unexpired assignment for request, version, stage, principal and environment on every read. Limit list output to ID, status, version and amount. Native Approvals owns decisions.

The exported policy money columns cap at USD 1,000,000,000. The candidate takes integer cents up to 100,000,000,000. The read/limits pair preserves name, dates, active state and hotel cap from a matching version. The create audit now includes the generated policy ID. The old and new audit values each have a 2,000-character maximum. Reject oversized serialized events before deployment and verify transaction rollback.

Use a separate persisted intent for pending-status notices. The authorized webmail attempt was tracked privately outside Dataverse. Never conflate this with the historical personal connector queue or a terminal decision. See [acceptance](TESTING_ACCEPTANCE_GUIDE.md).

Generated from the version-controlled Solution entity XML. These are source definitions; cloud metadata can differ. The seven current tables are organization-owned.

## td_approvalrecord

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_approvalrecordid" | Approval Record | primarykey | systemrequired | Unique GUID |
| "td_name" | Approval Number | nvarchar | required | MaxLength 40, Format text |
| "td_travelrequestid" | Travel Request | lookup | none | Lookup to td_travelrequest |
| "td_stage" | Approval Stage | picklist | none | 795710200 Manager, 795710201 Finance |
| "td_decision" | Decision | picklist | none | 795710300 Pending, 795710301 Approved, 795710302 Returned, 795710303 Rejected |
| "td_approverobjectid" | Approver Object ID | nvarchar | none | MaxLength 100, Format text |
| "td_approvedat" | Approved At | datetime | none | Service decision timestamp |
| "td_comment" | Comment | nvarchar | none | MaxLength 1000, Format text |
| "td_durationminutes" | Duration Minutes | int | none | Whole minutes, validate nonnegative |

## td_auditlog

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_auditlogid" | Audit Log | primarykey | systemrequired | Unique GUID |
| "td_name" | Event Name | nvarchar | required | MaxLength 120, Format text |
| "td_travelrequestid" | Travel Request | lookup | none | Lookup to td_travelrequest |
| "td_actorobjectid" | Actor Object ID | nvarchar | none | MaxLength 100, Format text |
| "td_action" | Action | nvarchar | none | MaxLength 100, Format text |
| "td_oldvalue" | Old Value | nvarchar | none | MaxLength 2000, Format text |
| "td_newvalue" | New Value | nvarchar | none | MaxLength 2000, Format text |
| "td_correlationid" | Correlation ID | nvarchar | none | MaxLength 100, Format text |
| "td_flowrunid" | Flow Run ID | nvarchar | none | MaxLength 100, Format text |
| "td_occurredon" | Occurred On | datetime | none | Persist event time in UTC |
| "td_severity" | Severity | picklist | none | 795710400 Information, 795710401 Warning, 795710402 Error, 795710403 Security |

## td_department

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_departmentid" | Department | primarykey | systemrequired | Unique GUID |
| "td_name" | Department Name | nvarchar | required | MaxLength 100, Format text |
| "td_code" | Department Code | nvarchar | none | MaxLength 20, Format text |
| "td_annualbudget" | Annual Travel Budget | money | none | Precision 2, Check currency before aggregation |
| "td_financeapproverobjectid" | Finance Approver Object ID | nvarchar | none | MaxLength 100, Format text |

## td_employee

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_employeeid" | Employee | primarykey | systemrequired | Unique GUID |
| "td_name" | Employee Name | nvarchar | required | MaxLength 150, Format text |
| "td_email" | Work Email | nvarchar | none | MaxLength 255, Format text |
| "td_entraidobjectid" | Entra Object ID | nvarchar | none | MaxLength 100, Format text |
| "td_role" | Application Role | nvarchar | none | MaxLength 30, Format text |
| "td_departmentid" | Department | lookup | none | Lookup to td_department |
| "td_managerid" | Manager | lookup | none | Lookup to td_employee |

## td_expenseitem

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_expenseitemid" | Expense Item | primarykey | systemrequired | Unique GUID |
| "td_name" | Expense Description | nvarchar | required | MaxLength 200, Format text |
| "td_travelrequestid" | Travel Request | lookup | none | Lookup to td_travelrequest |
| "td_category" | Expense Category | picklist | none | 795710100 Air, 795710101 Rail, 795710102 Hotel, 795710103 Ground, 795710104 Meals, 795710105 Other |
| "td_amount" | Amount | money | none | Precision 2, Check currency before aggregation |
| "td_expensedate" | Expense Date | datetime | none | Expense date required by QA form |
| "td_receiptreference" | Receipt Reference | nvarchar | none | MaxLength 200, Format text |
| "td_sharepointitemid" | SharePoint Item ID | int | none | Positive integer, validate parent and library |

## td_travelpolicy

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_travelpolicyid" | Travel Policy | primarykey | systemrequired | Unique GUID |
| "td_name" | Policy Name | nvarchar | required | MaxLength 120, Format text |
| "td_singleapprovalthreshold" | Single Approval Threshold | money | none | Precision 2, Check currency before aggregation |
| "td_requestcap" | Request Cap | money | none | Precision 2, Check currency before aggregation |
| "td_dailyhotelcap" | Daily Hotel Cap | money | none | Precision 2, Check currency before aggregation |
| "td_effectivefrom" | Effective From | datetime | none | Inclusive policy start |
| "td_effectiveuntil" | Effective Until | datetime | none | Inclusive policy end, blank means open-ended |
| "td_departmentid" | Department | lookup | none | Lookup to td_department |
| "td_active" | Active | bit | none | 0 No, 1 Yes |

## td_travelrequest

| Logical field | Display label | Type | Required | Source constraint or reference |
|---|---|---|---|---|
| "td_travelrequestid" | Travel Request | primarykey | systemrequired | Unique GUID |
| "td_name" | Request Number | nvarchar | required | MaxLength 30, Format text |
| "td_employeeid" | Employee | lookup | none | Lookup to td_employee |
| "td_departmentid" | Department | lookup | none | Lookup to td_department |
| "td_destination" | Destination | nvarchar | none | MaxLength 150, Format text |
| "td_businesspurpose" | Business Purpose | nvarchar | none | MaxLength 500, Format text |
| "td_startdate" | Start Date | datetime | none | Must be on or before end |
| "td_enddate" | End Date | datetime | none | Must be on or after start |
| "td_estimatedamount" | Estimated Amount | money | none | Precision 2, Check currency before aggregation |
| "td_policyid" | Policy Snapshot Source | lookup | none | Lookup to td_travelpolicy |
| "td_status" | Request Status | picklist | none | 795710000 Draft, 795710001 Pending Manager, 795710002 Pending Finance, 795710003 Approved, 795710004 Returned, 795710005 Rejected, 795710006 Cancelled |
| "td_submissionversion" | Submission Version | int | none | Draft 0, increment once per accepted submission |
| "td_idempotencykey" | Idempotency Key | nvarchar | none | MaxLength 100, Format text |
| "td_overbudget" | Over Budget | bit | none | 0 No, 1 Yes |
| "td_returnreason" | Return Reason | nvarchar | none | MaxLength 500, Format text |
| "td_submittedon" | Submitted On | datetime | none | Submission timestamp. Keep blank for a new unsubmitted draft. |
| "td_lastflowrunid" | Last Flow Run ID | nvarchar | none | MaxLength 100, Format text |

## Ownership and access

See [Architecture](ARCHITECTURE.md) for relationships, status transitions and the separate four-identity security migration. Existing QA organization-owned tables cannot establish per-user row isolation. The proposed user/team-owned replacement model is not deployed.

## Durable QA operation records (source candidate)

Reuse the existing `td_auditlog` table for immutable claim and queue intent rows.
The primary key `td_auditlogid` is a Dataverse GUID primary key; insertion by
CreateRecord must enforce duplicate primary-key rejection on the server. The
local generator supplies a deterministic ID for request GUID, version and
operation. The previously deployed policy snapshot already uses a stable ID;
the additional approval claim and notification queue require cloud acceptance.

| Existing field | Candidate use |
|---|---|
| `td_auditlogid` | Unique stable approval claim or notification intent GUID |
| `td_travelrequestid` | Parent request lookup |
| `td_action` | QA_APPROVAL_CLAIM, QA_NOTIFICATION_QUEUE, QA_FLOW_FAILED |
| `td_correlationid` | Request GUID and submission version |
| `td_flowrunid` | Actual winning or failed flow run |
| `td_newvalue` | Compact JSON state, failure count, bounded error and retry time |
| `td_occurredon` | Audit event UTC time |
| `td_severity` | Audit event severity |

`td_approvalrecordid` derives from the request/version/stage. CreateRecord is
used with connector retries disabled. Duplicate create must be reconciled by
reading the existing row and native approval; it must not replace history.
For mutable worker state, `dataverse-conditional.mjs` implements create-only
and ETag-conditional writes using an injected authenticated transport.
`qa-notification-worker.mjs` writes an unknown/in-flight state before sending,
then commits sent or a bounded retry/reconcile state. Both are locally tested.
The separate worker's authenticated service adapter, persistent attempt-event
audit and trigger are not deployed. The manual recovery Flow candidate reads
exact request, claim, outbox and history records for an authorized caller.

Platform references: [Dataverse create-only operations](https://learn.microsoft.com/power-apps/developer/data-platform/use-upsert-insert-update-record)
and [conditional operations](https://learn.microsoft.com/power-apps/developer/data-platform/webapi/perform-conditional-operations-using-web-api).

## Expense read contract and currency

The QA input is `expense-total|<approved parent GUID>`. The flow checks the caller and exact string before querying Travel Requests. The current design accepts synthetic Draft v0 parents only. Child rows must reference the same parent. A successful response contains passed, requestId, count and total. A failed read must invalidate the previous result. Do not save amounts or change a submission version during this read.

| Source column | Purpose | Reject when |
| --- | --- | --- |
| td_employeeid and td_departmentid | Map the draft to its employee and department | Employee is missing or differs from the signed-in mapping |
| td_effectivefrom and td_effectiveuntil | Include policies covering both request dates | No applicable policy or multiple matches on server |
| _transactioncurrencyid_value | Compare expense currency with the parent in the new local candidate | Parent currency is missing or any child differs |
| td_amount | Sum only validated rows | Missing, zero or negative in the local candidate |
| @odata.nextLink and page length | Detect an incomplete query | Another page exists or count reaches 5,000 |

The original branch from 1.0.0.9 uses the first expense currency for comparison and permits zero. The stricter local candidate has no cloud acceptance yet. A missing response after HTTP 401 conveys no count or amount. Never convert it to zero.

## Verified outcomes

The repaired invoker returned count 2 and USD 22.00, then count 1 and USD 5.00. Switching the selected request cleared the prior display. Neither result updates the request. Treat a transport failure, denied scope, and a permitted parent with zero rows as three distinct outcomes. Only the last can legitimately display zero.

The local Power BI package uses 2,403 request rows, 2,771 expenses, 1,905 approvals, eight departments and 1,827 dates. The checked-in model uses a neutral DataRoot. Local preparation copies the report and model before resolving the folder, preserving a path-free shared source. [Dataset preparation](../src/power-bi/DATA_DICTIONARY.md) explains the sample labels.

## QA aggregate in 1.0.0.11

The original branch requests up to 5,000 rows and rejects a full page or continuation. The new branch checks the caller and three allowed draft identifiers, reads parent currency and status, and applies the same parent filter to both expense queries. A TOP 1 lookup detects null or nonpositive amounts. Dataverse groups by transaction currency and returns count of primary keys, minimum amount and sum. Reject continuation, multiple currency groups and a currency mismatch. An empty group set for an authorized parent yields zero. The reads are separate and do not provide a transaction snapshot.

## Identity boundary

All seven project tables are organization-owned. Four imported roles had zero direct users and zero assigned teams at inspection. A global table permission would expose unrelated requests. Before adding principals, migrate sensitive records to a user/team-owned design in isolation. Map employee ownership to the request and children, grant the assigned manager access for that stage and grant finance only the routed records. Separate policy maintenance from approval and restrict audit writes to the service. Test read, update and direct receipt access as each principal, including reassignment and revoked access.

## Persisted keys and independent recovery records

| Operation | Table and uniqueness | Readback |
|---|---|---|
| Submission snapshot | td_auditlog primary ID equals the new request ID for version 1 | One row containing the policy decision and amount |
| Approval claim | td_auditlog primary ID from request, version and approval-claim | One row before the native action |
| Manager history | td_approvalrecord primary ID from request, version and manager-history | One Manager history after approval |
| Finance history | Separate finance-history operation | Candidate key defined. This low route never entered Finance. |
| Notification | td_auditlog primary ID from request, version and notification | One pending intent and a separate deferral event |

These are primary key constraints. There is no newly provisioned alternate key. A resubmission needs a new version-specific snapshot key. Never recycle the first key. Use operationId in scripts/qa-operation-key.mjs to derive the other identifiers. Compare server IDs to the computed values in protected storage.

The rehearsal uses seven fresh audit IDs with one test correlation. The first holds state, failures and nextRetry. Six immutable event rows record interruption, recovery, three failed attempts and the final stop. No test write targets the real queue, the request or its approval history. The browser validates WhoAmI, parent identity, Approved state and version before enabling operations. Organization ownership still prevents treating this application check as record-level authorization.

## Isolated ownership pilot

Run python -B scripts/build-qa-security.py with a new private output directory. Inspect the generated seven entities, relationships and four role files. Check for collisions in the destination and select the intended Developer profile before importing. Keep the pilot disconnected from the live tables.

```powershell
pac solution pack --folder $pilot --zipfile $privateZip --packagetype Unmanaged
pac solution import --path $privateZip
pac solution export --name TravelDeskQASecurityPilot --path $readback
pac solution unpack --zipfile $readback --folder $inspect
```

The exported pilot has user or team ownership for employees, requests, expenses, approvals and audit events. Departments and policies remain organization-owned. All 33 requested privileges on pilot tables matched. The service ignored the unmanaged inheritance flag. Each exported role additionally had Global privileges for CreateSharePointData, ReadSharePointData, ReadSharePointDocument and WriteSharePointData. Both user and team assignment queries returned no rows. Hold assignments until the administrator has reviewed these extra privileges, file permissions and cumulative grants. These privileges alone do not establish access to a file.

In Power Platform admin center → Manage → Environments → select the test environment → Settings → Users + permissions, inspect Users, Teams and Security roles. Use four separately licensed test accounts without inherited administrator access. Record effective rights after each role assignment. In a dedicated multi-user sandbox, use an owner team for immutable decisions and restricted audit rows. Give a manager time-limited read access to the assigned case and its children. Grant Finance the same scope only when routed. Revoke case shares when the stage closes. Restrict direct edits to draft data by server-side validation of status and owner changes. Enforce approval through the authorized service. Mirror grants and revocations in the document library. Verify denied direct record and file URLs with an unrelated employee before any migration. The original organization-owned tables remain unchanged.

## Security acceptance gate

The December 22 export matched seven ownership settings and all 33 requested pilot grants. Each role also contained Global prvCreateSharePointData, prvReadSharePointData, prvReadSharePointDocument and prvWriteSharePointData. No direct or team assignment was returned. The pilot has not been approved for use.

Run the following after an administrator checks the four roles in Power Platform admin center → Manage → Environments → Settings → Users + permissions → Security roles. In a separate disposable test environment remove unneeded document integration privileges from the pilot role copies. Re-export and inspect effective rights, including group teams and default roles. If the platform reintroduces a dependency, keep assignment on hold. Verify SharePoint library inheritance, item-specific grants, sharing links and revocation independently. Never broaden an unrelated role.

```powershell
pac solution export --name TravelDeskQASecurityPilot --path $pilotZip
pac solution unpack --zipfile $pilotZip --folder $pilot
python -B scripts/verify-qa-security.py $pilot "$private/systemuserroles.log" "$private/teamroles.log"
```

Use two separate FetchXML queries with the following join. Replace systemuserroles with teamroles for the second query. Record the signed-in environment in both logs. The script expects the observed PAC English no-results output and holds on a mismatch. It checks the unassigned pilot before controlled testing. Once assignments are approved use a separate positive allowlist and check actual access.

```xml
<fetch><entity name="role"><attribute name="name"/>
<filter><condition attribute="name" operator="begins-with" value="Travel Desk QA Security "/></filter>
<link-entity name="systemuserroles" from="roleid" to="roleid" link-type="inner"/>
</entity></fetch>
```

| Subject | Required server capability | Required denial |
|---|---|---|
| Employee | Read own requests and write own version-zero drafts through a guarded operation | Another owner, stage changes, reassignment and another user's receipt |
| Manager | Read only actively assigned requests and decide through native approval | Unassigned request, Finance action, decision after grant revocation |
| Finance | Read routed request during Finance stage | Manager stage or unassigned request |
| Administrator | Maintain policies with validation and read authorized audit events | Editing immutable events or deciding on behalf of someone else |

A Basic write grant does not enforce a draft-only condition. Before enabling assignments register a synchronous server-side check on create and update, validate the preimage owner and state, allowlist editable columns, enforce the caller's mapping and reject direct state, approval, parent, version and owner changes. Use a separate controlled service operation for transitions. Copy related rows to the new ownership model in parent-first order, validate lookup counts, then reconcile effective access before cutover. Existing apps still use the original tables.

## Durable queue and evidence

The isolated pilot writes append-only td_auditlog records under a fresh correlation. td_auditlogid uniquely identifies the queue, claim, retry, restored prerequisite, internal receipt, completion and duplicate audit. td_flowrunid links the six worker events to the first and second runs. The pending seed is immutable. Resolve its effective state from receipt and completion records. Never treat that test receipt as an Outlook delivery. Persistent external dispatch must retain provider identifiers, operator decisions and reconciliation time separately. Original QA notification intent is unchanged.

## Access contract for implementation review

The local [access contract](../scripts/qa-access-contract.mjs) and [negative fixtures](../tests/qa-access-contract.mjs) exercise four role branches with fabricated inputs. None of these fixtures is a signed-in user. The pilot is deliberately unassigned. Run node --test tests/qa-access-contract.mjs. Never evaluate this function in Canvas as the sole authorization check.

For the server adapter resolve the authenticated principal and environment independently of request input. Fetch the employee, department, active assignment, current decision version, expiry and item ACL under the authorized service scope. Call authorizeCase for direct request reads, expense writes and the native approval handoff. Always validate the specific parent on writes. Pass authorizeReceipt the library allowlist and the current user's item grant obtained from the file service. Do not trust a client-supplied link, owner or role. Deny if the assignment expires, the user is the claimant or the file identity is missing.

For policy changes the server must acquire the department lock, reread the row and compare the observed ETag inside the transaction. Supply a complete department projection and currency values converted to integer minor units. validatePolicyWrite returns VALIDATED for an eligible command. Persist only the allowlisted business fields. Generate primary IDs on the server, keep the identity and department immutable, write a before/after event and commit together. VALIDATED alone does not mean the operation committed. Return the new version or an explicit conflict and require the client to reload before retrying.
## December 22 follow-up | Identity and delivery boundaries

The tenant invitation screen allowed non-admin inviters and any domain. The Guest Inviter role showed zero assignments. Domain eligibility alone gives no Dataverse access. The environment reported `restrictGuestUserAccess = Yes`. No guests were invited, roles assigned or tenant settings changed. The four proposed email addresses are deliberately absent from the public model. Resolve by immutable resource-tenant object ID. The current Canvas email lookup is insufficient for B2B aliases.

For each principal record the invitation redemption, active license, enabled environment user, tenant object ID, department, approved business role, allowed rows and separate receipt-library grants in protected evidence. Check direct and team grants. All four unassigned pilot roles have four extra Global privileges for SharePoint data create, read and write and document read. An administrator must review effective access before use. Keep the business Administrator separate from tenant administration.

Each QA mail run links one correlation ID to unique audit primary keys. The queue name includes the queue GUID because importing a reused primary name merged an older synthetic row. The original queue fields were restored from its private snapshot and both rows read back independently. The intervening modification remains part of the incident history. Prefer conditional create and verify both key and correlation before activation. Distinguish pre-dispatch retry, connector acceptance, recipient receipt, ambiguous-send hold and suppressed duplicate. The mail body contains only synthetic literals. Neither recipient nor connector metadata belongs in the public source.
### Runtime schema distinction

The legacy td_travelrequest table returned a missing attribute error for ownerid. The v19 service checks the server-created timestamp and creator plus the authenticated principal and mapped QA department. Its authorization scope is narrower than all employees, and its checks cannot protect direct table reads. Keep the user-owned pilot and legacy table distinct. Before sharing, migrate to approved user-owned storage, validate the effective user and team grants, and repeat record and file denial tests.


## Recovery inventory and relationships

[Restoration instructions](TRAVEL_DESK_RECOVERY.md) cover the separate 66-field business extraction. The full column, key and relationship definitions reside in the unpacked entity XML. Keep those distinct from the selected business values. Department 3, Employee 4, Travel Policy 2, Travel Request 24, Expense Item 509, Approval Record 11 and Audit Log 55 total 608. The 609 populated lookup edges replayed with foreign keys enabled. Twelve repeated audit names make name-based merge unsafe.

Keep td_lastflowrunid as historical evidence, remap td_financeapproverobjectid to the authorized destination identity, and translate td_sharepointitemid through the receipt manifest. Use GUIDs to retain parent and snapshot relationships. Source and target owners, row versions and system audit metadata cannot be inferred from names. The empty pilot has five user-owned and two organization-owned tables. Recheck effective roles, teams and each of prvCreateSharePointData, prvReadSharePointData, prvReadSharePointDocument and prvWriteSharePointData at Global depth before assigning any role.

## Clean target projection and technical revision

[Technical matrix](TECHNICAL_COMPLETENESS.md) records the local boundary. There are no new columns on the preserved tenant. The clean solution retains td_ logical names on a **fresh** target. Five transactional tables are UserOwned. Department and policy are organization-owned references in a dedicated synthetic scope.

| Principal | Direct table rights in the candidate | Service-only operation |
|---|---|---|
| Employee | Own employee Read and AppendTo, request Create, Read, Append and AppendTo, expense Create, Read, Write and Append, department and policy Read and AppendTo | Validated submission and locked transition |
| Manager | Own employee Read | Current assigned manager projection and native link |
| Finance | Own employee Read | Current assigned finance projection and native link |
| Business Admin | Own employee Read | Scoped policy and route writes, audit projection and guarded recovery |

Assign each employee mapping to its real user. Keep drafts and expenses owned by that employee. Use a dedicated non-interactive Owner Team for protected service records. User roles get no membership there. Prefer no broad record sharing. If an approved Access Team is needed, use a per-request read-only template and expire membership at decision, version change, reassignment or timeout. Evaluate inherited and team rights before sharing. Four extra SharePoint privileges on the previous pilot remain a hold. The new item ACL planner produces item-specific review paths only. Require a fresh restricted library, unique item permissions, a vetted read role, no anonymous links and revocation of previous item grants. Do not apply the plan to an existing shared library.

QA_ROUTE_UPDATE stores the previous mapping and the new employee, manager and department finance identities. The employee and department row versions and the manager row are checked in one change set. QA_SUBMITTED and the v1 snapshot use the request GUID for correlation. Policy writes use the policy GUID and a separately verified audit GUID. QA_NATIVE_ASSIGNMENT is a versioned projection. QA_ASSIGNED and QA_UNASSIGNED retain the transition. QA_RESUME_CLAIM is separate from the authoritative approval claim. An ambiguous handoff remains reserved.

QA_DISPATCH is a mutable queue head, distinct from earlier immutable QA_NOTIFICATION_QUEUE records. A foreign row at the same key stops processing. The pending stage key includes request, version and stage. Terminal outcomes share one operation ID per version. The compact state contains key, requestId, version, status, channel, fingerprint, failures, nextRetry, state and optional receipt or proof. A separate audit insert accompanies each change in the same Dataverse change set. Restrict audit writes to the host. Never store a mailbox token or raw message in the queue. Confirm actual text limits and optimistic concurrency in the target before enabling it.
