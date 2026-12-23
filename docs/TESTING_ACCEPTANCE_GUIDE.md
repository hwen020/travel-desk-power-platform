# Testing & Acceptance Guide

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

## T7. 本机 HTTP 专项

在项目根执行 `node --test backend/test.mjs`。TD_MATRIX 可选指向受保护的 16 行 contract.json。实际运行带清单比对。此次使用合成申请和动态本地端口。12 组均通过，打包后独立解压安装又通过 12 组。二者是同一套测试。

|组|动作、负例与判定|实际证据|
|---|---|---|
|1|提交、路由、恢复、两类收件箱和原生链接、政策、审计。逐控件校验操作和成功响应|16 处、9 命令一致|
|2|缺令牌、签名格式错误、过期、租户及作用域不符、非法请求和越权|401/400/403/413/415/404/405|
|3|8 个并发重放，换载荷并重启|一次提交，冲突 409，重启可读|
|4|本人提权、合法代审及拒绝|越权中止，限测试角色的变更审计可读|
|5–6|丢失创建和写回响应，错误响应人|不重建，历史唯一，三次后挂起，管理员复核|
|7–8|校验 OAuth 请求参数、网关契约、通知关闭|模拟传输通过，未发往微软|
|9–10|经理通过后触发财务，隔离模拟状态|两条阶段历史，伪目标启动失败|
|11–12|相同 ETag 并发、无明确通知关闭配置|只成功一次，网关令牌获取前拦截|

第一次返回零条经理任务。修复环境标识和组织标识混用后得到两条。政策有效期重叠返回 409，保留拦截并增加不重叠日期。证据位于 backend-5c97d10 下 first.log、overlap.log、test.log、readback.log、smoke.json。独立进程的匿名 401 是预期负例。

![S124](evidence/api-tap.png)

---

## T6. 绑定后四页验收条件

本次只读查询与两包调用核对已完成。离线确认占位配置、同源目标、Employee 冒用管理角色和未授权读取均被拒绝。以下未运行。

1. 在已批准目标用获授权经理和财务角色分别打开任务页，核对空态、刷新、唯一任务与原生链接。只打开任务，不提交决策。
2. 业务管理员仅在批准的合成部门创建政策，读回版本，再改金额、阈值、有效期和启用值。双窗口用旧 ETag 保存应失败，刷新后复查。核对政策与审计同一事务，失败不得部分写入。
3. 在审计页核对相关时间、操作和关联键，验证越权请求被拒绝。保留服务与 Player 证据。
4. 每页均须在桌面及 390px Player 复核加载、空态、错误恢复、键盘焦点、可访问名称及性能。离线检查不能替代。

---

## T5. 两笔恢复的验收证据

首次正式提交快照和当前真实批准结果按同一主键、同一 v1 关联。对两组 USD 48.25、53.15 分别核实前态、快照、原生审批、唯一历史和最终 Player。使用同一批准的 QA 主体，未触发财务、未发送邮件。受保护证据位于 merge-5cf19db 的 route.log、audit.log、receipts.log、events.log、closed.log、pair-proof.json、player.log 和 stop.log。S121、S122 仅提供脱敏画面。历史退回和重提仍由原案例证明，本次两笔都没有退回。

本地回归 Node 100、Python 28，基线 17。候选逐节点校验通过，未绑定服务的发布负例按预期拒绝。若要继续第 17 项，按权限进入各自任务，Manager 和 Finance 分别测有任务、无任务及失效打开，政策页测非法日期和旧 ETag，审计页测允许及拒绝读取。在桌面和 390px 检查焦点顺序、读屏描述、错误恢复和 Monitor 中的实际请求，均须留存真实运行证据。

---

## T4. 已授权的连接器实测与重放边界

**原始 13 PASS、1 PARTIAL（1）、1 BLOCKED（12）。补充 2 PASS（16、18）、1 PARTIAL（17）。** 以本节为准，下方较早结果用于复盘。新增通过项仅第 15 项的合成业务场景。Office 365 Outlook 仍未通过。

本次只消费 48.25 的 v1 事件。旧 53.15 仅核验已发送记录。第一轮因字段路径错误写入 HELD，没有 CLAIM。第二轮重新核验、认领并接受一次。Manager 全文件夹搜索在重复轮询前后各命中一条，原文头仅有预期发件人及唯一收件人，无抄送。收到的申请号、金额、阶段和版本与队列正文一致。第三轮出现 DUPLICATE。受保护目录 functional-446dddd 内 receipt.log、verified.json、inbox.eml 及 matches.log 可核查完整链路。S039 及早期自动恢复试验保留原适用范围。未制造发送后黑洞故障，未重测企业邮箱。

静态检查从实际发布包读取八个页面，在 390×372、390×844 和 1440×900 分别计算顶层控件边界。24 组通过。未显式给出的尺寸取包内规则。不能用几何结果证明触屏、读屏、实际响应时间、条件可见性或授权操作。候选包另行拒绝，见技术矩阵。

## T1. 测试准备与证据边界

