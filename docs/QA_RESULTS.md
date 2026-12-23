# Isolated QA results, December 22, 2026

## T8. 两套验收分开计数

微软原版保持 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。独立版完成 15 项业务对应能力和 3 项补充对应能力的本机验证。两套验收互不替代。

### 微软 Power Platform

|编号|范围|状态|依据|
|---|---|---|---|
|1–4|申请、费用、输入、政策与预算|4 PASS|原有真实 Player、Flow、Dataverse 证据|
|5–11|低额、多级、经理、财务、拒绝、退回、重新提交|7 PASS|原有原生审批及历史|
|12|未授权操作|BLOCKED|原租户四独立身份仍缺|
|13–15|防重、审计、恢复和通知|3 PASS|原云端证据，企业邮箱限制单列|
|16|Power BI Desktop|PASS|先前实际刷新|
|17|八屏及移动端|PARTIAL|原版受限页面真实操作未齐|
|18|Solution|PASS|原版导出及解包回读|

### 独立运行模式

下列 PASS 仅限本地替代标准。UI 表示 Edge 独立会话，API 表示回环 HTTP 加 PostgreSQL，恢复使用独立目标数据库。明细日志分别为 ui.log、fresh.log、recovered.log、postrestart.log 和 postcheck.log。

|编号|测试与操作|实际结果|证据与边界|状态|
|---|---|---|---|---|
|1|独立登录后新建、修改、提交|估算由 810 改为 825，v2 结案|UI S125–126、133–136|PASS|
|2|编辑费用、上传下载、跨记录隔离、大量明细|文件字节一致，编辑为 72.50。另一个库通过 501 行共 51.00|UI S127–128 与 API；大批量用 SQL 准备 500 行，非 SharePoint|PASS|
|3|错误费用总额及缺路由提交|拦截且保持草稿|API|PASS|
|4|启停、日期、金额上限、政策并发与预算|同版本一胜一冲突，两次已占用分别为 1900 和 1970 美元，第二笔超预算追加财务|API、UI S137–138|PASS|
|5|等于 500 美元阈值|仅经理，历史一条|API|PASS|
|6|超过阈值|经理后财务，v2 通过|UI S129–134|PASS|
|7|经理处理、查看附件|仅受派经理成功|UI 与 API|PASS|
|8|财务处理|终态与历史可读|UI 与 API|PASS|
|9|分别在两级拒绝|两笔均为 Rejected|API|PASS|
|10|要求调整日期|原申请 Returned|UI|PASS|
|11|改期后再次提交|同一 ID，v2 与旧历史保留|UI S133–134|PASS|
|12|独立登录、跨记录读写、角色撤销和恢复|六会话 API，四会话 UI，员工不能提权，旧会话失效，非指派人不能下载|API 与恢复后管理员操作；本机身份|PASS|
|13|6 个相同键同时提交、并发决策|仅一个任务和一次决策，改载荷冲突|API|PASS|
|14|查看历史和审计|申请、政策、拒绝访问及授权事件可审计|UI S139–140、API|PASS|
|15|站内投递、失败和恢复|员工看到 825 美元 v2 终态。连续 3 次注入失败，人工恢复后两消费者只交付 19 份唯一通知|UI、API；加速测试等待时间，不发外部邮件|PASS|
|16|部门 SQL 与页面核对|6 笔、2580.01 美元估算、51.00 费用、1 超预算、3 待审批、83.33% 预算内|S141，月度趋势与审批耗时，非 PBIX|PASS|
|17|八页两种尺寸、登录、角色导航、交互|16 组合无横向溢出，控件标签初筛通过|S125–140；不等于完整 WCAG 认证或 Player|PASS|
|18|空库安装、打包、恢复和回滚|47 个源文件读回，10 表 775 条记录一致，重启后重新登录|独立源码包和 PostgreSQL 快照，非 Solution|PASS|

实际步骤见 D10.2。计时是浏览器导航加载样本，不是吞吐或生产性能基准。首次其他员工缺经理时服务拒绝，先修复合成初始化顺序。首次数据库恢复因 JavaScript 时间精度降至毫秒导致审计排序差异，改为 PostgreSQL 原生 JSON UTC 微秒输出后重新建库校验。

---

## 本机服务专项

