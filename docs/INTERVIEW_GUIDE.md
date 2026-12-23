# Interview Guide / 面试手册

## I10. 双架构问答

**如何避免并发超支误判？ How do you avoid a stale budget decision?**

`SELECT id FROM departments WHERE id=$1 FOR UPDATE` 先锁同部门写入，再计算年度占用并调用 evaluatePolicy。现场两次读到 1900 和 1970 美元，后一笔进入财务。跨部门仍可并行。参见 T8 第 4 项。

The transaction locks the department before recomputing annual commitments. The second request saw the first commitment and required Finance review.

**服务休眠会丢通知吗？ What happens when the worker sleeps?**

`FOR UPDATE SKIP LOCKED` 在事务中认领，inbox.id 唯一。离线期间延迟投递，恢复后继续。T8 第 15 项验证了双消费者。此保证限本地事务通道。

The outbox survives downtime. Delivery and state changes commit together. This does not guarantee exactly-once delivery to an external mailbox.

**为什么分开验收？ Why keep two matrices?**

独立会话和任务通过应用层授权。它们不能证明 Entra、Dataverse 或 Player 的真实配置。

The independent stack proves workflow behavior. Microsoft tenant authorization and Player coverage require separate evidence.

---

## I9. 本地验证与上游可靠性

**如何避免超时后重复审批？ How do you prevent duplicate approvals after timeouts?**

`j.phase='lookup'` 在创建调用前持久化。回复丢失后仅按稳定键查询。阶段历史通过 `operationId(id,version,stage.toLowerCase()+'-history')` 固定。重试读取既有记录并验证审批人、任务及版本。T7 第 5–6 组在模拟上游复现了响应丢失。

The service persists intent before calling the gateway and reconciles ambiguous results by key. It checks the responder, task and version before accepting existing history. Tests 5–6 used a simulated upstream.

**哪些链路真实运行？ Which parts actually ran?**

`server(app).listen(0,'127.0.0.1')` 启动真实 HTTP，测试运行实际命令及 changeset 生成器。微软端由合成适配器替代，不能证明云端部署。

The loopback server exercised the command handlers and transaction builder. The Microsoft connections remain unbound. See S123–124 and T7.

---

## I8. 连接与授权

**为何 16 处调用仍不能发布？ Why are 16 calls insufficient for release?**

`Execute` 将 9 类命令送往同一路径。`assertHost` 拒绝源组织，`actor.role` 还要匹配业务身份。两包一致仅证明客户端调用一致。证据见 D8 和本地 contract.json、gates.log。

Execute routes nine commands through one path. The host rejects the source organization and checks the caller's application role. Matching client packages establish call parity. Deployment still needs an authorized target, a hosted API and delegated OAuth.

---

## I7. Why did approval work without a manager lookup? 没有经理映射为何可以审批？

**中** 我沿审批历史查到实际响应人，再查 Flow 的 assignedTo。旧 QA 直接指定获准的合成审批人，员工种子数据没有提供真实路由。新提交从未命中旧 webhook。经逐笔授权，我复用原生任务和 `operationId(id,1,'manager-history')`，以原主键核对两条 Approved v1。证据见 S121、S122。第 12 项仍未通过。

**EN** The QA flow pinned the approved responder. I checked the actual approval history and the webhook filter before recovering two pending snapshots. The native response supplied the actor ID. I verified one deterministic history row per request and both final Player states. This proves the scoped business path only.

**How did you diagnose the package mismatch? 如何发现包内不一致？** 我同时比较显式 Power Fx、控件树和 Gallery 模板。`qa_canvas_merge.py` 会报告不同的属性及缺失服务。I compared both source and serialized control rules after two PAC passes. All 938 properties matched, but the connector was absent, so publication stayed on hold.

---

## I6. How did you prevent an accidental resend? 如何避免误重发？

**中** 首次校验使用了错误的收件人字段，队列保留在发送前。修正为 `first(body('Proof')?['value'])?['To']` 后，我确认没有认领，再以确定性主键创建认领。连接器关闭自动重试。收到邮件后用消息头和申请快照对账，再一轮只产生重复拦截记录。证据为 S118 和受保护的三个运行号。企业连接器仍缺兼容邮箱。