以下 18 项继承原始验收口径。测试数据列给出复现输入，标注“示例”的数值并非历史运行值。任何新写入都只能在授权隔离环境使用新的合成记录。批准、拒绝、邮件和恢复交接必须单独授权。前后均保存申请 GUID、版本、状态、审批数、业务事件和 Flow Run。公开材料使用场景别名，精确原图和时间由截图矩阵定位。历史 PASS 不自动迁移到 3e428cb 候选。

## T2. 原始业务验收 1–15

|编号、目标|前置条件与数据|具体操作|预期|历史实际与测试类型|证据入口|结论|
|---|---|---|---|---|---|---|
|1 员工申请|员工映射、政策、48.25 和 53.15 USD|创建、保存、提交，核对快照，按 T5 经过原生审批并重载|原主键、唯一历史和最终结果|两行 Approved v1。单身份合成 QA|S121、S122、pair-proof.json|PASS|
|2 费用隔离及总额|空父项、独立 501 行及单行申请|Expense Items 新增、修改、重开，切换父项，独立查询行数和金额|不串单，完整总额|真实 Player、Flow 和 Dataverse。501 行 USD 632.31，另单 987.65，空 0|expense-501、expense-parent-1/2、QA_RESULTS Expense evidence|PASS|
|3 输入拦截|保存的零值草稿、原始快照|检查必填、日期、金额，再在提交入口提交零值|不产生新状态、审批或快照|15 组真实输入及正式零值否决通过|submit-zero、new-required-wide|PASS|
|4 政策预算|独立政策、阈值 1000、上限 5000|切换禁用、有效期外，输入 1000、1000.01、5001，验证预算在提交前改变|边界正确，超预算分流，旧版本拒绝|真实查询、提交拦截和并发预算冲突通过。管理端编辑另列|submit-policy、submit-cap、submit-budget|PASS|
|5 单级审批|低额且预算内，独立 QA|提交后只处理经理任务，查询审批历史和最终状态|只需一次经理决定|真实低额路径成功。与双会话场景区分|受保护步骤 low-approval-run-succeeded|PASS|
|6 多级审批|QA-A，超过单级门槛|先完成经理再处理财务，核对两次顺序|不能提前进入终态|原生两阶段通过，使用同一获准身份|qa-a-manager-recorded、qa-a-finance-recorded|PASS|
|7 经理处理|QA-A，待经理|Received 核实编号，作出已授权决定，查看经理历史及下一阶段|一次决定、一行历史|真实经理决策及分流已记录|qa-a-manager-recorded、qa-a-run-success|PASS|
|8 财务处理|QA-A，待财务|核对经理前置结果，再查看财务任务、响应和终态|合格任务才可完成|真实财务路径通过，独立身份另见 12|qa-a-finance-recorded|PASS|
|9 拒绝|QA-B 和 QA-C 分开|前者经理拒绝，后者经理同意后由财务拒绝，核对无后续任务|各自在对应阶段终止|真实两条拒绝路径通过|qa-b-manager-reject、qa-c-finance-reject|PASS|
|10 退回|允许修订的 v1|选择 Reject，按约定写 RETURN: 及原因，打开原记录|Returned 且可修订|原生响应与原记录修订已核对|return-v1-response、return-revision-same-record-saved|PASS|
|11 重提|同一 Returned 记录|修改原行并重提，对照 GUID、v2 和旧触发结果|仅新版本推进|历史 v2 成功，重放 v1 未推进|return-v2-run-succeeded、stale-v1-replay-guard|PASS|
|12 未授权操作|四个不同真实账号、最小权限、独立文件夹|逐账号测试本人和外部申请、错误阶段、直接 API、凭证 URL 和管理员写入|合法访问成功，越权拒绝，无旁路|真实身份不可用。只有模拟探针和未分配角色，额外全局权限未解除|guest-rule、数据手册角色矩阵、tests/qa-integration.mjs|BLOCKED|
|13 并发与重放|USD 91 草稿，两会话、同版本|在两个 Player 近同时提交，核对快照、认领、经理审批及重试|只有一个获胜者，重放无副作用|真实间隔 472 毫秒，一次原生任务和一条经理历史，另有 204/412 冲突试验|dual-accepted、dual-denied、qa-etag|PASS|
|14 审计完整性|已结案申请及版本|按父项、版本和关联 ID 排序，核对历史与每个决定、失败及延期通知|关联一致，旧历史保留|真实 Dataverse 决策、延期和审计关联通过。受限页面单列|QA_RESULTS 第 14 项，恢复记录中 15 条重新核对值|PASS|
|15 通知与恢复|真实快照、独立连接、单次批准|见 T4，逐轮核对队列和原文|自动投递、恢复、防重|一次认领、一次收件，后续轮询拦截|S039、S118、verified.json|PASS|

## T3. 补充项目 16–18