2026-12-23 · 本地 HTTP 后端专项完成。原始 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。未运行云端审批、邮件或四角色 Player。以下旧章节按历史记录保留。 T7 的 12 组接口测试单列，不替代原验收。

---

## 业务服务绑定复核

原始 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。第 17 项仍缺服务绑定后的四页真实验收。本轮仅做只读检查和本地核对。

当前组织与候选服务隔离条件冲突。未执行新的政策变更或受限页面 Player 用例。第 17 项仍须满足 [T6](TESTING_ACCEPTANCE_GUIDE.md) 的实际运行要求。

---

## 最新专项结果 · 2026-12-22 Pacific

**原始 14 PASS、0 PARTIAL、1 BLOCKED（12）。补充 2 PASS、1 PARTIAL（17）。** 下方前次报告按时间保留，以本节和最新业务表为准。

|范围|本地实现及集成|部署和实际运行|仍需满足的条件|
|---|---|---|---|
|第 1 项员工申请|保留创建、编辑、费用、校验和原始提交快照。复用历史原生审批，单独限定两笔|TravelDeskQAResumePair 1.0.0.1。两次经理 Approve 成功。每笔各一条认领、经理历史、原生决策及最终审计，Player 刷新均 Approved v1|合成业务案例通过。通用组织路由和生产发布没有据此通过|
|第 12 项权限|业务主体未变。角色试点未重新授权|同一获准 QA 操作者承担测试决策，未授予业务角色|仍需合法独立主体、最小权限复核及拒绝访问实测|
|政策写入|宿主代码、ETag、审计批次、完整表单已在候选中|现有账号只有 Employee 映射。项目范围内未发现可用委托宿主，活动验证 Flow 无 policy-limits 分支|需业务授权和经批准的服务绑定，不能用环境系统管理权限代替|
|五屏差异|重建可见源码和控件规则，108 个节点、938 项显式属性、16 个服务调用逐项校验|本地 PAC 两轮读回无差异，194 个构建文件校验通过。TravelDeskQA 未绑定，拒绝发布|需要有效连接、Studio 重验及独立 QA 发布。当前 Player 仍用此前已验证版本|
|第 17 项|390×372、390×844、1440×900 共 24 组边界通过|当前 Employee 只看到员工入口。已核实两条真实历史。四个受限页面未按授权角色完成交互|仍需适用业务角色及任务、授权服务、真实移动端、读屏和性能实测|

两条恢复 Flow 均已回查 Draft。原邮件 Flow 未运行，通知意图保持 held。恢复任务 Disabled。未向 GitHub 推送。

**以下是早期检查记录。**

---

## 功能专项结论 · 2026-12-22 Pacific

**原始 13 PASS、1 PARTIAL（1）、1 BLOCKED（12）。补充 2 PASS（16、18）、1 PARTIAL（17）。** 以本节为准，下方较早结果用于复盘。新增通过项仅第 15 项的合成业务场景。Office 365 Outlook 仍未通过。

|项|现状与解除条件|
|---|---|
|1|创建、草稿和提交已有 Player 证据。两行 v1 缺真实审批路由。测试部门仅一条映射身份，角色 Employee。先由获授权的业务管理员核对经理 Lookup、财务对象、部门、启用状态和路由权限，再逐笔查无任务、恢复一次并按具体决策授权处理。旧流程固定其他申请。缺口是任务交接，未追加四身份门槛。|
|12|来宾限制、四身份及角色的额外全局 SharePoint 授权仍待治理。未分配权限。|
|15|原始记录要求 Outlook 集成及通知故障处理，未指定仅限企业连接器。已有故障注入、有限重试、人工和自动恢复，本次增加真实业务快照、持久队列、一次自动跨账号投递、收件原文及重复拦截。仅验收合成业务场景。非每个状态的生产订阅。|
|17|八屏 Studio、24 组静态尺寸、两项警告修复已完成。仍缺受限页真实任务、管理写入、审计数据及 390px Player 交互。|
|政策与原生审批|已有验证流程，写服务、ETag 与审计批次是本地候选。当前 Employee 不等于业务 Administrator，业务 Administrator 也不等于租户管理员。待受审宿主、有效委托连接和业务授权。原七表与新所有权方案不兼容，不能原地覆盖。|

本轮未推送。恢复任务 Disabled，新增 Flow 已核对 Draft，既有政策验证保持启用。未邀请来宾或更改原申请。