**EN** The first run stopped before dispatch because I read the wrong recipient field. I corrected the Outlook.com mapping to `To`, checked the existing queue and created one claim before sending. With `retryPolicy: none`, an ambiguous response requires reconciliation. I matched the received message against the snapshot and checked the next poll for suppression. This was one scoped QA event, with no production rollout or enterprise mailbox claim.

## I1. 30 秒项目介绍 · 30-second pitch

我用 Power Apps、Dataverse 和 Power Automate 开发了差旅申请与费用审批系统。最有价值的验证是，客户端上限为 500 行时，服务端仍能准确汇总 501 条费用，两次近同时提交也只生成一条经理审批。四身份隔离和全自动邮件仍需独立环境验证。

I built Travel Desk with Power Apps, Dataverse and Power Automate. I verified that the server could total 501 expenses beyond a 500-row client limit. Two nearly simultaneous submissions produced one manager approval. I also built a separate security and notification candidate. Independent access and automated delivery still need a licensed test environment.

## I2. 两分钟介绍 · Two-minute walkthrough

项目从员工填报开始。申请人需要知道政策是否有效、哪些费用属于当前申请、审批停在哪一环。我的做法是把草稿和正式提交分开。画布应用先校验字段，服务端再读取员工、部门、政策、预算和明细。金额等于阈值时与超过阈值时的路径不同，超预算也要增加财务环节。退回后沿用原申请，新版本进入新的审批周期。

实际开发中，一个很容易误判的问题是流程显示成功，汇总却没有返回。向下查看动作才发现，一次是连接配置导致 401，另一次是聚合字段类型导致 400。我调整了调用者连接，重新绑定应用，然后分别对账两张申请。之后用 501 条费用验证客户端不会截断总额。并发测试使用两个会话，在不到半秒的间隔内提交同一版本，最终只有一条经理任务。

我把测试证据按层次保存。真实环境已经跑过经理和财务路径，但它们共用了一个获准身份。角色包和自动通知另外通过本地验证，还需要独立身份、连接和安全复核。这些限制会影响上线判断，所以我分别维护业务验收矩阵和技术实现矩阵。

Travel Desk starts with an employee who needs to know whether a trip is covered, how the expense total was calculated and who should review it. I separated draft creation from submission. The canvas app validates basic input. The server then checks the employee, department, policy window, annual commitments and expense rows. A trip exactly at the threshold follows a different route from one above it. Exceeding the available budget also adds finance review. A returned request keeps its identity and gains a new submission version after revision.

One debugging lesson was that a successful flow summary could hide a missing total. I opened the action history. One failure came from an incorrect caller connection and another from the type returned by an aggregate query. I corrected the connection, rebound the app and reconciled two separate requests. I then verified a 501-row case beyond the client limit. For concurrency, two sessions submitted the same version less than half a second apart. Only one manager task was created.

I separate runtime evidence from implementation evidence. The manager and finance paths ran under one approved test identity. The latest roles and notification code passed local tests. A deployment still requires separate licensed users, reviewed connections and access checks. That distinction is why the project has separate business and technical acceptance matrices.

## I3. 五分钟技术介绍 · Five-minute technical walkthrough

**第一分钟 · 业务边界。** 我先把应用拆成可以独立验证的交易。员工保存草稿时只需要完成字段与日期校验，提交时才固定版本、政策快照和审批路线。八屏里，前四屏解决填报、费用和历史查询。经理与财务只看到当前分配任务。政策和审计属于管理功能。后四屏的最新服务投影仍是候选实现。我不会把静态界面演示说成独立账号的真实验收。

**第二分钟 · 数据与预算。** 七张表把员工、部门、政策、申请、费用、审批和审计分开。金额计算使用最小货币单位；年度已承诺金额按同部门、日期与状态筛选。有效政策必须唯一，覆盖完整差旅日期，单笔上限和审批阈值分别计算。预算变化不能靠用户重开页面解决。候选把部门行版本加入事务，假设所有写入方遵守相同约束。这个假设需要在目标环境复核。

**第三分钟 · 故障定位。** 我先对账两个小样本，排除跨申请串单。然后用 500 条 1.25 美元和一条 7.31 美元构造已知总额，结果是 632.31。失败时我从运行历史逐层看输入、响应和跳过的分支。401 来自调用连接，400 来自 Money 上计数的类型。解决办法分别是持久化调用者连接和分离计数与金额查询。截图只截到行数时，我会用独立查询和运行记录补足金额证据。

