# Interview Guide / 面试手册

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