**以下为较早版本记录，若与上表冲突，以本次逐项结果为准。**

## Historical delivery verification · before the snapshot worker

The source environment was rechecked. It still showed Suspended. Existing organization reads succeeded. Authoring commands were visible. No write, import, publish or activation was attempted. See [scope and authorization gates](DELIVERY_REVIEW.md). The prior business results remain unchanged.


## Historical business acceptance after the scoped technical revision

Original 12 PASS, 2 PARTIAL (1 and 15), 1 BLOCKED (12). Supplemental 2 PASS (16 and 18), 1 PARTIAL (17). No new live scenarios. See the separate [technical matrix](TECHNICAL_COMPLETENESS.md) for local implementation, integration and deployment limits. The scoped work is frozen for maintenance. Earlier observations follow.

## Independent QA maintenance freeze

The scope is frozen with open acceptance gates. No eligible free independent destination was obtained. No public release or IT contact. See the [environment decision](TRAVEL_DESK_RECOVERY.md) and [new evidence](TESTING_ACCEPTANCE_GUIDE.md).

| Workstream | Local | Cloud | Real result | Remaining gate |
|---|---|---|---|---|
| Employee submission | Guarded eight-screen candidate and handoff tests | Existing validator active | Existing QA employee object ID mapped and read back. Both v1 requests remain pending in Player. Manager unmapped | Authorized native routing |
| Authorization | Assignment and role checks | Existing pilot unassigned | Four excessive SharePoint privileges per role still held | Four licensed identities and effective permission tests |
| Personal Outlook.com web | Durable single-attempt ledger | Operator-assisted | PASS. One Employee send and one Manager receipt. Exact dynamic fields and headers verified. Duplicate claim blocked. | No further dispatch |
| Personal Outlook.com connector | Prior queue test | Draft | Earlier self-delivery only | Cross-account automated dispatch unverified |
| Office 365 Outlook connector | Separate enterprise channel | Draft | REST mailbox limitation | Compatible mailbox and enterprise delivery unverified |
| Policy editing | Scoped read, limits, create, update and post-write verification tests | Validation only | No live edit | Authorized isolated business admin and atomicity proof |
| Mobile | App and eight screens matched PAC readback | Prior app unchanged | Earlier four Employee screens at 390 px | Four restricted pages and new revision in Player |
| Recovery | Separated local key custody, authenticated archives and synthetic transfer passed | No new destination | All 15 corrected audit payloads match live values | Independent custody and live import |

## Earlier Integrated QA follow-up

Original 12 PASS, 2 PARTIAL, 1 BLOCKED. Supplemental 2 PASS, 1 PARTIAL. Integrated QA previously reopened. Integrated Player submitted USD 48.25 and USD 53.15. Both Pending Manager v1. Native handoff pending. One synthetic Outlook.com acceptance and separate duplicate suppression. One Manager self-delivery confirmed. Intended Employee sender mismatch. Office 365 REST limitation and end-to-end delivery path remain open.

Policy 1.0.0.19 active. Personal mail, internal recovery, linked QA and both originals Draft. Scheduled Windows recovery disabled. No role grants, guest invitations, purchases, external publications or approval decisions.

Guest access restricted. No invitations. Four licenses, approved sandbox, SharePoint review and independent authorization tests required. Four Employee pages at 390 CSS px. Manager, Finance, Policy and Audit positive role tests pending. The current legacy request table lacks ownerid. Use the isolated user-owned pilot only after approval. The administrator must confirm license inventory and migration before developer environment deletion.

The initial mail intent import reused a primary name. Restored the earlier synthetic queue fields from backup and read back both IDs before dispatch. Retain modification history. 58 reviewed annotated images locally. Older entries below are historical.


## Current business matrix

The original matrix has **14 PASS, 0 PARTIAL, 1 BLOCKED**. Public main still reflects the previous checkpoint. Runtime identifiers, account details, original captures and tenant-bound exports stay private.