**第四分钟 · 并发与外部副作用。** 两个会话间隔约 472 毫秒。前端按钮锁只能防止一个窗口连点，跨会话要用稳定主键和条件创建。审批结果还要核对版本和阶段。邮件有不同的风险，服务端可能已经发送，但返回前断线。候选先保存 unknown，明确未发送才按次数上限重试。处于未知状态时，需要核对回执和提供方记录。我实际核对过一封跨账号网页邮件，自动连接器还没有同等证据。

**第五分钟 · 交付。** 我用 PAC 比较解包前后的八屏、角色和所有权，并将恢复数据按依赖顺序转成 608 条载荷。新环境要重建 OAuth、用户映射以及文件库权限。部署前还要验证额外的 SharePoint 全局权限。模型验证用 Power BI Desktop 按月份和金额与数据源对账。最后我把每项结论标成真实运行、本地实现或尚待授权，让下一位开发者可以根据证据继续，而不会误触原审批与邮件。

**Minute one — transaction boundaries.** I start with the difference between saving a draft and committing a request. When an employee saves a draft, the interface checks the destination, business purpose, dates and amount. At submission, the service has to decide which policy applies and who should approve it. That is the point where I want a durable version and policy snapshot. The first four screens cover employee work. The other four cover approvals, policy management and audit. The newest restricted screens use a service projection. I can demonstrate their source and package checks, but I cannot claim that four independent users have exercised them.

**Minute two — the data model.** Seven tables separate organizational data, rules, the request, individual expenses, decisions and audit events. I use integer minor units for comparisons and check the currency on the rows that contribute to a total. The active policy must cover the whole trip. An overlapping policy is a configuration problem because the service cannot select a unique rule. Annual commitments are filtered by department, year and status. The request cap, single-approval threshold and available budget serve different purposes. I tested values exactly at and just above the threshold. The new transactional approach also checks the department version. Its effectiveness depends on every budget writer using the same protocol.

**Minute three — troubleshooting.** I began with two small expense sets so I could tell whether the filter was leaking between requests. Next I constructed a boundary case with five hundred rows worth a dollar and twenty-five cents each and one row worth seven dollars and thirty-one cents. That gave a known total of 632.31. I checked the Player, flow run and independent Dataverse query. In one failed attempt, a connector used the wrong execution identity. In another, an aggregate count collided with a money field type. I inspected the inner actions, corrected the run-only binding and separated row counting from summation. The screenshot showed the count, so the amount claim relies on the additional evidence.

**Minute four — concurrency and delivery.** Two Player sessions submitted the same version about 472 milliseconds apart. A disabled button would protect only one session. A stable operation identifier and conditional creation give the service a way to recognize a competing request. I also check the approval stage before accepting a response. Email creates a different problem. A provider might accept a message and lose the response. The candidate persists an unknown state before dispatch and retries only when there is positive evidence that sending never started. Otherwise the operator checks the provider trace and receipt. The actual cross-account test verified webmail. It did not establish unattended connector delivery.

**Minute five — release and limitations.** I compare the unpacked screens and role privileges with the candidate source and keep tenant-specific files outside the repository. A recovery drill materialized 608 payloads in dependency order. A new environment still needs OAuth consent, identity mapping, file permissions and a target backup. I verify report relationships and reconcile monthly totals in Desktop. For a release decision I distinguish the successful single-identity approval paths from independent authorization tests. I would resume deployment only after identifying an eligible destination and verifying who can access each row. That leaves an auditable boundary between what ran, what is ready to configure and what still needs a real tenant.

## I4. 技术问题、实际源码与证据 · Questions, code and evidence

### I4.1 如何划分系统边界？ How are the system boundaries defined?

画布传命令，宿主验证委托身份，服务在受限范围内写入。

Canvas issues commands. The host verifies the caller and limits writes to the approved scope.

`scripts/qa-host.mjs` · 本地 / local · qa-integration

```javascript
const caller=delegatedDataverse(cfg.origin,origin=>credentials.onBehalfOf(session,origin),http)
```


### I4.2 审批怎样分流？ How do you choose the approval route?

严格超过阈值或超预算才增加财务步骤。