|编号、目标|前提与数据|操作|预期|实际与类型|证据位置|结论|
|---|---|---|---|---|---|---|
|16 Desktop 一致性|经批准的本地五表 CSV|打开 PBIP，Refresh，检查四条活动关联、月份和金额|金额及维度对账一致|历史真实 Desktop 刷新通过，不包含服务端定时刷新|开发手册 Desktop report repair，scripts/reconcile-desktop.py|PASS|
|17 移动端|桌面及 390 × 372，四个角色|逐页键盘遍历，验证提示、空状态、保存和加载|八屏可用且权限正确|员工四页 Player 已验。受限四页只有本地几何和 PAC 检查|integrated390-submit、integrated-zero、offline-qa|PARTIAL|
|18 可迁移性|授权导出和干净工作目录|导出、解包、重新打包、读回依赖|组件清单和定义一致|历史真实导出及本地往返通过。完整目标恢复未验证|恢复手册 R1–R5、技术矩阵|PASS|

## T4. 分离执行结果

1. 上表记录已发生的业务证据，不重放原操作。查截图时按文件名前缀在图位矩阵定位，查原生 Run 时使用保护目录内同一步骤的索引。
2. 本地自动化使用合成数据、模拟网络和并发入口。不得将 mock 的 accepted 字段当成真实发信，或把模拟用户当成独立身份。
3. PAC 对比、控件属性、链接、角色 XML 和工作流表达式属于静态检查。新候选没有通过独立环境导入、Studio 绑定或 Player 运行。后文保留了准确的回归命令、历史失败与复核方法。

## Historical engineering record · earlier revisions

Read the dated sections below as checkpoints. The numbered walkthrough above and the two current matrices take precedence for deployment status.

## Final cross-account check · 22 December 2026 · PASS for web delivery

[Employee Sent Items](employee-sent-redacted.png) and [Manager body extract](manager-received-redacted.png) show redacted portions of the live session. The private message source confirmed Employee as From, exactly one Manager To, no Cc or Bcc headers, and one Message-ID. Subject and plain text matched the generated request number, USD 53.15, Pending Manager and version 1. Sent at 23:07:49 UTC. The top Received header was 23:07:54 UTC. The later ledger timestamp records verification time.

The exact request lookup returned zero Manager matches before dispatch and one message after dispatch, including a repeat search. The Employee search found one matching message in Sent Items. One attempted event was recorded before the single click. An offline repeat claim was rejected without invoking a transport. The previous quota failure used a different subject. No other mail was sent in this run.

Office 365 Outlook remains unverified because of mailbox REST compatibility. The earlier personal Power Automate connector self-send remains separate. This web test used a local ledger joined to the existing submission audit. No automatic connector dispatch, new cloud queue event, approval or Flow run is claimed. The following readiness notes predate the send.

## Mapping and quota recheck

The [storage settings](quota-rechecked-redacted.png) showed 4.4 GB used out of 5 GB. An older unsaved draft retained its previous error. A separate Outlook tab reused the verified Employee session. The historical personal Power Automate connection still reported Connected without a verified sending address. Do not infer the connector identity from a browser session.

After updating the QA employee once, the [Integrated QA Player history](mapped-history-redacted.png) displayed both pending amounts after navigating Home and returning. The crop shows one row. Both scoped snapshots passed replay with Manager as the sole missing immediate approval identity. Neither decision needs Finance at this stage. No approval or repeat submission was performed.

The [Employee draft](web-preflight-redacted.png) was generated from the current scoped request and matching snapshot. The private intent includes the full request number. Both all-folder searches returned zero matches before drafting. No dispatch or receipt is inferred from a preview.

The Python suite passed 16 checks, including a competing claim, changed payload rejection, and no retry after a hold. Initially Windows kept the SQLite file locked after transaction exit. Explicit connection closure fixed both failures. Connector automation, independent account isolation and policy administration remain separate acceptance gates.

## Live read and offline replay follow-up

Read only the two known requests' linked rows and the affected audit keys. The USD 48.25 snapshot shows USD 220.50 already committed. The USD 53.15 snapshot shows USD 268.75 committed. The USD 48.25 difference reconciles. Both snapshots have zero expenses, a USD 1,500 budget, USD 1,000 threshold and USD 5,000 cap. Neither requires Finance. The offline handoff blocked both and made zero claims. The live Dataverse null checks and local replay are separate evidence. No approval or new send occurred. The Employee mailbox still showed full storage.

The targeted regression passed 37 Node and 13 Python checks. All 15 affected audit values match the live text in the generated 608-row offline payload set. No cloud restore or live policy edit is claimed. Require a fresh one-time authorization after mailbox capability is restored.

## Independent checkpoint · 22 December 2026

[Developer dashboard](sandbox-result-redacted.png) shows the registration outcome. [Storage warning](quota-visible-redacted.png) was recaptured from the original failure dialog. [Manager search](manager-new-search-redacted.png) shows the all-folders exact-subject result after that attempt. These are irreversible crops. Keep addresses and original screenshots private.

