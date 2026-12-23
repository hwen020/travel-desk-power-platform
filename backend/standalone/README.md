# Travel Desk · PostgreSQL 独立运行

**Windows quick start.** [Launcher prerequisites and troubleshooting](../../docs/LOCAL_LAUNCH.md). Double-click Start-TravelDesk.cmd in the repository root. Use Stop-TravelDesk.cmd to close only the processes started by that launcher.

## D10. 运行独立版

独立版使用 Node 20.16、PostgreSQL 17、Edge，服务仅监听 127.0.0.1，面向同机合成数据测试。独立版不读取机构令牌、邮件或微软恢复包。

### 已初始化的本机

在项目根执行 `./backend/standalone/run.ps1 Check`。若服务未运行，请确保 PostgreSQL 端口 56483 已启动。需要时在单独的 PowerShell 前台执行 `./backend/standalone/run.ps1 Database`。另一个终端运行 `./backend/standalone/run.ps1 Web`，打开 http://127.0.0.1:8788/ 。已有实例不要重复启动。Ctrl+C 停止 Web。数据库可用 `./backend/standalone/cluster.ps1 stop` 正常关闭，先设置 TD_BIN 和 TD_HOME。

使用本机受保护 TD_HOME 中的 td_lab-accounts.json。employee、manager、finance、admin 为四个登录名，other 与 alternate 只用于负例。每个身份使用独立浏览器配置文件或独立浏览器上下文。同一配置文件下的普通标签页共享 cookie。密码均随机生成，不要粘贴到命令行、截图或仓库。管理账号只持有独立版业务权限。

### 空机安装

1. 解包后保留 backend 与 scripts 相邻。核验 SHA256SUMS.txt。使用 Node 20 或更高的兼容版本、受支持的本机 PostgreSQL 17 二进制文件，以及使用 UTF-8 的 PowerShell。新建仓库外的专用本地目录，限制为本机本人和 SYSTEM 可读写，不使用同步目录。设置 TD_HOME 指向该目录，TD_BIN 指向含 initdb、postgres 和 pg_ctl 的 bin 目录。专用路径不含空格。
2. 在包根执行以下步骤。init 会启动全新的回环数据库集群，若已有本项目集群则跳过该命令。不要将脚本指向其他业务库。

```powershell
npm.cmd ci --prefix backend --ignore-scripts --no-audit --no-fund
./backend/standalone/cluster.ps1 init
node backend/standalone/manage.mjs init td_lab
./backend/standalone/run.ps1 Web
```

3. PostgreSQL 服务端使用 SCRAM 和随机密码。cluster.secret 与 runtime.secret 留在受保护目录，前者仅供维护。应用使用 td_web，不能改 schema 或更新审计记录。001.sql 创建基础表，002.sql 分离账号与角色资格并记录任务创建时间。仅旧 v1 库运行 `node backend/standalone/manage.mjs upgrade td_lab`。服务要求 v2。
4. 登录 Employee Dashboard，点 New Travel Request，填写目的地、用途、日期与美元估算。Save draft 后在 Expense Items 添加、修改明细并附合成文件。文件最多 750000 字节。Submit 前按出发年度和部门加锁复查预算。金额内部使用美分。标准策略从 2025 年有效，单级阈值 USD 500，单笔上限 USD 5000，年度预算 USD 2000。金额超阈值或预算不足时追加财务。超上限、无有效政策、缺审批人或明细超过估算均拦截。
5. 在独立经理会话 Refresh，查看 Manager Approval。下载凭证，退回或拒绝必须填写原因。退回后员工在 Request History 选择 Continue → Edit request → Save draft → Resubmit。经理通过后符合条件的任务出现在 Finance Approval。每阶段仅一条历史，已处理任务不再授予审批人文件访问权。Inbox 仅显示本人的站内通知。
6. 管理员进入 Policy Management 操作政策及 Application access。只能撤销或恢复预置非管理员角色的资格，不支持自授管理员。Audit History 显示部门指标、月度趋势和审计。重试耗尽后，排除故障再点 Retry delivery。Refresh 重新加载，不自动覆盖正在编辑的表单。

### D10.1 共享服务和验证入口

`server.mjs` 保留 Entra 和旧 QA 入口。独立进程复用 HTTP 服务、错误结构、evaluatePolicy、validatePolicyWrite、authorizeCase、operationId、queueFailure 和原演示组件。POST /login、/logout、/state 使用 JSON。业务 POST /travel-qa/command 保留 command 和 result 字符串封装，要求同源、有效 cookie、X-Travel-Client 设为 desk，修改请求附唯一 Idempotency-Key。独立命令为 draft、expense、receipt、submit、decide、policy、access、retry。按服务端会话选取身份，策略、审批与数据读取分别受限。此入口不兼容直接导入 Canvas 的完整 Execute 契约。

```js
const request = {op:'submit',id:trip.id,rev:trip.rev}
const response = await api('/travel-qa/command',{command:JSON.stringify(request)},crypto.randomUUID())
```

保留同一用户操作的幂等键以处理网络重试。收到冲突后刷新，核对当前版本再决定是否重新编辑。应用不提供机构邮件转发、真实报销支付或公共互联网登录。

### D10.2 测试与备份

```powershell
node backend/standalone/manage.mjs backup td_lab fresh.json
node backend/standalone/manage.mjs restore td_rehearsal_ui2 fresh.json
$env:TD_DATABASE='td_rehearsal_ui2'
node backend/standalone/browser.mjs
node backend/standalone/manage.mjs restore td_rehearsal_api2 fresh.json
$env:TD_DATABASE='td_rehearsal_api2'
node backend/standalone/integration.mjs
```

以上 fresh.json 应来自新建的空业务库。浏览器脚本另需测试依赖 Playwright 和本机 Edge。源码仓库已有 Playwright，独立解包测试可在包根单独安装。两个测试库不能共用。演练库使用 td_rehearsal_ 前缀，禁止在正式库运行。备份和校验文件、口令、数据库目录均不可公开。验证后清除当前终端中的 TD_DATABASE 环境变量，避免误用演练库。