Finance is required above the threshold or when the budget is exceeded.

`scripts/qa-policy-contract.mjs` · 历史 QA / historical · T2 #4–8

```javascript
return { passed: true, overBudget, financeRequired: overBudget || request.amount > policy.threshold, policyId: policy.id }
```


### I4.3 为何不按员工姓名匹配？ Why avoid name-based identity matching?

显示名不唯一，使用租户对象 ID 和部门。

Display names collide. Resolve the directory ID and department.

`scripts/qa-runtime.mjs` · 本地 / local · M3

```javascript
const [u]=await rows(db,'systemusers','azureactivedirectoryobjectid eq '+oid,
```


### I4.4 Power Apps 怎样拒绝未映射角色？ How does the app handle an unmapped user?

先设 Unassigned，再按对象 ID 查询并复核。

Start unassigned and look up the object ID. The service checks authorization again.

`scripts/qa-isolated-pages.py` · 候选 / candidate · D3

```text
data['App']['Properties']['OnStart']="""=Set(varCurrentRole,"Unassigned");Set(varSending,false);Set(varSaving,false);Set(varActor,Lower(Text(User().EntraObjectId)));Set(varCurrentEmployee,If(!IsBlank(varActor),LookUp(Employees,'Entra Object ID'=varActor)));If(!IsBlank(varCurrentEmployee) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Set(varCurrentRole,Coalesce(varCurrentEmployee.'Application Role',"Unassigned")))"""
```


### I4.5 如何排查 Power Automate？ How do you diagnose a successful flow with missing data?

分开核对父项、明细与被跳过的动作。

Inspect the parent read, filtered expense list and skipped branches independently.

`scripts/complete-policy-qa.mjs` · 真实 / live · T2 #2

```javascript
const expenses = list('td_expenseitems', `_td_travelrequestid_value eq ${requestId}`, 'td_amount,_transactioncurrencyid_value', 5000)
```


### I4.6 Dataverse 并发如何解决？ What prevents lost updates?

传回原始行版本，冲突后重新读。

Use the observed row version and reread on conflict.

`scripts/qa-policy-service.mjs` · 冲突实测 / live conflict · qa-etag

```javascript
match?'If-Match: '+match:'If-None-Match: *','Content-Type: application/json','',JSON.stringify(data))
```


### I4.7 SharePoint 如何迁移？ How are receipts migrated?

核验文件哈希并重映射库内整数 ID。

Verify the bytes and map the destination item ID.

`scripts/qa_restore_steps.py` · 离线 / offline · R3

```text
require(hashlib.sha256(request('GET',base+'/$value').content).hexdigest()==meta['sha256'],'Receipt mismatch')
```


### I4.8 怎样验证报表模型？ How is the report model verified?

先核对主从列和孤儿键，再按月份对账。

Check join columns and orphan keys before monthly reconciliation.

`src/power-bi/TravelDesk.SemanticModel/definition/relationships.tmdl` · Desktop · T3 #16

```text
fromColumn: TravelRequest.StartDate
```


### I4.9 OAuth 与连接所有者有什么区别？ Is the owner the delegated identity?

连接所有者不能证明实际发件人，服务独立读取调用者。

Connection ownership does not prove sender identity. Resolve the caller independently.

`scripts/qa-runtime.mjs` · 真实状态 / connector status · D1

```javascript
const who=await caller.get('WhoAmI')
```


### I4.10 怎样防重？ How is replay detected?

把版本、动作、申请绑定为稳定键。

Bind version, operation and request to a stable key.

`scripts/qa-operation-key.mjs` · 真实并发 / live concurrency · T2 #13

```javascript
const bytes = createHash('sha256').update(`travel-desk:v1:${requestId.toLowerCase()}:${version}:${operation}`).digest().subarray(0, 16)
```


### I4.11 如何隔离审批人？ How is reviewer access isolated?

检查任务分配、申请和有效期。

Validate assignment, parent request and expiration.

`scripts/qa-access-contract.mjs` · 模拟 / simulation · T2 #12

```javascript
Number.isFinite(assignment.expires) && assignment.expires > now
```


### I4.12 超时能自动重试吗？ Can a timeout be retried automatically?

只有明确未开始发送才可重试。

Only definite pre-send failures are retryable.