| Scenario | Status | What was verified or remains |
|---|---|---|
| 1 Employee request | PASS | Two Integrated QA Player submissions. Both Approved v1 after individually authorized native manager tasks with unique history and Player readback. Same-account QA scope. |
| 2 Expense details | PASS | Add, edit, reload, parent lookup, native SharePoint receipt upload and validated receipt link, and caller-scoped totals through 501 rows passed. |
| 3 Invalid input | PASS | 15 draft checks plus formal zero-amount denial with no application state, history or approval change. |
| 4 Policy and budget | PASS | Active, disabled and date checks, threshold, cap and over-budget routing, missing department and a live budget race passed in QA. |
| 5 Low-amount request | PASS | One manager stage. Historical QA under one authorized test identity. |
| 6 Multi-stage routing | PASS | Manager then Finance. Same approved identity across stages. |
| 7 Manager decision | PASS | Native decision and manager history confirmed. |
| 8 Finance decision | PASS | Native second-stage decision in QA-A. |
| 9 Rejection | PASS | QA-B manager rejection and QA-C finance rejection. |
| 10 Return | PASS | RETURN prefix and revision on the original record. |
| 11 Resubmission | PASS | Version two completed. Stale version one was refused. |
| 12 Unauthorized operations | BLOCKED | Guest access restricted. No invitations. Four licenses, approved sandbox, SharePoint review and independent authorization tests required. |
| 13 Duplicate triggers | PASS | Two Player sessions, one version, one snapshot, one claim and one Manager history. A later submission was refused. |
| 14 Audit history | PASS | Linked decisions and deferred notifications verified. |
| 15 Recovery and delivery | PASS | Personal Outlook.com automated delivery, scoped recovery, original headers and duplicate suppression verified. Enterprise channel open. |

Supplemental checks are counted separately. **16 PASS** covers the five-table Desktop CSV report, **17 PARTIAL** covers four Employee pages at 390 CSS px with four restricted pages outstanding, and **18 PASS** covers solution export and unpack/repack. A separate eight-page export was created. Import alone did not establish Player readiness. No final release import is claimed.

## Expense evidence

The published QA app limit was 500 rows. The isolated service read 501 expenses totaling USD 632.31, one separate expense of USD 987.65 and an empty parent of USD 0.00. Player text and an independent Dataverse query agreed. No approval was created. The [annotated crop](expense-501-redacted.png) shows the count only. See the [procedure](DEVELOPMENT_GUIDE.md#expense-aggregation-beyond-the-client-limit).

The test uses a separate read-only branch scoped to three specific drafts. It does not establish unrestricted service access, consistent reads during concurrent edits, the limits of the legacy 5,000-row query, automatic refresh after writes, in-app binary upload or independent file permissions.

## Release scope

The three-screen QA app is still deployed. The initial Pages QA solution failed to open. A separate Business QA app saved in Studio was downloaded successfully with eight screens, seven table bindings and a corrected gallery formula. Compact QA fixed short-window clipping and refreshed the server total on save. Employee pages were exercised in Player. After Studio released its lock, Compact QA v3 joined the solution. Its embedded app matched both independent downloads. Conditional writes and pre-dispatch faults ran in an isolated Dataverse web resource. Original flows remain off. Private exports were read back for the policy, isolated QA and low-approval solutions. The earlier Compact baseline was reopened for Integrated QA. Full acceptance and production release remain open. Historical packages contain organizational connection metadata and an expired signed reference. Keep them out of new distributions pending owner review.

## Current acceptance scope

The two-session check used one authorized account. The manager approved once through native Approvals. The protected request finished Approved v1. Three independently recomputed operation keys matched the persisted claim, Manager history and notification intent. The conditional Web API tests used a separate audit-backed test queue. The approval flow still uses connector CreateRecord and does not use the HTTP adapter for its parent update.

The budget test changed a synthetic department from USD 1,500.00 to USD 1,499.99 during a 30-second QA window. The request was refused and the original amount restored. This covers a concurrent change between reads. Cross-request atomic budget reservation, a separate null-budget row and a race after the last read remain outside the evidence. Missing department was the required-data case.

See the [annotated execution sequence](TESTING_ACCEPTANCE_GUIDE.md#formal-submission-and-concurrency).


## Preservation and delivery checkpoint

See the [recovery runbook](TRAVEL_DESK_RECOVERY.md) and [current boundaries](DELIVERY_REVIEW.md). Eleven solutions and six apps read back. Offline restore covers 608 project rows and 609 lookups. Both pending submissions have distinct snapshots and zero corresponding decision records. The personal account sent to itself. The queue label matched, while the amount and decision were literals. No new dispatch or approval. Policy editing has a local candidate and awaits approved live tests. Counts unchanged. Release remains on hold.