The Employee Outlook.com web composer showed the approved sender and one Manager recipient. The amount, stage and version came from the scoped live request with a matching snapshot key. One send attempt encountered the full-storage dialog. No accepted message, no confirmed delivery and no retry. The web test does not validate a new connector binding. The previous personal connector self-send and the original Office 365 REST limitation remain separate.

Recheck only the two authorized request IDs, their audit keys and approval records. Both remain pending at v1 with one snapshot each and zero decision records. Of six project flows only the validator was active. The linked webhook filters a different historical record. Do not resubmit or infer native task existence from the business status.

Local regression passed 32 Node tests and 11 Python checks. PAC pack and unpack preserved the app and eight screen definitions exactly. Keyboard labels, scoped formulas and selected dimensions passed static checks. Desktop and mobile Player acceptance for the new revision, delegation, screen-reader operation, actual network latency and independent authorization are unverified. For each role, run a positive and denied direct-link test, repeat through the API, check focus traversal and readable errors at 390 × 844 and 390 × 667, and record Monitor load times, delegation, row counts and connector failures. Obtain a separate one-time authorization before any future message or decision.

The authoritative original 15 scenarios and supplemental 16–18 are in
[business evidence](QA_RESULTS.md). Current original results are 12 PASS,
2 PARTIAL and 1 BLOCKED. Existing real run and record evidence is in
[QA results](QA_RESULTS.md) and [HANDOFF](DELIVERY_REVIEW.md).

## Earlier test plan and regression coverage

| Priority | Test | Required evidence |
|---|---|---|
| 1 | Expense total | Save invalidation, add/edit refresh, mixed currencies and legacy full-page denial |
| 2 | Policy/input | Existing negative cases reused; missing mapping/budget, whitespace, length and invalid submit, date boundaries; no state/version or native approval change |
| 3 | Concurrent claim | New authorized synthetic request, two sessions, one snapshot and one claim, distinct stage history keys, no duplicate native approval |
| 4 | Recovery | Inject failure before/after claim and history using isolated test; read persisted artifacts, conditional state reconciliation, notification unknown-state handling |
| 5 | Security | Four independently authenticated principals, allowed/denied read/write, cross-row access, stage assignment; separate user/team ownership migration |
| 6 | Remaining pages and supplemental | Actual deployed pages, responsive Player and final integrated solution readback |

## Local regression evidence

`node --test tests/qa-operation-key.mjs` and the targeted version-two definition
case in `tests/linked-qa-definition.mjs` check deterministic IDs, stage separation,
claim dependency and recovery decisions. These exercise local definitions and
decisions. See the December 22 results for separate live collision and conditional update evidence. Delivery and four-account security remain open. Do not mark Matrix PASS from local
test results alone.

## Independent policy fixture cases

Use `tests/qa-policy-matrix.mjs` as the synthetic acceptance oracle. Values are
integer cents: base amount 100000, threshold 100000, cap 500000 and budget
150000. Dates span 2027-01-01 through 2027-01-02. Exactly one active matching
policy is required. Cases include inclusive date/threshold, disabled, absent,
future, expired, above cap, above threshold, over-budget, missing employee,
missing budget, changed budget revision, invalid input, ambiguous policy and
negative aggregate. On every denial, the live test must confirm no submission
version, claim or approval change. A department modified-time recheck is in
the candidate; atomic reservation across separate requests is still pending.

## Recovery steps

1. Verify the exact current request/version and the prior claim and native approval.
2. Read deterministic Manager and Finance history IDs and queue intent.
3. A duplicate key or HTTP 412 requires reconciliation. Do not replace the winner.
4. If a notification might have been sent, keep the row in reconcile state until
   delivery is independently established. Only confirmed pre-send failures may
   retry, with a maximum of three failures and bounded backoff.
5. Use the generated manual reconciliation endpoint with the precise scope and
   an invoker connection. Actual mutation and email integration require the
   approved authenticated transport and real cloud tests.

## Repeatable checks for the eight pages

Run `node --test tests/canvas-pages.mjs` for reachability, decision write restrictions, parent refresh, and lookup bindings. For Player, record app version, account role, viewport and result at 390 px and desktop width for every row.

| Screen | Action | Expected evidence |
| --- | --- | --- |
| Employee Dashboard | Open as each mapped role and an unmapped account | Only the relevant workbench or administrator entries appear |
| New Travel Request | Enter spaces, fractional cents, reversed dates and a valid request | Invalid inputs write nothing. The valid request has a unique Draft v0 identity |
| Request History | Switch between employees and select a request | Selected parent belongs to the active employee |
| Expense Items | Open a draft then change its status in an isolated fixture | Saves stop on the stale draft. No stale amount survives failure |
| Manager Approval | Compare the pending list with native assignments | Only authorized decisions reach native approval history |
| Finance Approval | Check a low and a high route | Low never reaches Finance. Check the high transition and history |
| Policy Administration | Open with administrator and employee identities | Verify cap and threshold, then independently test denied table access |
| Audit History | Check ordering and match the flow correlation | Confirm event timestamps and reject unauthorized reads |