`scripts/qa-operation-key.mjs` · 本地 / local · T2 #15

```javascript
const retry = definitelyNotSent === true && failures < 3
```


### I4.13 恢复断点如何保护？ How is a checkpoint protected?

把目标、操作员和载荷绑定到检查点，变化则停止。

Bind the checkpoint to target, operator and payloads. Halt on changes.

`scripts/restore_travel.py` · 离线 / offline · R4

```text
scope=[url,who['OrganizationId'],who['UserId'],payloads]
```


### I4.14 DevOps 检查什么？ What does CI validate?

检查源码和打包，再独立确认运行环境。

CI validates sources and packaging. Runtime gates need independent evidence.

`.github/workflows/validate.yml` · 旧远端 / previous remote · 08b1971

```text
- uses: microsoft/powerplatform-actions/pack-solution@v1
```


### I4.15 为什么限制查询大小？ Why bound the query?

遇到截断拒绝给出不完整金额，后续可以换成分页。

Reject incomplete totals. A future target could aggregate or follow all pages.

`scripts/qa-runtime.mjs` · 本地 / local · D5

```javascript
check(Array.isArray(r.value) && !r['@odata.nextLink'] && r.value.length<=limit,'INCOMPLETE')
```


### I4.16 如何确认发布限制？ What prevents premature deployment?

隔离、角色复核和原环境保护都要满足。

Require an isolated destination and role review while protecting the source.

`scripts/restore_travel.py` · 保护检查 / guard · R1

```text
require(url!=source['url'].lower().rstrip('/') and UUID(cfg['organization'])!=UUID(source['organization']),'Source is protected')
```

## Historical engineering record · earlier revisions

Read the dated sections below as checkpoints. The numbered walkthrough above and the two current matrices take precedence for deployment status.

## How did you verify a single delivery? 如何核实只发送了一次？

I matched one durable attempt, one sent copy and one recipient message to the same request and version. The header timestamps were five seconds apart. A second claim was rejected without dispatch. This proves the observed webmail outcome for this intent. It cannot establish exactly-once delivery for every connector failure.

我核对了同一申请和版本对应的一次持久发送记录、一封已发送邮件和一封实际收件。邮件头时间相差五秒。重复认领在调用发送渠道前被拒绝。这次验证的是个人网页邮箱投递，企业连接器仍未通过。

## Does mapping a maker prove record isolation? 映射现有操作员能证明记录隔离吗？

No. The scoped mapping verified one directory identity. We separately checked the employee record, unchanged role and pending requests. An independent manager is still required to test the approval boundary. 只补齐一名员工的目录身份，保留原角色和申请状态。实际权限隔离仍需由独立经理和其他角色分别验证。

**How do you prevent manual resend after a crash? 如何防止崩溃后人工重发？**

Claim the operation durably before sending. On an uncertain outcome, reconcile the sender and recipient folders against the intent and stop automatic retries. 先持久记录发送尝试，结果不确定时按申请编号和版本核查两端邮箱，不自动重发。

## What did the restore drill uncover? 恢复演练发现了什么？

The XML reader left a second quote-escape layer in 15 audit values. I compared the generated payloads with Dataverse and preserved one malformed source string. A successful batch also needs policy, audit and row-version readback before I report success. 我将恢复载荷逐条与云端比对，只处理受影响的引号转义，并保留源端已有的异常文本。政策写入还要读回政策、审计及行版本才能确认。

## Independent acceptance questions

**Can a personal developer registration replace a licensed tenant? 个人开发者注册能否替代授权租户？**

No. The live dashboard declined sandbox eligibility. I checked tenant provisioning, mailbox access and per-user app rights separately. 实际注册后未取得沙盒。我分别核验租户、邮箱及每个用户的应用权益，未启动付费试用。

**Why did a submitted request have no manager decision? 为什么申请已提交却没有经理决策？**

The validation service persisted the snapshot. The disabled approval trigger targeted a different record. I preserved the pending rows and added a versioned handoff candidate. 校验服务保存了快照，停用的审批触发器只匹配另一笔记录。我保留原状态并为新事件增加版本认领。

**How did you handle a failed message and a single-disk backup? 如何处理发送失败和单盘备份？**

