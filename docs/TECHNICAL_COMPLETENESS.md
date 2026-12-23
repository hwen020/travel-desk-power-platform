# Travel Desk technical closeout · 22 December 2026

**Microsoft QA · 16/18 verified** (14/15 business, 2/3 supplemental). **Independent local QA · 18/18 equivalent scenarios passed** (15/15 business, 3/3 supplemental). The two totals use separate evidence.

[Local launch and release scope](LOCAL_LAUNCH.md) · [Evidence gallery](EVIDENCE_GALLERY.md)

## 2026-12-23 · 双架构交付

微软原版保持 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。独立版完成 15 项业务对应能力和 3 项补充对应能力的本机验证。两套验收互不替代。

本地服务使用真实 PostgreSQL 和四个独立登录会话，另有两个跨记录负例账号。演练数据全部合成。站内通知、本机二进制附件、SQL 分析和源码包分别替代外部邮箱、SharePoint、Power BI 与 Solution。未新增机构权限、未连接学校数据、未公开托管。外部授权与微软 Player 缺口按原标准保留。

从 D10 启动本地版，M10 查看表结构，T8 对照两套矩阵，R10 查看备份恢复。S125–141 对应本轮浏览器实拍。旧版本的冻结记录仅作追溯。

## 独立运行模式与原版对照

浏览器 → 共享 HTTP Server → 独立会话及命令适配器 → PostgreSQL。业务事务提交后由本地收件箱消费者处理 Outbox。微软入口保留原令牌、Dataverse、审批与 Outlook 适配器。两种模式分别启动，不共享身份、密码、数据或队列。

|原方案|已有实现|阻塞|独立方案|复用|新增最小组件|验证|
|---|---|---|---|---|---|---|
|Entra OAuth/OBO|验证器与交换代码|缺实际绑定|本机账号独立会话|HTTP、错误处理|scrypt、随机会话摘要、到期时间|四个浏览器上下文及失效测试|
|Dataverse 事务|changeset、政策规则|缺合法目标|PostgreSQL 事务|evaluatePolicy、validatePolicyWrite|部门行锁和 rev|并发预算、同版本冲突、失败回滚|
|四身份|记录授权函数|来宾与身份条件|独立合成账号|authorizeCase|会话和任务范围查询|跨员工、跨经理、财务越权及附件拒绝|
|业务管理员|授权申请及审核候选|无原版业务委托|预置独立 Admin|原角色语义、政策授权|启停限定角色资格|撤销后旧会话失效，恢复需重新登录|
|审批网关|原生适配与结果处理|连接未绑定|本地事务任务|operationId、审批快照|任务表与条件决策|退回、重新提交、拒绝、两级批准|
|自定义连接器|Execute 与 Swagger|无机构引用|同源 HTTP|command/result、状态码|浏览器请求适配器|真实 HTTP 与幂等键|
|受限 Player|原八屏源码|受限角色和绑定|独立八页|历史 demo 的 HTML 外壳、CSS、DOM 与表单工具|四种导航和真实事件绑定|Edge 1440/390 的 16 个页面尺寸组合|
|持久化|原文件模式|单进程与主机存储|真实数据库|queueFailure、阶段键|Outbox、重放、行锁|重启、三次失败、两消费者|
|环境恢复|微软包与离线工具|无合法目标|隔离 PG 目标|白名单包与 SHA-256|一致快照、空库恢复、回滚|10 表 775 行校验、重启后登录|

### 外部托管评估