For the QA total use the existing two parents and independently compare 2 rows / USD 22 and 1 row / USD 5. For new isolated fixtures cover 4,999 and 5,000 rows, a continuation link, missing currency and a currency mismatch. Require explicit denial at the cap even without a continuation link. A green wrapper run alone is insufficient. Capture the parent action, list result and displayed response separately.

## December 21 result

The two existing parent reads passed after the active flow kept the caller-provided Dataverse connection. The displayed totals were USD 22.00 (two) and USD 5.00 (one). Switching parent invalidated the previous total. See the [annotated Player evidence](DEVELOPMENT_GUIDE.md#successful-repair-after-activation). Keep write invalidation, continuation and 5,000-row boundary open. Do not replay these two positive calls as a substitute for a boundary test.

Use `node --test tests/powerbi-data.mjs` to check the local model's five CSV inputs, unique keys, scope labels and relationships. Use `node scripts/prepare-powerbi.mjs` for an isolated local project. Desktop CSV refresh passed. Service publication remains outside that evidence.

## Additional live checks

[QA results](QA_RESULTS.md) records the three independent parent reads. Reconcile 500 × 1.25 + 7.31 = 632.31, a separate 987.65 and zero. Compare each response to the selected ID, verify no approval and preserve the action failure if the response is missing. Four Python tests cover local branch construction. Desktop reconciliation uses the runtime query outputs described in the [dictionary](../src/power-bi/DATA_DICTIONARY.md#desktop-checkpoint).

For the formal submit cases snapshot request status, version, claim, budget revision, approvals and history. Use fresh isolated fixtures for disabled and expired policies, overlapping policies, the exact effective dates, cap and one cent over, exact threshold and one cent over, budget exhaustion, stale revision and invalid fields. Require unchanged business state on denial. Over-budget routing requires Finance when otherwise eligible. Before any successful submit verify that native routing is restricted to the authorized QA identity.

## Formal submission and concurrency

Use the QA Player under Power Apps → Apps. Load the employee request gallery and select by the complete synthetic request number. Compare the Editing label with that number before invoking Submit saved QA draft. A previous result may remain on screen for several seconds. Match each result to its own flow start time, selection and final response. Capture the settled result. A transient screenshot for the missing-department case showed the previous result, so the final capture was explicitly marked retrospective.

| S054 → 正式提交时零金额被拒绝 |
|---|
| ![Zero amount blocked](submit-zero-redacted.png) |

| S053 → 没有唯一有效政策 |
|---|
| ![No applicable policy](submit-policy-redacted.png) |

| S052 → 超限条件被拒绝，提示涵盖多种原因 |
|---|
| ![Above the cap](submit-cap-redacted.png) |

| S051 → 预算版本变化后的提交拦截 |
|---|
| ![Concurrent budget change](submit-budget-redacted.png) |

The four images show actual Player messages. Captions describe the private fixture and independent checks. Missing department produced the same general invalid-draft message as zero. The cap error lists several causes. Distinguish it by checking that the other fields were valid and the cap alone was exceeded. Compare both scoped FetchXML snapshots before the positive case. Six requests remained Draft v0, and no approval or audit existed.

For concurrency use the same new, eligible USD 91 request in two loaded sessions. Require the native trigger to match only that ID, name, Pending Manager status and version 1. Both runs started in the same second. The measured interval between Player invocations was 472 ms. The service returned one success and one failure. Submit the failed caller again before the manager responds. It must reject the stale draft.

| S013 → 第二会话收到拒绝，必须刷新 |
|---|
| ![Losing submitter](dual-denied-redacted.png) |

| S012 → 并发请求中的获胜会话 |
|---|
| ![Winning submitter](dual-accepted-redacted.png) |

Open Power Automate → Approvals → Received. Match the synthetic number, ID and version to the pending record. With specific authorization, confirm one Approve response. Match exactly one snapshot, approval claim, manager decision, manager history and pending notification. Verify deterministic IDs from qa-operation-key.mjs. A successful parent run can contain an inner denial.

| S037 → 条件创建及 ETag 冲突证据 |
|---|
| ![Conditional create and ETag conflicts](qa-etag-redacted.png) |

| S039 → 失败重试达到上限后停止 |
|---|
| ![Dataverse bounded retry and stop evidence](qa-retry-redacted.png) |

## December 22 evidence and remaining acceptance

The local runbook covers a later QA iteration than [the authorized source commit](https://github.com/hwen020/travel-desk-power-platform/commit/08b19714d996718b6b40feedea3b2998159b2ade). [GitHub Actions 51130705199](https://github.com/hwen020/travel-desk-power-platform/actions/runs/51130705199) passed for that exact SHA. It did not run the later local scripts.

### Employee Player

Measure the application document, excluding Edge chrome and the Power Apps shell. The 846 × 807 physical pixel rectangle at 119 DPI and 175% page zoom yields round(846 × 96 / 119 / 1.75) = 390 CSS pixels and about 372 CSS pixels high. This is a real Edge Player window. It does not establish touch, native phone or soft-keyboard behavior. Record app name, version, the page group, visible bounds and the action result. Restore the original zoom and size after testing.

| Page | Action and actual evidence | Remaining requirement |
|---|---|---|
| Employee Dashboard | [Desktop](dashboard-wide-redacted.png) and [390 px](compact-employeedashboard-redacted.png) show New Travel Request and Request History. Four restricted entries hidden. | An independent employee and direct access denial |
| New Travel Request | [Required input](new-required-wide-redacted.png), [USD 73.24 desktop input](draft-qa-input-redacted.png), [initial short form](compact-newtravelrequest-redacted.png), [corrected defaults](v3-short-date-redacted.png) and [USD 62.35 mobile form](v3-newtravelrequest-redacted.png). The latter produced one 30-character request number, Draft v0. | Test an independent identity and an integrated authorized submit action |
| Request History | [First draft selection](compact-history-draft-redacted.png) and [second draft](mobile-history-redacted.png) opened their own expense pages. | Confirm direct denial for a different employee |
| Expense Items | [Edited row](compact-total-redacted.png) and [USD 8.42 aggregate](business-total-redacted.png). A separate parent moved from [zero](mobile-empty-redacted.png) to [one save](v3-expenseitems-redacted.png), [a USD 2.35 row](v3-aggregate-redacted.png) and [a matching total](v3-total-amount-redacted.png). Both matched independent Dataverse reads. | Verify authorization under the new ownership model |
| Manager Approval | Hidden from Employee. Download contains a role check and a link to native approvals. | Use the assigned Manager. Require only scoped rows and one native history. Test revoked access. |
| Finance Approval | Hidden from Employee. Download contains a stage filter. | Use Finance after routing. Refuse early and unrelated access. |
| Policy Management | Hidden from Employee. PolicyAdministration is a read-only gallery. | Authorize the administrator, implement and test the validated policy editor below. |
| Audit History | Hidden from Employee. Download contains a restricted gallery. | Reconcile events as administrator and deny edit, delete and unrelated reads. |

The [live release column](compact-live-redacted.png) comes from the first Compact release. After later edits, verify the [formula panel](v3-case-fix-redacted.png), download the native app and use the Player refresh banner. The initial default Text input strings were cleared. A 36-character number conflicted with the 30-character source definition. The repaired format uses 12 prefix characters and 18 generated characters. Uppercase date tokens were rendered literally. The final lowercase format was confirmed by downloaded formulas and actual Player values. The earlier [gallery correction](studio-formulas-redacted.png) addressed 22 cascading formula errors.

### Restricted roles and missing operations

Use the admin center workflow and role gate in [the data model guide](DATA_MODEL_GUIDE.md#security-acceptance-gate). In a shared licensed sandbox map four separate test principals to unique employee records. Keep a second owner fixture for negative tests. Record the effective role grants and document library access for each. Use isolated browser profiles. For each page run the desktop and 390 px checks with a permitted user, then open the copied deep link under a denied identity and repeat directly through the service. Require no unauthorized data and no side effect. Do not grant System Administrator to simplify this test.

Before implementing writes, move record filtering and transitions behind a server operation. The workbench galleries currently filter stage and role, which cannot establish case assignment. Resolve caller identity server-side and require an active assignment for that exact stage and request. Navigate to the matching authorized native approval. Verify the responder, correlation and version again before recording a decision. Never Patch an approval status from Canvas.

For a policy editor add department, inclusive effective dates, threshold, caps, currency and enabled fields. Fetch the existing ETag. Validate the administrator and department scope on the server. Reject overlapping enabled windows, inverted dates, missing currency, negative amounts and threshold greater than cap. Use a transaction and a versioned row to serialize overlapping edits per department. Reject stale writes, audit before and after, then reload. Require two concurrent edits to produce one success and one conflict. This editor is pending.

For integrated submission, bind a separate authenticated endpoint and return a request ID and version. Reject an unknown caller, a foreign owner, stale version or a closed request. Check all required fields, recompute the policy, expense total and remaining budget, then reserve budget and claim the version atomically. Use the same operation key for a retry. Show success only on a matching committed result. The retained QA total endpoint is read-only. Do not reuse earlier completed fixtures.

### Recovery evidence and mailbox test

The [initial event pilot](worker-trigger-redacted.png) was active but showed no run for the migration insert. The replacement scheduled worker produced seven events. The first successful run took 61 seconds. The next took two seconds and recorded duplicate suppression. Require one internal receipt, one completion and one duplicate audit. The worker and the older linked approval flow were then switched off. Verify state in the exported Workflow XML. The initial screenshot of the scheduled runs had browser overlays. It is unsuitable for publication. Retain the protected PAC ledger and exported definition.

The Office 365 connection was Connected. The earlier mailbox capability test reported REST incompatibility. No compatible replacement or addressed delivery has been verified. An Exchange administrator should check the test account under Exchange admin center → Recipients → Mailboxes, confirm Exchange Online licensing, and authorize a controlled sender and recipient. In Power Automate → Connections revalidate Office 365 Outlook. Use a separate QA solution connection reference. Probe mailbox support without listing user messages. With explicit authorization send one synthetic message using Send an email (V2), automatic retries disabled, and an opaque correlation in the subject. Match the provider trace, received copy and internal event. Replay the same queue key. Require one delivery and a suppression record. On timeout, reconcile with the sender and recipient before permitting any retry. No external delivery was attempted here.

### Historical capture review

[Condition failure](low-approval-invalid-json-redacted.png), [edited draft](return-revision-same-record-saved-redacted.png), [successful revision run](return-v2-run-succeeded-redacted.png), [stale version guard](stale-v1-replay-guard-redacted.png), [library ID heading](sharepoint-native-item-id-redacted.png) and [invalid input](sharepoint-invalid-item-rejected-redacted.png) were extracted from original frames. The library heading and invalid input do not prove linkage or rejection. The earlier return frame shows an empty inbox, and the listed low-amount response lacks an image. The upload and link frames do not independently prove an association after removing identifiers. Preserve those gaps. Never substitute a later screenshot for the original event.

Publication still needs authorized positive and negative role views, a usable policy editor, successful solution membership, a clear recovery-history crop and a controlled mailbox delivery trace. The number of PNG files is not a completion criterion.

### Publication and retirement

[Version 3](final-live-version-redacted.png) was the Live version before solution conversion. The [Manage access count](compact-owner-redacted.png) showed one principal, verified as the owner, and zero pending invitations. No sharing change was made. [Scheduled recovery off](worker-off-redacted.png) and [linked approval off](linked-off-redacted.png) document the two retirement actions. The protected solution exports showed StateCode 0 for each. The read-only service retained StateCode 1.

## December 22 solution conversion check

After Studio released the lock, refresh Objects before interpreting an empty list. Confirm one Canvas root in the exported manifest, compare the embedded app with downloads before and after conversion, then run the screen and table comparison. All three app hashes matched. In the existing Employee session, reopen Request History, select the USD 62.35 draft and choose View request expenses. Wait for the server response. The initial unavailable label resolved to USD 2.35, matching the row and independent reconciliation. No new submission was required. This check covers the current environment only. Target-environment import and privileged sessions remain unverified.

| S005 → 紧凑版应用与 Solution 的组件关联 |
|---|
| ![Compact QA shown in the solution](compact-in-solution-redacted.png) |

| S001 → 转换后重新读取的汇总金额 |
|---|
| ![Server total after reopening the same draft](app-total-live-redacted.png) |
## Integrated QA follow-up | December 22

1. Confirm the resource tenant, guest eligibility, licensing and approved QA environment before invitations. In Entra ID → External Identities → External collaboration settings check both invitation and domain restrictions. In Power Platform admin center → Security Hub → Identity and access → Guest access check the selected environment. Have the administrator approve an isolated destination and review the SharePoint grants. The existing unmanaged developer environment displayed a deletion warning. Preserve exports and plan migration before January 15, 2027.
2. Sign in separately as each approved user. Check own and foreign row IDs, direct links, revoked assignments, receipt access, role changes and policy writes. Capture denial and positive evidence at desktop and 390 CSS px. Manager and Finance must use native assigned approvals. Admin edits limits with a second-session stale version check. No substitute identities were used.
3. [Studio checks](integrated-checker-redacted.png) passed for formula, accessibility and performance with two unused bindings. The 390 by 372 viewport fit the four Employee pages. [History buttons](integrated390-submit-redacted.png) and [expense controls](integrated-zero-redacted.png) show the short layout. The new USD 48.25 draft returned USD 0.00 expenses. [Submit result](integrated-submit-late-redacted.png) matched Pending Manager v1, disabled resubmit and an independent policy snapshot. No manager decision or new native approval run was tested here.
4. [Personal connector](personal-connected-redacted.png) was independently connected. Keep Office 365 Outlook separate. The earlier enterprise REST mailbox failure remains unresolved. For the personal test require one literal message, one pre-send retry, a unique claim, one acceptance, a second poll suppressing dispatch and a matching recipient copy. No retry of the send action is authorized. Inspect the hold queue on timeout. An accepted action alone does not prove inbox delivery.
### Environment and entitlement evidence

The [guest invitation control](guest-rule-redacted.png) was read-only in the current session. The directory showed any domain. Verify effective B2B policy with the tenant owner. The [license view](guest-license-redacted.png) requires administrator rights. The [lifecycle banner](environment-decommission-redacted.png) shows the developer environment is scheduled for deletion. Ask an authorized administrator to use [Power Apps licensing](https://admin.powerplatform.microsoft.com/billing/licenses/powerApps/overview) and [Identity and access](https://admin.powerplatform.microsoft.com/security/idaccessmanagement). Guest access was restricted according to PAC. No tenant-wide change is required to inspect these pages.

Apply the [Dataverse guest licensing requirements](https://learn.microsoft.com/en-us/power-apps/maker/canvas-apps/share-app-guests) to each user. Confirm matching Power Apps rights in the home or resource tenant. Personal addresses alone confer no entitlement. Do not assume the [trial](https://learn.microsoft.com/en-us/powerapps/signup-for-powerapps) is available to a personal account or that developer environments confer shared tenant licenses.
### Dynamic follow-up

The [USD 53.15 result](verified-pending-redacted.png) was recaptured after the Dataverse read. Confirm in the protected logs that the ID is absent from the v19 export, the row is Pending Manager v1, one matching policy snapshot exists and Submit is disabled. The old row remained selected immediately after Save Draft. Explicitly select and confirm the intended row before submitting. Neither new request received a manager decision.

The first queue import matched an older internal test row by name. The original values were restored and verified before a new unique row was admitted. The new queue produced seven audit rows across two runs with one connector acceptance and a separate suppression event. The worker was turned off. The first run before queue repair failed at lookup and could not send. Keep inbox evidence and a full end-to-end business notification separate from this transport test.


## Preservation and receipt checks

Use the [offline rehearsal](TRAVEL_DESK_RECOVERY.md) and retain the test log. The [receipt library](receipt-site-redacted.png) and [message transport timestamp](recipient-message-redacted.png) are annotated crops. The latter documents the header time only. The protected search and source inspection cover the other fields.

On 22 December 2026 the all-folders exact subject search produced one conversation containing one message. Source Date 19:52:02 UTC, earlier relay 19:52:04, top Received 19:52:06. Sender and recipient both matched Manager. The expected Employee sender did not match. The queue-derived tag matched seven audit rows including one acceptance and one duplicate suppression. The approved wording and USD 12.34 were fixed test values. Keep Office 365 REST, cross-account delivery, real business binding and ambiguous send recovery open. Do not send again. Before any future authorized test independently verify account consent, sender, recipient and a new unique intent.

The fresh data export independently confirms both pending amounts, version one, one snapshot per request and no corresponding decision row. Do not fabricate a manager decision. Check routing in native Approvals under a separately approved identity before any action.

For the isolated policy write service, first verify denial for Employee, Manager, Finance, disabled user and wrong department. Compare policy and audit counts before and after. Then create an active policy, change limits, disable and re-enable, and verify old and new values with one committed audit per success. Test threshold equal to cap and above it, zero cap, date inversion, inclusive overlap, a non-overlapping period and an open end. Race two updates on the same ETag and two overlapping creates. Require one winner per race. Inject audit failure and confirm atomic rollback. On timeout reconcile by ID without resending. These are live exit criteria. Current service tests use a simulated client.

## Technical closeout and reproducible checks

Read [business acceptance](QA_RESULTS.md) and [technical coverage](TECHNICAL_COMPLETENESS.md) separately. [Captured local output](offline-qa-redacted.png) was collected after the run. No live Player or connector test was repeated.

```powershell
$tests = Get-ChildItem tests/*.mjs | Where-Object Name -ne 'acceptance.mjs'
node --test $tests.FullName
py -3.12 -B -m unittest discover -s tests -p '*.py'
node tests/acceptance.mjs
```

Run the last command in a private copy because it writes a timestamped artifact. Rebuild PAC in a fresh directory as described in the development guide. Run verify_qa_candidate.py with PyYAML. The build test covers page equality, button schema, minimum focus properties, 390 × 372 editing bounds, removed sources, ownership and privileges. Confirm the generated CSV against every output before transfer. It does not hash itself.

| Follow-up | Pass condition |
|---|---|
| Four sessions | Call probe with four separately authenticated readers and user IDs. For each role supply at least one positive and one denied fixture. Verify row existence independently first. Missing rows alone cannot establish isolation. Verify direct API, Access Team expiry and SharePoint item URLs. |
| DraftGuard | Attempt a foreign parent, owner change, nonzero new version, direct status edit and post-submit expense mutation. All must fail without evidence of partial writes. Repeat the normal draft case with the genuine employee. |
| Policy | Cross-user stale edit, threshold above cap, overlapping dates, inactive revision, denied caller and injected audit failure. Confirm all-or-nothing changes and readback. |
| Approvals | Test assigned native links, revoked and expired assignment, wrong stage and same-version recovery twice. One task maximum. No decision without case-specific authorization. |
| Mobile | Open four restricted pages at 390 × 372 and desktop, navigate by keyboard, inspect screen-reader names, paging, busy, error and empty states. Capture Studio checker and Monitor query counts. |
| Notification | With new authorization only, correlate one key, sender, recipient, exact body, run and provider receipt. Force failure before dispatch, timeout after dispatch and lost final write. Never automatically repeat an uncertain attempt. |

Earlier script failures are retained privately. PAC rejected the XML encoding alias utf8. UTF-8 fixed it. The legacy C# compiler required Windows path separators and a signing key created for signatures. The CSV generator now enumerates inputs before opening the manifest. A bare TravelDeskQA library name is accepted after fixing the suffix rule. Use the interpreter with PyYAML explicitly when the default interpreter lacks it.