I recorded one blocked attempt, checked the recipient and stopped retries. I tested authenticated encryption and key recovery with a fixture, leaving independent retention open. 我记录一次配额拦截和收件搜索结果，禁止重发。加密与密钥恢复已用合成样本验证，独立介质留存尚未完成。

## How does the system route approvals? / 如何分流审批？

The real QA policy snapshot uses the applicable policy threshold and department
budget. A low-amount request went straight from Manager to Approved; high-amount
and over-budget routes use Finance. The tested cases use a controlled QA mailbox.

实际流程读取政策阈值和预算并保存快照。低额测试在经理批准后直接完成，高额流程进入财务阶段。已验证的测试使用受控账号。

## How do you handle returns and stale runs? / 如何处理退回和旧运行？

The same request was revised and resubmitted as version 2; both history rows
persisted. An official replay of the old run hit the guard and left v2 unchanged.
The next locally tested increment adds deterministic per-version claim and
history IDs; simultaneous cloud submission remains open.

原申请退回修改后沿用同一 GUID，版本递增至2，保留两轮审批历史。旧运行重放被状态及版本守卫阻断。新增持久主键已在本地验证，真实并发尚待验收。

## How do you store receipts? / 如何保存凭证？

The private SharePoint test library stores the actual uploaded file. Canvas
validates its native Item ID before patching the expense lookup metadata.
An invalid ID was rejected and the existing expense remained unchanged.

私有 SharePoint 文档库保存真实合成凭证，Canvas 验证文件 ID 后更新费用记录。无效 ID 未写入数据库。Canvas 内二进制上传及独立用户访问仍待验收。

## What would you improve for production? / 生产化需要什么？

Use user/team-owned request and history tables, server-enforced record sharing,
conditional writes, a durable outbox, and independently authenticated role
tests. Use server-side aggregation with explicit completeness limits. The
current organization-owned QA tables do not prove four-user isolation.

生产化需采用用户或团队所有权、服务端记录授权、条件更新及持久通知队列。当前 QA 环境尚无法证明四独立用户权限隔离，服务端汇总也需完成真实边界验证。

## How do you recover an interrupted notification? / 通知中断如何恢复？

The local candidate stores a unique notification intent per request/version.
A worker acquires the observed row version with an ETag conditional update,
persists an unknown state before attempting delivery, and confirms sent only
after the transport succeeds. Ambiguous timeouts require manual evidence;
only a known pre-send failure is eligible for a bounded retry. Local tests
exercise two concurrent workers and a timeout. Cloud delivery is still pending.

本地候选按申请和版本保存唯一通知意图。发送前使用 ETag 条件更新认领并写入未知状态，成功后才标记已发送。超时等不确定结果进入人工对账，仅确认未发送的失败允许有限重试。双 Worker 和超时测试已在本地通过，线上真实投递仍待验证。

## How could a successful flow return no total? / 流程成功为什么没有金额？

The response action handles validation failure. The second run reached the authorized branch, but Dataverse rejected the authorization header on the parent read. The list and sum could not run. I compared the nested action status with independent Dataverse totals, then backed up the app and replaced its caller binding. Only a matching Player response can establish recovery.

响应动作处理了内部失败，所以运行列表仍显示成功。第二次运行已进入授权分支，读取父单时 Dataverse 拒绝了授权头。未执行明细求和。独立查询能核对基准金额，修复后仍需在 Player 中验证返回值和父单一致。

## What does the eight-page build prove? / 八页打包能证明什么？

PAC packed and unpacked eight screen files. Source tests verify navigation and guard expressions. The deployed QA app has three screens. A real four-user permission test and phone-width rendering remain separate acceptance gates.

八页源码已打包并解包，自动检查覆盖导航和部分写入条件。云端 QA 应用现有三个页面，四个独立用户的行权限及手机宽度实测仍待完成。

## What finally resolved the 401? / 最终怎样修复 401？

After the flow was activated, the run-only panel still showed an owner-provided connection. I selected the caller option, confirmed it, saved and reopened the panel. The choice persisted. Player then returned USD 22 for two expenses and USD 5 for one. I checked that switching the parent cleared the old amount. A later 501-row run exceeded the configured client limit.

流程激活后，实际运行权限面板仍显示由所有者提供连接。我改为由仅运行用户提供，先确认再保存，刷新后重新打开面板核对。Player 随后返回两笔合计 22 美元和一笔 5 美元，切换父单后旧金额消失。随后用 501 笔验证了客户端 500 行上限以外的汇总。