本次只查公开规格，未查看私人账户的剩余额度或挪用其他项目资源。[Neon 计划](https://neon.com/docs/introduction/plans)与[价格](https://neon.com/pricing)列出免费每项目每月 100 CU 小时、1 GB 存储、空闲约 5 分钟休眠。[连接池](https://neon.com/docs/connect/connection-pooling)支持最多 10000 个客户端连接，实际并行能力受计算资源限制。本地每个服务池上限 5。

[Render 免费层](https://render.com/docs/free)每个工作区每月 750 小时，Web 空闲 15 分钟休眠，免费数据库 1 GB 且 30 天到期。[连接上限](https://render.com/docs/postgresql-creating-connecting)随实例类型变化，小型灵活规格为 100，部分旧规格为 97。无持续数据库保障时不作为唯一数据源。本地库停机期间任务不执行，重启按持久记录继续。外部托管前须另行授权、配置 TLS、Secure Cookie、受管秘密、独立备份与部署域名校验。当前仅限回环。

---

## HTTP 后端交付核查

2026-12-23 · 本地 HTTP 后端专项完成。原始 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。未运行云端审批、邮件或四角色 Player。以下旧章节按历史记录保留。

|能力|源码与系统集成|实测范围|尚未验证|
|---|---|---|---|
|HTTP 与身份|server.mjs、identity.mjs、contract.mjs，六条路由|独立进程 200/401，签名 JWT、过期、租户、作用域、调用端和权限负例|真实 Entra、OBO 和目标 Dataverse|
|Canvas Execute|复用原 9 个命令，16 个控件调用点清单完全匹配|本机 HTTP，合成 Dataverse，成功响应按内层 Schema 校验|实际连接器与 Player|
|审批|approvals.mjs、decision.mjs，创建适配、查询、对账、条件写回|模拟上游，丢失响应、错误响应人、有限重试、多级和唯一历史|原生连接、远端授权网关与目标 Flow|
|角色|app.mjs，申请、审批、驳回、审计和最小授权|合成 Trainee 获已预授权的 Manager，Employee 未变|目标角色委托及主体资格|
|政策|现有服务与 API 连接，限定部门的政策审计查询|本地重叠拦截、同一 ETag 仅一方提交、审计读回|微软端事务和真实业务管理员|
|部署|Swagger 2、OAuth 和连接引用模板、PAC 脚本|解析通过，离线 Prepare 及同源拒绝，32 个文件读回后 12/12|尚未创建机构连接器、绑定消费端 Solution 或授权外部托管|

本轮没有证据表明已获准的独立目标、业务角色委托、真实 OAuth 或网关存在。未改变机构设置，也未认定需要额外付费。发布包只含候选源文件。审批动作模板需在目标环境中接入受保护 Flow。旧 D8 所述缺少 HTTP 代码的判断已由 D9 替代。

---

## 业务服务绑定核查

原始 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。第 17 项仍缺服务绑定后的四页真实验收。本轮仅做只读检查和本地核对。

|分类|核查结果|解除条件|
|---|---|---|
|授权|源组织有 Dataverse System Administrator，应用仅 Active Employee。configure 没有授权角色的功能|合法的测试目标和明确的业务管理委托，不能直接改本人角色|
|代码|16 处调用、9 种命令、一个 POST 契约。缺实际 HTTP 监听、OAuth 凭据提供者、完整任务清单和通用原生恢复端点|部署经过身份验证的服务，补齐任务源及恢复接口，核实政策日志查询范围|
|连接|无匹配自定义连接器，现有近似引用指向 shared_office365。名下无应用注册|实际 API 地址、已批准注册、OAuth 同意、正确的连接及连接引用|
|目标|候选要求 source 与 org 不同。当前源环境内再建应用不能满足|获授权的不同组织。确认 DLP 和许可证。未确认拒绝或必须付费|
|真实运行|当前环境未写角色、政策，未激活任何 Flow 或部署候选|仅当全部条件具备时按 T6 验收四屏|

证据保存在本机 binding-5c97d10 目录。contract.json 记录每个控件与命令。gates.log 为离线结果。mapping、roles、connector、connector-ref、connections、owned、host、policyBranch 日志为本次范围内的只读证据。参阅 [D8 操作清单](DEVELOPMENT_GUIDE.md) 和 [T6 验收条件](TESTING_ACCEPTANCE_GUIDE.md)。以下为先前交付记录。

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

|实现|源码与集成|部署|实测|
|---|---|---|---|
|快照通知|qa_snapshot_outbox.py，Dataverse 与 Outlook.com|独立 1.0.0.2，已停用|三轮成功，首轮拦截，第二轮接受一次，第三轮防重|
|QA 引用清理|Studio 保存，Src 比对一致|仅 Travel Desk Integrated QA 发布成功|未使用警告 2 → 0。无新增授权|
|候选包检查|qa_layout_check.py 检测控件集合和服务调用差异|本地构建拦截|旧包 Audit、Finance、Manager、Policy、History 五屏不一致。实际发布包及重打包各 24 组通过|
|委托宿主及四角色|本地代码和测试|未部署|无新增授权验证|


**以下为较早版本记录，若与上表冲突，以本次逐项结果为准。**

## Historical delivery verification · before the snapshot worker

The source environment was rechecked. It still showed Suspended. Existing organization reads succeeded. Authoring commands were visible. No write, import, publish or activation was attempted. See [scope and authorization gates](DELIVERY_REVIEW.md). The prior business results remain unchanged.


Scope began at 470d6cd and is frozen for maintenance. No deployment target was approved. The last source lifecycle observation was Suspended. No new tenant check, email, approval, role assignment, subscription or public push was performed. [Business acceptance](QA_RESULTS.md) retains its original evidence thresholds.

## Implementation matrix

| Area | Gap at entry | Source now | Integration exercised locally | Deployment of this revision | Live evidence or gate |
|---|---|---|---|---|---|
| Notification generation | No event adapter | qa-dispatch and qa-host poll versioned events and derive amount, name, status and recipient | Draft → validated transaction → watch → mock delivery | Candidate | Previous single web receipt only |
| Persistence | Worker lacked a cloud store | Conditional Dataverse queue plus append-only transitions | Six overlapping sweeps, one provider call | Candidate | New queue and scheduler unverified |
| Delivery | Personal single-fixture action and legacy enterprise branch | Separate guarded workflow definitions, no provider retry | Disabled templates and mocked responses | Binding required | Personal connector previously self-delivered only. Enterprise REST mailbox unresolved |
| Failure recovery | No reviewed reconciliation adapter | Unknown hold, proof digest and stopped-worker requirement, 3-attempt cap | Timeout, positive proof, definite preflight failure, retry hold | Candidate | Existing recovery trial stands separately |
| Policy | Editor disabled | Full create/read/update form, activity, dates, cents and optimistic audit batch | Service and admin dispatch tested together | PAC candidate, connector missing | No live administrator write |
| Routing | Missing mapping editor and preflight | Employee and department configuration, directory checks, atomic draft transition | Role, ownership, cap, snapshot and competing commands | Candidate | Two pre-existing v1 cases untouched |
| Pending recovery | No guarded resume handoff | Conditional resume reservation, pre-existing claim, history and task checks | Mocked native adapter called once | Existing target-specific Flow cannot be reused unchanged | Live native lookup and verified native resume endpoint required |
| Security | Pilot had excess grants | Clean schema, four roles, signed synchronous guard, scoped reads and item ACL plan | PAC privilege comparison, access tests and simulated four-session probe. Guard compiled only | New package unassigned | Existing pilot remains on hold, four real sessions unavailable |
| Manager and Finance | Broad client lookup, generic inbox | Server projection, version and expiry checks, native handoff | Assignment feed, revocation and wrong principal tests | PAC only | Confirm native link and real assignment lifecycle |
| Audit | Direct table projection | Authorized 40 most recent request and department events | Source and PAC comparison | PAC only | Test permitted and denied identities |
| Mobile and accessibility | Four restricted screens outstanding | Paged controls, focus order, explicit feedback and narrower calls | Static geometry at 390 × 372, button property and binding scan | PAC only | Studio, Player, screen reader, latency and delegation remain open |
| Migration | Data restore had no resume | Preflight, settings, PAC import, receipt mapping, owner binding, checkpoints and inventory | 608 offline payloads, simulated receipt and journal tests | Private tools only | Real import, target owner resolution and snapshot rollback untested |

## Deployment boundary

The candidate is a set of sources and separately built artifacts. The Canvas archive references TravelDeskQA.Execute. PAC does not create an OAuth connector binding. The signed guard needs registration. Workflow definitions require target connection references and a protected ingress. The host needs a reviewed delegated identity adapter, a service principal and a trusted native approval feed. A local mock cannot validate them.

The business admin has no tenant administration rights. Keep the pilot unassigned. Freeze all dispatch, recovery and restore switches until the relevant target is reviewed. Never import the clean schema over existing project tables. No automatic tenant rollback or original-environment deletion is included.

## Regression evidence

[Local browser capture from the test logs](offline-qa-redacted.png) was taken after the run. It excludes browser chrome and filesystem paths. No new cloud screenshot was captured.

- 98 Node tests and 26 Python tests passed. The Python suite includes a deliberately injected global SharePoint privilege and verifies detection.
- 17 baseline source and package checks passed in a private checkout. PAC separately packed and unpacked this revision of the Canvas app and security solution. The app plus eight screens, four role definitions and seven ownership settings matched.
- The scoped package inventory contains 78 hashed files plus its checksum CSV. The existing recovery manifest checked 736 entries. Its manifest is separate. The 608 payloads were materialized offline.
- Earlier images, operator decisions, source exports, mail evidence and the historical backup exceptions remain under their prior custody controls. The incremental archive is local. Offsite transfer is pending.
