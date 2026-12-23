# Architecture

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

## Where the trust boundary sits

```text
Employee → Canvas → caller-scoped validation → Dataverse draft and snapshot
                                              ↓
Native manager task → conditional finance task → decision history → audit
Expense → request lookup → isolated SharePoint item
Five CSV extracts → Power BI Desktop model
```

The published QA path used a caller-provided Dataverse connection. The separate local candidate adds a delegated service, guarded draft transaction, four role projections, and an ETag-controlled notification queue. A checked-in workflow definition is not proof that its connection was bound. Only an existing webmail exchange establishes the cross-account receipt.

The clean schema requires a separate destination. Original organization-owned tables cannot be made equivalent to user-owned rows through Canvas filters. The new guard checks writes at the service boundary. Native decisions remain in Approvals. A worker stores an uncertain result before sending and waits for evidence after ambiguous failures. See [technical gates](TECHNICAL_COMPLETENESS.md).

## Components

1. **Canvas App** — employee, expense, history, manager, finance, and policy screens.
2. **Dataverse** — normalized records, relationships, status values, audit records, and security roles.
3. **Cloud flows** — submission trigger, amount/department policy selection, approval stages, reminders, notifications, idempotency, and failure scope.
4. **Microsoft 365** — Outlook for notifications; SharePoint for travel evidence metadata and file storage.
5. **Power BI** — Desktop CSV import model with four relationships and monthly reconciliation.

## Data model

- `Department 1--* Employee`
- `Department 1--* Travel Policy`
- `Employee 1--* Travel Request`
- `Travel Request 1--* Expense Item`
- `Travel Request 1--* Approval Record`
- `Travel Request 1--* Audit Log`

The isolated Canvas QA probe validated a Travel Request with a generated Dataverse
GUID, a synthetic request number, Draft status, an amount of USD 10.00 and submission
version 0. For this sequential QA probe, looking up the synthetic request number before
creation allowed a repeat click to reuse the same row. This check does not establish
uniqueness under concurrent creation or flow-level idempotency.

## Approval lifecycle

| Dataverse table | Primary key | Key data used by the solution |
| --- | --- | --- |
| Employee | `td_employeeid` | Department and Manager lookups, work identity |
| Department | `td_departmentid` | Department identifier, finance routing |
| Travel Request | `td_travelrequestid` | `td_name` request number, `td_status` Choice, `td_submissionversion` integer, `td_lastflowrunid` text, expected amount, dates and policy/employee lookups |
| Expense Item | `td_expenseitemid` | Travel Request lookup, amount and evidence metadata |
| Travel Policy | `td_travelpolicyid` | Scope/department lookup, activation, approval threshold and request cap |
| Approval Record | `td_approvalrecordid` | Travel Request lookup, stage and decision Choices, responder object ID, approval date and comment |
| Audit Log | `td_auditlogid` | Travel Request lookup, action, run ID, correlation ID, severity and event time |

Primary identifiers are GUIDs. The authoritative field names and types are
in `src/solution/src/Entities`. QA drafts use synthetic amounts, destinations
and policy records. Player changes Draft version 0 to Pending Manager version 1.
A flow claim records the run ID. Subsequent stages re-read request state and
version, write outcome history, then update final state and write audit events.
The isolated submission service already persists a per-version snapshot primary
key. A new source-only approval candidate creates a stable claim GUID before
the run-ID update and assigns distinct deterministic primary GUIDs to Manager
and Finance history rows for each version. The candidate is locally tested;
cloud import, concurrent collision and recovery verification remain pending.

`Draft → Pending Manager → Approved` for amounts at or below the configured single-approval threshold.  
`Draft → Pending Manager → Pending Finance → Approved` for higher amounts or over-budget cases.  
Any stage may produce `Returned` or `Rejected`; a returned request receives a new submission version and idempotency key when resubmitted.

## Trust boundary

### Four-account acceptance design

The imported role definitions and live approval routing are available. Independent
row isolation remains **BLOCKED**. The current Dataverse project tables are
organization-owned and their table privileges use Global depth. The live QA approval
used one authorized identity for both stages.

| Role | Intended access | Required negative check |
| --- | --- | --- |
| Employee | Create and edit own Draft/Returned requests and expenses; read own history | Cannot read another employee's requests or apply approval transitions |
| Manager | Read assigned requests and respond to Pending Manager | Cannot approve another manager's request or a Pending Finance request |
| Finance | Read assigned finance requests and respond to Pending Finance | Cannot approve before Manager or modify the submitted amount |
| Admin | Maintain policies and role routing; inspect audit as assigned | Cannot act as a pending approver without that separate role/assignment |

In a separate development environment, provision four independently signable
accounts with applicable entitlements. For row isolation, use user/team-owned
tables with Employee ownership and access-team grants for each assigned Manager
and Finance reviewer. Use business units for department boundaries only where
department-wide access is required. If the platform cannot change the existing
table ownership, migrate the synthetic fixture to replacement QA tables with
the required ownership and preserve lookup mappings. Keep reference data
read-only for non-admin roles and protect audit/history writes using the flow
service identity. Assign roles under Power Platform admin center → Environment →
Settings → Users + permissions. Test allowed and forbidden reads and writes as
each principal through both Player and the Dataverse API. Canvas visibility is
for usability. The flow must verify the responder and re-read the current
request state/version before writing history or changing status.

Canvas controls improve user experience but are not the authorization boundary. Dataverse table privileges and role assignment enforce read/write permissions. Cloud flows use connection references rather than embedded user-bound strings. Audit events include a correlation ID and flow-run ID.