## How did you rule out a truncated client total?

I placed 500 expenses of USD 1.25 and one of USD 7.31 on a separate draft. The Player displayed 501 rows and USD 632.31. A different draft returned only USD 987.65. Dataverse computed the aggregate and an independent query matched both results. The crop shows only the count.

我用空申请核实合法的零值，再用另一张单据核实隔离。旧分支的 5,000 行拒绝逻辑与这次服务端聚合属于不同路径。没有用这次结果推断并发写入时的一致性。

## Why check each month in Desktop?

The grand total matched while the date filter was ineffective. After restoring the relationship and fixing the measure, all 48 populated months reconciled against the source rows.

总额正确时，每月仍可能显示相同总额。修复后按月份、部门和数据来源逐组对账，确认筛选确实生效。

## What did the simultaneous test prove? / 双会话实测证明了什么？

Two Player invocations were 472 ms apart. One caller succeeded. The other had to refresh, then received a stale-draft denial. I matched one snapshot, one approval claim, one native decision and one Manager history. Both sessions belonged to the same authorized account.

两个会话提交同一份申请的同一版本。数据库的唯一主键阻止重复写入。审批人只确认一次，随后我核对了申请版本、历史和通知意图。这项测试没有验证四个身份之间的权限隔离。

## Is the budget safe under concurrency? / 预算并发是否完全解决？

I changed the isolated department budget by one cent between the reads. The flow detected the change and refused submission. Two distinct requests could still consume the same remaining amount. A production design should reserve funds within a transaction and release them on cancellation.

首次读取和提交前复查之间，测试预算减少了一美分。申请没有进入审批，预算已恢复。不同申请同时占用同一笔余额仍需要事务内预留和冲销。

## How do you avoid duplicate delivery? / 如何避免重复发送？

Claim the queue entry with the observed ETag before dispatch. A stale worker must reconcile. If the sender cannot establish whether the message left the system, keep the unknown state until an operator checks delivery. The QA fault adapter deliberately stops before external delivery.

发送前按读取到的 ETag 认领队列。只有能够确认尚未发送的失败才允许有限重试。发送结果不明时先核实投递记录。本轮没有向外部邮箱投递。

## Why did a successful import fail acceptance? / 为什么导入成功仍不能通过验收？

The service accepted the solution and returned the eight screen files. Player could not publish the document and Studio returned an opening error. I retained the working QA app, compared the exported files and tested the modern source layout. A functioning Player is a separate acceptance gate.

平台可以接受解决方案，却无法打开其中的应用。需要核对实际连接、控件和公式，再按角色逐页在 Player 操作。正式应用保持原样。

## What did export reveal about security? / 为什么导出后还要复核权限？

The pilot returned every requested table grant plus four Global SharePoint privileges per role. I checked direct and team assignments and held the pilot unassigned. Actual isolation requires independent users, a cross-owner denial test and a separate document test.

云端读回发现每个角色额外包含四项全局 SharePoint 权限。用户和团队分配查询均为空。下一步需要管理员复核实际权限，再用独立账号测试跨记录和文件直链访问。

## How did you prove recovery was automatic? / 如何证明恢复是自动执行的？

I compared two scheduled runs to the immutable Dataverse events. The first run waited for a known missing prerequisite, retried and wrote one internal receipt. The next run found it and recorded duplicate suppression. Both finished without manual resume. A mail provider was outside this test.

我核对两次计划运行及七条持久记录。首次运行自动等待、重试并写入一条内部回执，下一次运行识别已有回执并记录拦截。不能据此宣称邮件已送达。

## Why did you leave the security gate closed? / 为何没有开放四身份验收？

Each returned role contained four additional SharePoint privileges at Global scope. I verified zero user and team assignments. I would require an administrator to review inherited access, approve separate identities and validate direct record and file denials.

每个试点角色都出现了四项额外的全局权限。用户和团队分配均为空。要先复核继承关系，再用独立身份验证直链和数据访问。页面隐藏不能证明权限隔离。

## How did you validate the mobile view? / 移动端如何验收？

