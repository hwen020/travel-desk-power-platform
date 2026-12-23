# Travel Desk · 双架构

**Microsoft QA · 16/18 verified** (14/15 business, 2/3 supplemental). **Independent local QA · 18/18 equivalent scenarios passed** (15/15 business, 3/3 supplemental). The two totals use separate evidence.

[Local launch and release scope](LOCAL_LAUNCH.md) · [Evidence gallery](EVIDENCE_GALLERY.md)

![Runtime architecture](runtime.svg)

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