I measured the Player viewport at 846 physical pixels with 119 DPI and 175% browser zoom. This corresponds to 390 CSS pixels. The initial layout clipped controls. I retested the new version at the same width. Four employee-accessible views fit. Short dates, keyboard behavior and restricted views still need wider device and identity coverage.

实测窄窗口后发现两个页面操作按钮越界。修复后复测同一宽度，保留截图和控件坐标。当前结论仅适用于该浏览器和可访问页面。

## What does a green pipeline mean? / CI 通过能证明什么？

I matched the remote head to the authorized commit, checked the workflow result and reviewed the job steps. Later local experiments need their own approval and CI. A green build cannot establish tenant privileges or actual mailbox delivery.

远端提交与授权提交一致，打包和自动化检查都通过。后续本地改动未进入此次 CI。实际租户权限和邮箱投递仍需独立证据。
## Integrated QA interview follow-up

**为什么租户允许邀请，应用仍无法由来宾测试？ / Why can a guest still be blocked when invitations are allowed?**

邀请、许可证、环境访问、数据行授权和附件访问分别校验。实际环境限制了来宾，业务管理员也不应获得机构管理员权限。

Invitation policy, entitlement, environment settings, row authorization and file grants are separate checks. The measured environment blocked guest access. A business administrator needs no directory administration privilege.

**如何防止重复通知？ / How did you guard against duplicate messages?**

先持久认领，发送前的依赖缺失只重试一次。发送结果不明确时转人工核对，禁止自动重发。单独记录连接器接受与收件人确认。

Persist a unique claim first. Retry a missing precondition once. Hold uncertain sends for manual reconciliation. Record connector acceptance separately from recipient confirmation.

**如何解释本地打包通过而 Studio 拒绝导入？ / Why did Studio reject a package that PAC accepted?**

经典按钮不接受 AccessibleLabel。保留明确的按钮文本，补齐输入框标签及列表键盘焦点，并重新执行 Studio 检查和 Player 测试。

Classic buttons rejected AccessibleLabel. Use descriptive text, label the inputs and make galleries keyboard accessible. Repeat Studio validation and exercise the published Player.


## Recovery and mail evidence

**How would you prove the backup is restorable? 如何证明备份可恢复？**

I verify file hashes, reopen each package, replay all populated lookups and compare row values. A clean-target import, identity checks and Player runs are still required. 我核对哈希、逐包读回并重放外键。只有在获批空环境完成导入、身份隔离及页面验收后，才能确认云端恢复。See the [runbook](TRAVEL_DESK_RECOVERY.md).

**What did the message prove? 邮件证明了什么？**

The queue tag matched one received message, but the same account sent and received it. The amount was fixed. I would check the sender independently and require a fresh authorization for cross-account testing. 队列标识与唯一收件吻合，发件和收件却是同一账号。固定金额无法证明真实业务字段映射，跨账号复验需要另行授权。

**Why check two versions? 为什么核对两个版本？**

A policy ETag guards one row. A department version can serialize overlapping edits only if every writer participates and the version actually advances. 政策行版本只保护单行。只有所有写入路径都采用相同机制且部门版本确实递增，才能避免并发新增产生重叠区间。

## Scoped technical follow-up · 本地技术专项

**How do you avoid double delivery after a timeout? 发送超时后如何避免重复通知？**

Persist unknown with the observed ETag before the provider call. Retry only confirmed pre-send failures. A receipt can close the record after independent review. This revision used a fake transport. The earlier real email was sent through webmail.

调用前用 ETag 写入不确定状态。只有确认尚未发送时才允许有限重试。收件凭证经独立核对后可结案。本轮使用模拟传输，之前的真实投递来自网页邮箱。

**How do you protect a pending request? 如何保护待审批申请？**

Verify the real employee, manager and finance mapping. Check the version, claim, history and active task before reserving recovery. The service never fabricates an approver or changes a decision.

复核真实身份和路由，再核对版本、认领、历史和现存任务。恢复只发起受控交接，不代替审批人作决定。

**What does PAC verification establish? PAC 验证能证明什么？**

The readback matched the eight screens and scoped security package. OAuth binding, plug-in registration, independent sessions and actual mailbox delivery remain separate deployment gates.

本地读回确认八个页面和角色包一致。连接绑定、插件注册、独立身份和实际收件仍需在合法目标环境验证。
