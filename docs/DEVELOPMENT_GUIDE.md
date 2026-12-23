# Development Guide

**Windows deployment update.** [One-click start, stop and isolation checks](LOCAL_LAUNCH.md). Stop only launcher-owned processes. Keep credentials and restore snapshots outside the public release.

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

![S125](evidence/independent-125.png) ![S130](evidence/independent-130.png)

---

## D9. 本机运行与边界

Node 20.16 已验证。独立目录仅安装锁文件内的运行依赖，保留同级 scripts。先在项目根运行以下 PowerShell。TD_STATE 必须指向专用的、受保护的、可持久保存的本地文件路径。不要放入仓库、云盘或临时共享路径。

```powershell
npm.cmd ci --prefix backend --ignore-scripts --no-audit --no-fund
node --test backend/test.mjs
$env:TD_MODE='synthetic'
$env:TD_STATE=Join-Path $env:LOCALAPPDATA 'DevelopmentEvidencePrivate/projects/travel-desk/local-api.state'
$env:PORT='8787'
node backend/server.mjs
```

另一个终端执行 `Invoke-RestMethod http://127.0.0.1:8787/travel-qa/health`。预期 ok 为 true，mode 为 synthetic。Ctrl+C 正常退出。测试使用动态回环端口并生成临时 RSA 签名密钥，测试进程内部以合成身份发起真实 fetch。独立进程不提供发令牌路由，不打印令牌。匿名命令应得 401。运行已授权的合成调用示例可参照 test.mjs 的 fixture、send 和 hit。无需微软连接。请勿将本机模式作为外部服务。

### D9.1 线路与输入

|路径（均加 /travel-qa）|方法|请求|结果|
|---|---|---|---|
|/health|GET|匿名|存活与模式，不证明云端可用|
|/command|POST|command 字符串|result 字符串，内层 ok 与业务数据|
|/roles|GET|当前身份|自身角色及申请，指定管理员可看全部|
|/roles/request|POST|role|待审申请 id|
|/roles/decide|POST|id、approve 布尔|Granted 或 Rejected|
|/approvals/reconcile|POST|id 为 held 任务键|授权管理员对账后的 phase|

```js
const body = {command: JSON.stringify({op:'inbox'})}
const res = await fetch(origin+'/travel-qa/command',{
  method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+delegatedToken},
  body:JSON.stringify(body)
})
const reply = JSON.parse((await res.json()).result)
if (!res.ok || !reply.ok) throw Error(res.headers.get('X-Correlation-ID'))
```

Canvas 原来的 `ParseJSON(TravelDeskQA.Execute({command:JSON({op:"inbox"})}).result)` 保持不变。非 2xx 走原有 IfError。D8.1 逐项列出控件。新增接口不要求修改原 16 个控件。命令层禁止额外属性，角色和审批响应人均从服务器取。请求最大 16 KiB，command 最长 4096 字符。ID 使用小写 GUID。政策金额以美分传入。配置绑定员工、部门两个 ETag。错误 400/413/415 表示输入错误，401 令牌无效，403 无权限，409 版本或幂等冲突，422 业务规则未满足，502/503 上游失败或需对账。每次 HTTP 应答有 X-Correlation-ID。按关联值从受保护的 log 找请求，按业务键核对任务与历史。日志不保存令牌或请求正文。

### D9.2 真实部署前置条件

1. 复制 scope.example.json 和 env.example 至保管区。在不同于源组织的获准隔离目标中取得明确委托。先核对许可、DLP、数据驻留和工作负载授权。布尔项只能反映真实审核结论。不要为通过预检手动伪造批准。区分 environment、org、source、serviceUser 和 operator。前者为平台环境，后三类标识分别涉及组织和 Dataverse 用户。
2. 在 Entra 应用注册中分别配置 API、连接器客户端和服务主体。API 使用 v2 访问令牌，公开 api://API_APP_ID/execute。客户端申请该委托范围，按连接器生成的回调 URL 完成注册。API 获准后向 Dataverse 进行 OBO，后台身份仅取得目标 Dataverse 和私有网关所需权限。TD_TENANT、TD_API_ID、TD_CONNECTOR_ID、TD_WORKER_ID、TD_GATEWAY_ID 分别为租户与这些注册的 ID。TD_API_SECRET 和 TD_WORKER_SECRET 由获批的秘密存储注入。连接器自身的客户端秘密只在受管界面录入。服务检查固定租户 JWKS、RS256、签发人、受众、azp、oid、scp、过期与令牌时长，再按 WhoAmI 交叉核对。参考[微软 OBO](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow)。
3. 配置 origin 为目标 Dataverse HTTPS 根、gateway 为受管 Azure API Management 的 /travel-qa 根，人员映射示例为 `people[oid]={role,employee,department}`，roles 按角色提供已审核 Dataverse 角色 ID，actor 是已有业务管理员。补齐 adminRole、department、currency、employees、requests。allowedRoles 按申请人 OID 指定可申请角色，仅用于专门配置的测试人员。配置完整性由启动检查与各操作实时校验共同保障。
4. 以 TD_MODE=entra、TD_SCOPE 指向已审配置、TD_STATE 指向专用持久卷启动单实例。默认仅绑定回环。通过授权 TLS 入口提供 HTTPS，限制来源、请求速率与日志访问。任何外部公开部署须事先授权。不要为本方案打开校内环境或转发本机端口。

### D9.3 连接器和解决方案

运行 `node backend/connector.mjs backend/connector` 生成 apiDefinition.json、apiProperties.json、commands.json、settings.template.json、gateway.json 和审批操作模板。Swagger 保留外层字符串格式。commands.json 描述嵌套契约。在隔离目标先建单独的 td_QA 前缀连接器解决方案。使用已有官方 PAC 登录，核对当前操作者和目标。以下示例参数由受保护配置提供。

```powershell
$params=@{ScopeFile=$scopePath; PrivateDirectory=$out; HostName=$approvedApiHost; Tenant=$tenant; Api=$apiId; Client=$clientId}
./backend/Bind-Connector.ps1 -Step Prepare @params
# 取得该目标操作授权后，由保管系统短时注入 TD_TARGET_TOKEN 供目标 WhoAmI 读回
./backend/Bind-Connector.ps1 -Step Create @params
# 完成 OAuth 后，单独审核消费端 Solution 的哈希与连接标识
./backend/Bind-Connector.ps1 -Step Bind @params -ConnectorId $customId -ConnectionId $connection -TargetSolution $package
```

Prepare 仅生成私有配置。Create 使用 pac connector create，创建后在 Power Apps 自定义连接器的 Security 填入经批准的 OAuth 参数并核对回调，Test 中先验证 Health，再授权只读命令。不要重试结果不明的创建。另建消费端解决方案，增加环境变量 td_QAServiceOrigin 与连接引用 td_TravelDeskQAService，绑定该自定义连接器的新连接。Studio 数据面板引用 TravelDeskQA。确认导出包包含这两个组件，并将 connectorId、connectionId、targetSolutionHash 写入审核副本后才执行 Bind。脚本调用 pac solution import --settings-file。模板不会向既有应用包自动添加缺失组件。禁止使用 Outlook 引用。参考[PAC 连接器命令](https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/connector)。

### D9.4 审批网关与恢复

私有网关只接受获准工作负载的 POST /travel-qa/approvals/create 和 /lookup。按 gateway.json 限定输入和输出。不得把这两条路径暴露成 Canvas 的决策接口。根据真实目标的[微软审批连接器](https://learn.microsoft.com/en-us/connectors/approvals/)完成以下操作。

1. 校验权限、组织、申请版本、状态、ETag、阶段和审批人，按 key 在持久表条件创建唯一认领。若已存在只读回。不能与旧自动触发 Flow 同时拥有创建权。
2. 根据服务端 principal 查有效的批准人员。使用 approval-action.template.json 作为 Create an approval 的动作候选，关闭通知、重新分配与自动重发。取得任务 ID 立即按键保存，返回 Pending 和毫秒时间戳 expires。创建结果不明时只查已有认领与平台运行记录。
3. 由受保护 Flow 使用 Wait for an approval 获取原生结果。仅从微软原始响应提取 responder.id，限定单响应、任务、审批人、版本、阶段和环境一致，再保存结果。Basic 使用 Approve 或 Reject。Return 需明确配置自定义响应后才启用。lookup 不接收客户端决策。网关模板与适配器已经交付，远端 Flow 与 APIM 仍须在获准环境内创建及绑定。
4. 服务每 30 秒轮询，也在打开任务列表时刷新。审批通过按提交快照中的 f 决定是否进入财务。申请条件更新、唯一阶段历史和审计走同一 changeset。失败只按键对账，连续三次失败进入 held。管理员调用 reconcile，确认后读回最终状态。不得直接改申请状态或重发任务。

### D9.5 独立托管判断

本机回环服务已运行。[Render 免费服务文档](https://render.com/docs/free)说明空闲 15 分钟会休眠，文件系统是临时的。因此免费实例仅适用于经授权的无敏感数据短时演示评估，当前实现不适合用它承载持久认领、审计及持续轮询。若以后获准使用独立宿主，需可靠持久存储、单实例排他锁、持续工作进程和 TLS。多实例前改用有唯一约束和事务锁的共享数据库。本轮没有登录或部署 Render。

![S123](evidence/api-smoke.png)

---

## D8. 隔离服务绑定复核

### D8.1 定位请求

在 Studio 的树视图选下表控件及属性。候选版和解包重建版相同。共 16 个调用点，9 个 op。OpenAPI 的 `Execute` 使用 `POST /travel-qa/command`。请求字段 command 和响应字段 result 均为字符串，内部再编码 JSON。例如请求 `{"command":"{\"op\":\"audit\"}"}`。客户端解码后检查 ok，失败时显示 reason。遇到 RECONCILE 先核对服务端结果，禁止盲目重放。下表是运行时代码契约，尚无线上响应。

|序号|页面|控件|属性|命令|输入与结果|
|---|---|---|---|---|---|
|1|AuditHistory|AuditHistory|OnVisible|audit|按授权关联键过滤 → items|
|2|AuditHistory|btnAuditHistoryRefresh|OnSelect|audit|按授权关联键过滤 → items|
|3|FinanceApproval|FinanceApproval|OnVisible|inbox|按调用方过滤 → items|
|4|FinanceApproval|btnFinanceApprovalRefresh|OnSelect|inbox|按调用方过滤 → items|
|5|FinanceApproval|btnOpenFinanceApprovals|OnSelect|open|id、approval → 受限原生审批 url|
|6|ManagerApproval|ManagerApproval|OnVisible|inbox|按调用方过滤 → items|
|7|ManagerApproval|btnManagerApprovalRefresh|OnSelect|inbox|按调用方过滤 → items|
|8|ManagerApproval|btnOpenManagerApprovals|OnSelect|open|id、approval → 受限原生审批 url|
|9|PolicyAdministration|PolicyAdministration|OnVisible|policies|按部门与 QA 前缀过滤 → items|
|10|PolicyAdministration|btnPolicyAdministrationRefresh|OnSelect|policies|按部门与 QA 前缀过滤 → items|
|11|PolicyAdministration|btnQAEdit|OnSelect|policy read|change.operation=read、id → policy|
|12|PolicyAdministration|btnQALoad|OnSelect|mapping|id → employeeOid、manager、financeOid 与版本|
|13|PolicyAdministration|btnQAMap|OnSelect|configure|id、employeeOid、manager、financeOid、department、etag、deptTag → proof|
|14|PolicyAdministration|btnQARecover|OnSelect|recover|id → key|
|15|PolicyAdministration|btnQASave|OnSelect|policy create/update|change 内的操作、标识、金额、阈值、有效期、启用值和版本 → saved 或冲突|
|16|RequestHistory|btnSendDraft|OnSelect|submit|id → submitted、requestId|

### D8.2 运行边界

`qa-runtime.mjs` 提供命令处理。`qa-host.mjs` 仍需 HTTP 宿主、令牌验证和真实凭据提供者。应先核实签发者、受众、租户、作用域和调用人对象 ID，再按委托身份访问 Dataverse。禁止信任客户端角色。inbox 与 open 依赖授权任务投影，open 只返回唯一匹配的原生审批链接。还需接通任务同步、原生恢复服务及回执对账，不能用历史一次性 Flow 代替。政策事务日志按政策 ID 关联，当前 audit 查询按申请和部门限定，上线前需验证授权政策日志可见且不跨部门。

### D8.3 部署顺序

先确认隔离目标及运营方授权。将批准的组织、来源、人员、部门、申请及网关填入受保护配置。`assertHost` 拒绝同一组织，源环境中另建一个应用仍不符合候选条件。保持阻断直至有合规目标。在 Entra 的应用注册中核实 API 与客户端、委托范围和回调地址。当前账号拥有的应用为空，不能由此排除他人管理的应用。按[官方说明](https://learn.microsoft.com/en-us/connectors/custom-connectors/azure-active-directory-authentication)配置授权，凭据只放受管存储。

在 Power Apps 的目标解决方案中导入自定义连接器定义，将 replace.invalid 换成获批 HTTPS 服务地址，核查 DLP、授权和许可。新建连接并绑定对应连接引用，核对 Dataverse 目标。Studio 数据面板添加 TravelDeskQA，刷新 Execute，先以合法身份验证只读命令。现有 td_TravelDeskQAOutlook 绑定 shared_office365，不能承接此请求。

---

## D7. 两笔真实审批与五屏重建

### D7.1 从历史决策定位实际路由

先在受保护的合成数据中把 Approval Record 的请求 Lookup 连接到申请，再查 Employee 和 Department。早期 USD 1,200 的 Alex Example 属于 Research Services，经理 Lookup 指向 Jordan Example。三条种子员工的对象值都是 synthetic 占位符，部门未设置财务对象。USD 91、95.50 与此次两笔使用 QA Employee Acceptance 测试员工和部门，经理与财务映射为空。核对审批历史中的实际响应人可知，高低额案例都使用同一获授权测试账号。高额的 Finance 是第二个原生审批阶段。

Power Automate → Solutions → 历史隔离 Flow → 查看定义。StartAndWaitForAnApproval 的 assignedTo 由测试配置给定，未查人员表。旧 Dataverse webhook 固定在已结案记录。当前页面提交走独立验证流程，仅写 v1 和快照，不会触发该旧记录的审批。不能重新提交或改写状态来触发。

### D7.2 恢复仅限已核准的一次操作

1. PAC 确认组织。按两个主键 FetchXML 读申请、审批历史及审核快照，要求 Pending Manager v1、金额与快照一致、无已有任务与认领。核对已授权操作者以及 Standard approvals 和 Dataverse 两个连接，禁用通知和转派。此次授权已用完，不得再执行。
2. `scripts/qa-resume-manager.mjs` 复用原 Flow 的 Claim、Update、Start and wait、Manager readback、History 和 Final。为每笔重新计算 operationId。新 Recurrence 串行，每小时检查，入口只开放 30 分钟。阈值不低于金额、未超预算、财务标志为 false 才继续。意外财务分支立即停止。创建认领在原生任务之前，失败后先查询历史，不盲目重试。
3. 导入独立 Solution，按新别名核对连接 ID。在 My flows 分别打开对应 Flow。Approvals → Received 核对申请名、v1、金额和禁用转派。按授权各一次 Approve → Confirm。不要直接更新申请。审批返回后核对运行号、状态、金额、部门、员工、响应数量、邮箱和实际响应人对象 ID。

```text
@workflow()?['run']?['name']
@first(body('Start_and_wait_for_an_approval')?['responses'])?['responder']?['id']
@first(body('Start_and_wait_for_an_approval')?['responses'])?['responseDate']
```

4. 查看原生回执 S121。重新加载 Player → Request History，核对 S122 与 Dataverse、审批历史和审核日志。两笔通知意图仅保留，不调用邮件。停用两个临时 Flow 并查 Draft。本次是单身份 QA 业务验证，无法证明不同身份间的隔离。

### D7.3 修复 PAC 读回只验证一份源码的问题

旧 SourceCode 路径保留了不同步的历史控件规则。Manager、Finance 和 Audit 各新增一个 Reload，经理与财务的 Open 需要服务检查。Policy 从当前云端移除五个旧表单控件并增加 33 个分面控件。History 当前已有提交按钮，旧候选的控件层缺此按钮。当前版本与旧候选的差异不能混合计数。

```powershell
pac canvas download --name "Travel Desk Integrated QA" --file-name $CloudApp
./scripts/Test-TechnicalCandidate.ps1 -Source $PrivateSource -CloudApp $CloudApp -Output $NewPrivateDirectory -SigningKey $Key -SdkDll $Sdk
python scripts/qa_canvas_merge.py release "$NewPrivateDirectory/candidate.msapp" "$NewPrivateDirectory/pages/Src"
```

脚本在新的保护目录中用 PAC 兼容布局读取云端基线，按控件名投影显式属性并保留未修改的默认值。仅移除旧审计直读引用，保留实际费用验证 Flow。遇到 #CopilotOverlayLabel 时需要给属性名加引号，避免被解析为注释。Gallery.OnSelect 由 galleryTemplate 保存，必须在该节点比较。再用 SourceCode 解包、重打包。兼容布局已弃用，PA2001 提示编辑过源码，不能跳过 Studio 验证。[微软源码说明](https://learn.microsoft.com/en-us/power-apps/maker/canvas-apps/power-apps-yaml)

最后一条命令在缺少服务时预期非零。仅在获得合规宿主后，在 Power Apps → Custom connectors 导入已替换占位地址的接口定义，配置委托 OAuth 和重定向 URI，在隔离 Studio → Data 添加 TravelDeskQA。实际核对 WhoAmI、租户、业务映射和角色，重下包并重跑。连接器名字存在本身不能证明授权。

---

## D6. 用一次合成事件核验自动投递及修复应用警告

1. 进入管理中心 → Manage → Environments 核对来源。微软的[开发环境弃用说明](https://learn.microsoft.com/en-us/power-platform/important-changes-coming)将此阶段定义为预警。用 PAC org who 比对组织，再查指定申请、快照、员工和部门，不在其他组织试写。两条均为 Employee、Pending Manager、v1，经理 Lookup 和财务对象为空。不能把测试收件人当作审批人。
2. Power Apps → Connections → New connection → Outlook.com，选择已授权个人账号。比较连接列表的 ID 差集，只有一条新增 Connected 才继续。保留 Manager 旧连接。用新的别名分别绑定 Dataverse 和个人邮件，导入后读回两个 connectionreference。不要从 Owner 推断发件人。
3. 从受保护的 QA 脚手架创建仅一个 Flow 的独立非托管 Solution。`scripts/qa_snapshot_outbox.py` 的 build 需要一次性批准、固定合成主键和申请名、原测试主题和 Message-ID、两个连接 ID、收发件人。只在保护目录生成。此授权已消耗，不可重新运行发信。本次受控轮询处理已有的真实提交快照，未启用全局触发器。
4. Power Automate → My flows → TD-QA-SnapshotOutbox。Recurrence 每两分钟串行运行，窗口 25 分钟。Snapshot 读原审核快照，Request 读申请。对照动作类型、金额、主键、名称、状态 795710001、版本 1 和启用状态。先按事件键条件创建队列，再核验旧合成邮件，唯一键冲突即停止。金额由服务端动态格式化。

```text
@formatNumber(body('Live')?['td_estimatedamount'],'0.00','en-US')
@first(body('Proof')?['value'])?['To']
@workflow()?['run']?['name']
```

5. 第一次误读 ToRecipients，进入 HELD。按[连接器返回结构](https://learn.microsoft.com/en-us/connectors/outlook/)改读 To。1.0.0.2 在同一队列、同一连接且没有认领的前提下仅补查一次。GetEmailsV2 限定 SentItems、旧合成主题和最多两条。条数必须为一，From、To、Subject、InternetMessageId 必须匹配。Verified 后才创建 Claim，再读 Live 校验未变。SendEmailV2 仅一处，retryPolicy 为 none。成功写 Accepted，超时或失败写 Uncertain，有认领无回执也必须人工对账。禁止删除原认领来重试。
6. Manager → All folders 搜索唯一申请号 → More message actions → View → View message source。逐字段比对，受保护核验程序把消息头哈希、正文、队列与运行号关联。下一轮观察 Duplicate 后关闭流程，PAC 查 Draft，再从 Solutions → See history 复核 Export Success，见 S111、S118。
7. Studio → 隔离 Integrated QA → App checker → Data source → Unused data sources。先下载 .msapp，检查全部公式无引用。Data → Documents、Approval Records 各自的 More options → Remove。保留 Audit Logs、凭证链接及原生审批服务。保存并只发布此 QA 应用，重新下载对比 Src 和 DataSources。见 S119–120。八屏逐一选中，无公式错误，Performance、Accessibility、Data source 均显示 No errors found。
8. 若部署候选页，必须先解决服务依赖。在批准目标绑定 TravelDeskQA 后，用 Studio 从控件源逐页重建并保存，重新下载，执行 `python scripts/qa_layout_check.py <private.msapp>`。旧 bound.msapp 有五屏控件差异，禁止直接发布。不要手改内部 JSON。

## D1. 先选账号、环境和交付路径

从个人练习到隔离验收的顺序是身份与环境、数据与权限、页面、流程、附件、报表、部署和回归。每个步骤先看目的，再按入口配置，最后用右列决定能否继续。本轮只有本地候选。原环境的 Maker 和数据读取仍可用，管理中心实际显示 Suspended。不能以菜单可点击作为发布授权。下方历史记录按发生时间保留，涉及旧修订时以版本和运行证据区分。

|步骤与目的|入口与操作|配置、实现|预期、验证和故障处理|
|---|---|---|---|
|1 区分应用用户和邮件用户|在 Microsoft 登录页核对组织目录。在 Power Apps Maker 右上角打开账户及环境选择器|使用已有合法工作或学校账号。个人 Outlook 只用于独立连接。不要把业务 Admin 当作目录管理员|环境名称和目录都匹配才继续。目录不符时切换现有登录身份，保留其他会话。无授权环境则只构建离线包|
|2 建立边界|Power Platform 管理中心 → Manage → Environments → 选择目标 → Details、Settings → Users + permissions|核对状态、类型、组织 GUID、区域、币种 USD、Dataverse、DLP 和许可证。仅获准时在新隔离目标执行|用 `pac org who` 核对同一组织和操作员。暂停、无容量或不允许连接器时停止写入。记录错误，禁止降低全局策略|
|3 建立解决方案|Maker → Solutions → New solution → New publisher|显示名 Travel Desk Scoped QA，前缀 td，唯一名 TravelDeskScopedQA。原解决方案仅作历史参考|在 Objects 检查发行者和版本。创建前先查七个逻辑名是否已存在。冲突时停止，不覆盖已有表|
|4 准备 OAuth|Maker → More → Connections → New connection，逐个选择 Microsoft Dataverse、SharePoint、Outlook.com 或 Office 365 Outlook|在登录窗口核对账户和目标租户。使用已批准的最小权限。组织邮箱和个人邮箱分别授权|Details 确认 Connected，再检查实际账户、授权范围和连接所属环境。只显示 Owner 时不能证明发件人。无真实发信授权时停止在此处|
|5 固定引用|目标 Solution → New → More → Connection reference|每个连接器建立独立引用，绑定新环境中的实际连接。对 Power Apps 调用流在 Details → Run-only users → Edit 将 Dataverse 选为 Provided by run-only user|保存后重新打开并读回。导出的 invoker 字样不能单独证明持久化。401 时检查调用者有无访问目标表、连接是否绑定错误、是否引用旧 Flow|

## D2. 先建立数据和最小权限

1. 在目标 Solution → New → Table → Advanced properties 创建部门和政策两张组织拥有表。先建立部门，再创建员工、申请、费用、审批历史、审计五张 User or team 表。选择 M2 对应主名称列，平台生成 GUID 主键。若从签名候选包导入则只比对，不重复手工建表。
2. Tables → 选择表 → Columns → New column。先填 Display name、Schema name、Data type、Required，再填最大长度、精度或选项。用 M2 字典和下方历史选择值表逐列核对。金额使用 Money 两位小数，日期字段按实际元数据处理时区。不要向 _base 列写外币换算值。保存后 Publish，并从另一会话读回值与类型。
3. Columns → New column → Lookup → Related table。先连 Employee → Department，再连 Employee → Employee 作为 Manager。申请连员工、部门和政策。费用、审批、审计连申请。Relationships → Many-to-one 确认引用字段和导航属性。保存子记录，再从父行反查。若绑定失败，使用 EntityDefinitions 读取真实 EntitySetName，禁止用英文单复数猜测。
4. 在 Settings → Users + permissions → Security roles 检查角色深度，按数据手册末尾矩阵配置。先在空环境验证，不分配旧试点角色。员工只操作自己的草稿，经理和财务读取当前分配投影。直接 Web API 也要验证拒绝。检查团队、继承以及额外 SharePoint Global 权限。发现越权时先撤销候选发布，保留角色差异。
5. 业务管理员进入 Policy Administration → Routing，输入批准的员工行 GUID，选择 Read mapping。核对资源租户对象 ID、部门、经理员工行、财务对象 ID 和当前版本。Save mapping 将关联与审计放在同一个变更集中。缺少真实映射必须阻断提交。不要把两个待审样本改成已批。

## D3. 创建画布与逐页配置

Maker → Apps → New app → Start with a blank canvas。使用响应式布局，关闭 Scale to fit 和固定纵横比。Data → Add data 连接本节公式实际使用的表。逐页用 New screen → Blank 创建下表列出的屏幕，按名称插入 Classic 控件和 Vertical Gallery。Tree view 选择控件，在公式栏左侧选择属性。下面的代码从本轮已读回候选提取。复制到 Studio 时移除 YAML 起始等号，保留英文区域的参数分隔符。高权限组件必须先绑定独立连接器并验证授权，未绑定时不能将打包成功视为页面可用。

App → OnStart 清空角色、设置忙碌标记并按资源租户对象 ID 查询员工。首次进入应用需运行 Run OnStart。找不到映射时应返回 Unassigned，优先检查员工行可见性和对象 ID，不允许按显示名降级。

```powerfx
=Set(varCurrentRole,"Unassigned");Set(varSending,false);Set(varSaving,false);Set(varActor,Lower(Text(User().EntraObjectId)));Set(varCurrentEmployee,If(!IsBlank(varActor),LookUp(Employees,'Entra Object ID'=varActor)));If(!IsBlank(varCurrentEmployee) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Set(varCurrentRole,Coalesce(varCurrentEmployee.'Application Role',"Unassigned")))
```


### D3.1 EmployeeDashboard

显示与角色相符的入口。分别配置 New、History、Manager、Finance、Policy 和 Audit 导航。直接跳转受限屏幕也必须复查角色。

验证与排错：确认未映射用户没有受限数据。空白时检查 Run OnStart、员工读取和角色拼写。

**btnHomeEmployeeDashboard** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 14 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**btnNew** · Classic/Button

布局和辅助属性：`X = 20 · Y = 88 · Width = Min(330,App.Width-40) · Height = 56 · Size = 18 · TabIndex = 0 · Tooltip = "New Travel Request"`。

Visible（控制可见范围，服务端仍复核） `=varCurrentRole="Employee"`

Text（用户可见内容） `="New Travel Request"`

OnSelect（单击后执行） `=Navigate(NewTravelRequest, ScreenTransition.Cover)`

**btnHistory** · Classic/Button

布局和辅助属性：`X = 20 · Y = 160 · Width = Min(330,App.Width-40) · Height = 56 · TabIndex = 0 · Tooltip = "Request History"`。

Visible（控制可见范围，服务端仍复核） `=varCurrentRole="Employee"`

Text（用户可见内容） `="Request History"`

OnSelect（单击后执行） `=Navigate(RequestHistory, ScreenTransition.Cover)`

**btnManager** · Classic/Button

布局和辅助属性：`X = 20 · Y = 88 · Width = Min(330,App.Width-40) · Height = 56 · TabIndex = 0 · Tooltip = "Manager Workbench"`。

Visible（控制可见范围，服务端仍复核） `=varCurrentRole = "Manager"`

Text（用户可见内容） `="Manager Workbench"`

OnSelect（单击后执行） `=Navigate(ManagerApproval, ScreenTransition.Cover)`

**btnFinance** · Classic/Button

布局和辅助属性：`X = 20 · Y = 88 · Width = Min(330,App.Width-40) · Height = 56 · TabIndex = 0 · Tooltip = "Finance Workbench"`。

Visible（控制可见范围，服务端仍复核） `=varCurrentRole = "Finance"`

Text（用户可见内容） `="Finance Workbench"`

OnSelect（单击后执行） `=Navigate(FinanceApproval, ScreenTransition.Cover)`

**btnPolicy** · Classic/Button

布局和辅助属性：`X = 20 · Y = 88 · Width = Min(330,App.Width-40) · Height = 56 · TabIndex = 0 · Tooltip = "Policy Administration"`。

Visible（控制可见范围，服务端仍复核） `=varCurrentRole = "Administrator"`

Text（用户可见内容） `="Policy Administration"`

OnSelect（单击后执行） `=Navigate(PolicyAdministration, ScreenTransition.Cover)`

**btnAudit** · Classic/Button

布局和辅助属性：`X = 20 · Y = 160 · Width = Min(330,App.Width-40) · Height = 56 · TabIndex = 0 · Tooltip = "Audit history"`。

Visible（控制可见范围，服务端仍复核） `=varCurrentRole="Administrator"`

Text（用户可见内容） `="Audit history"`

OnSelect（单击后执行） `=Navigate(AuditHistory,ScreenTransition.Cover)`


### D3.2 NewTravelRequest

创建 Draft v0。输入目的地、用途、两位金额与起止日期。btnSubmit 在这个屏幕只保存草稿，正式提交在 History。

验证与排错：金额 0、结束早于开始时应提示，合法草稿应出现在本人历史。失败检查日期类型、货币和政策日期。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,If(varCurrentRole="Employee",Reset(txtDestination);Reset(txtPurpose);Reset(txtAmount);Reset(dtStart);Reset(dtEnd),Notify("Access denied.",NotificationType.Error)),Notify("Access denied.",NotificationType.Error))
```

**btnHomeNewTravelRequest** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 14 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**txtDestination** · Classic/TextInput

布局和辅助属性：`X = 20 · Y = If(App.Height<540,80,100) · Width = Min(600,App.Width-40) · AccessibleLabel = "Destination" · HintText = "Destination"`。

txtDestination.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

Default（初始值或编辑回填） `=""`

**txtPurpose** · Classic/TextInput

布局和辅助属性：`X = 20 · Y = If(App.Height<540,126,170) · Width = Min(600,App.Width-40) · Height = If(App.Height<540,46,90) · AccessibleLabel = "Business purpose" · HintText = "Business purpose"`。

txtPurpose.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

Default（初始值或编辑回填） `=""`

**txtAmount** · Classic/TextInput

布局和辅助属性：`X = 20 · Y = If(App.Height<540,178,280) · Width = If(App.Height<540,App.Width-40,280) · AccessibleLabel = "Estimated amount" · HintText = "Estimated amount"`。

txtAmount.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

**dtStart** · Classic/DatePicker

布局和辅助属性：`X = 20 · Y = If(App.Height<540,224,350) · Width = If(App.Height<540,(App.Width-52)/2,280) · AccessibleLabel = "Departure date"`。

dtStart.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

**dtEnd** · Classic/DatePicker

布局和辅助属性：`X = If(App.Height<540,dtStart.X+dtStart.Width+12,If(App.Width<640,20,320)) · Y = If(App.Height<540,224,If(App.Width<640,408,350)) · Width = If(App.Height<540,dtStart.Width,280) · AccessibleLabel = "Return date"`。

dtEnd.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

**btnSubmit** · Classic/Button

布局和辅助属性：`X = 20 · Y = If(App.Height<540,274,dtEnd.Y+62) · Width = 240 · TabIndex = 0 · Tooltip = "Save Draft"`。

btnSubmit.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

btnSubmit.DisplayMode · 控制是否可操作

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !varSaving,DisplayMode.Edit,DisplayMode.Disabled)
```

Text（用户可见内容） `="Save Draft"`

btnSubmit.OnSelect · 单击后执行

```powerfx
=If(!varSaving,Set(varSaving,true);IfError(If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,With({amount:IfError(Value(txtAmount.Text),Blank())},If(IsBlank(Trim(txtDestination.Text)) Or IsBlank(Trim(txtPurpose.Text)) Or Len(txtDestination.Text)>150 Or Len(txtPurpose.Text)>500 Or IsBlank(amount) Or amount<=0 Or Round(amount,2)<>amount Or IsBlank(dtStart.SelectedDate) Or IsBlank(dtEnd.SelectedDate) Or dtStart.SelectedDate>dtEnd.SelectedDate,Notify("Complete the request. Amount must be positive and dates must be valid.",NotificationType.Error),Set(varPolicy,LookUp('Travel Policies',Active=true And Department.Department=varCurrentEmployee.Department.Department And 'Effective From'<=dtStart.SelectedDate And (IsBlank('Effective Until') Or 'Effective Until'>=dtEnd.SelectedDate)));If(IsBlank(varCurrentEmployee) Or IsBlank(varCurrentEmployee.Department),Notify("The signed-in employee and department must be configured.",NotificationType.Error),IsBlank(varPolicy) Or IsBlank(varPolicy.'Request Cap'),Notify("No active travel policy is configured.",NotificationType.Error),amount>varPolicy.'Request Cap',Notify("Request exceeds policy cap.",NotificationType.Error),Set(varNewRequest,IfError(Patch('Travel Requests',Defaults('Travel Requests'),{'Request Number':"TD-QA-PAGES-"&Left(Substitute(Text(GUID()),"-",""),18),Employee:varCurrentEmployee,Department:varCurrentEmployee.Department,Destination:Trim(txtDestination.Text),'Business Purpose':Trim(txtPurpose.Text),'Start Date':dtStart.SelectedDate,'End Date':dtEnd.SelectedDate,'Estimated Amount':amount,'Request Status':'Request Status (Travel Requests)'.Draft,'Submission Version':0}),Notify("The request could not be saved.",NotificationType.Error);Blank()));If(!IsBlank(varNewRequest),Notify("Draft saved. Submit through the validated approval service.",NotificationType.Success);Navigate(RequestHistory,ScreenTransition.Fade))))),Notify("Access denied.",NotificationType.Error)),Notify("Check history before retrying.",NotificationType.Error));Set(varSaving,false))
```


### D3.3 RequestHistory

先选本人草稿，再查看费用或提交。Run 返回 JSON，只有响应申请编号等于选中行才接受。

验证与排错：正式提交先检查路由，再调用事务。双击时忙碌锁只能改善体验，幂等由服务端负责。超时先读回原行。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,If(varCurrentRole<>"Employee",Notify("Access denied.",NotificationType.Error),false),Notify("Access denied.",NotificationType.Error))
```

**btnHomeRequestHistory** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 6 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**lblRequestHistoryTitle** · Label

布局和辅助属性：`X = 20 · Y = 58 · Width = App.Width-40 · Height = 40 · Size = 16`。

lblRequestHistoryTitle.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

Text（用户可见内容） `="Request History"`

**galRequestHistoryItems** · Gallery

布局和辅助属性：`X = 20 · Y = 100 · Width = App.Width-40 · Height = Max(80,App.Height-168) · TemplateSize = If(App.Width<420,112,82) · TabIndex = 0 · AccessibleLabel = "Request History" · DelayItemLoading = true`。

galRequestHistoryItems.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

galRequestHistoryItems.Items · 数据范围与过滤

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee),Sort(Filter('Travel Requests',Employee.Employee=varCurrentEmployee.Employee),'Created On',SortOrder.Descending),Blank()),Blank())
```

**lblRequestHistoryItem** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,2,2) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.'Request Number' & " — " & ThisItem.Destination`。

Text（用户可见内容） `=ThisItem.'Request Number' & " — " & ThisItem.Destination`

OnSelect（单击后执行） `=Select(Parent)`

**lblRequestHistoryStatus** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,56,40) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = Text(ThisItem.'Request Status') & " • $" & Text(ThisItem.'Estimated Amount')`。

Text（用户可见内容） `=Text(ThisItem.'Request Status') & " • $" & Text(ThisItem.'Estimated Amount')`

OnSelect（单击后执行） `=Select(Parent)`

**btnRequestExpenses** · Classic/Button

布局和辅助属性：`X = 20 · Y = App.Height-56 · Width = (App.Width-52)/2 · Height = 46 · TabIndex = 0 · Tooltip = "Expenses"`。

btnRequestExpenses.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

DisplayMode（控制是否可操作） `=If(IsBlank(galRequestHistoryItems.Selected),DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Expenses"`

btnRequestExpenses.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Set(varExpenseRequest,galRequestHistoryItems.Selected);Navigate(ExpenseItems,ScreenTransition.Cover),Notify("Access denied.",NotificationType.Error))
```

**btnSendDraft** · Classic/Button

布局和辅助属性：`X = App.Width/2+6 · Y = App.Height-56 · Width = (App.Width-52)/2 · Height = 46 · TabIndex = 0 · Tooltip = "Submit"`。

btnSendDraft.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

btnSendDraft.DisplayMode · 控制是否可操作

```powerfx
=With({q:galRequestHistoryItems.Selected},If(varCurrentRole="Employee" And !varSending And !IsBlank(q) And q.Employee.Employee=varCurrentEmployee.Employee And q.'Request Status'='Request Status (Travel Requests)'.Draft And q.'Submission Version'=0 And StartsWith(q.'Request Number',"TD-QA-PAGES-"),DisplayMode.Edit,DisplayMode.Disabled))
```

Text（用户可见内容） `="Submit"`

btnSendDraft.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,With({q:galRequestHistoryItems.Selected},If(varCurrentRole="Employee" And !varSending And !IsBlank(q) And q.Employee.Employee=varCurrentEmployee.Employee And q.'Request Status'='Request Status (Travel Requests)'.Draft And q.'Submission Version'=0 And StartsWith(q.'Request Number',"TD-QA-PAGES-"),Set(varSending,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"submit",id:Lower(Text(q.'Travel Request'))})}).result)},If(Boolean(reply.submitted) And Text(reply.requestId)=Text(q.'Travel Request'),Notify("Submitted for manager review.",NotificationType.Success),Notify(Coalesce(Text(reply.reason),"Check route and policy before retrying."),NotificationType.Error))),Notify("Check history before retrying.",NotificationType.Error));Set(varSending,false);Refresh('Travel Requests'),Notify("Select an editable draft.",NotificationType.Error))),Notify("Access denied.",NotificationType.Error))
```


### D3.4 ExpenseItems

按选中父申请加载明细。新增使用 Defaults，编辑使用原行。校验金额、日期和凭证编号，保存后重读服务汇总。

验证与排错：切换两个父申请比较总额。无父项先返回 History。公式错误优先查 ThisItem、选中项和 Lookup 类型，不能在控件自身循环引用 Selected。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,If(varCurrentRole<>"Employee",Notify("Access denied.",NotificationType.Error),Set(varEditingExpense,Blank());Reset(txtExpenseDescription);Reset(txtExpenseAmount);Reset(dpExpenseDate);Reset(txtReceiptReference);Refresh('Expense Items');Set(varBusinessParent,Blank());If(!IsBlank(varExpenseRequest) And varExpenseRequest.'Submission Version'=0 And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,IfError(With({r:ParseJSON('TD-QA-PolicyValidation-20261219'.Run("business-total|" & Text(varExpenseRequest.'Travel Request')).result)},If(Boolean(r.passed) And Text(r.requestId)=Text(varExpenseRequest.'Travel Request'),Set(varBusinessSum,Value(Text(r.total)));Set(varBusinessParent,Text(r.requestId)))),Set(varBusinessParent,Blank())))),Notify("Access denied.",NotificationType.Error))
```

**btnHomeExpenseItems** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = If(App.Height<540,3,14) · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**lblExpenseItemsTitle** · Label

布局和辅助属性：`X = 20 · Y = If(App.Height<540,51,82) · Width = App.Width-195 · Height = If(App.Height<540,30,50) · Size = 14`。

lblExpenseItemsTitle.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

lblExpenseItemsTitle.Text · 用户可见内容

```powerfx
=If(App.Height<540,"…"&Right(varExpenseRequest.'Request Number',8),If(IsBlank(varExpenseRequest),"Select a request from Request History","Expenses • " & varExpenseRequest.'Request Number'))
```

**lblExpenseTotal** · Label

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = If(App.Height<540,51,82) · Width = 155 · Height = If(App.Height<540,30,50)`。

lblExpenseTotal.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

lblExpenseTotal.Text · 用户可见内容

```powerfx
=If(!IsBlank(varBusinessParent) And varBusinessParent=Text(varExpenseRequest.'Travel Request'),"Total $"&Text(varBusinessSum,"[$-en-US]0.00"),"Total unavailable")
```

**galExpenseItemsItems** · Gallery

布局和辅助属性：`X = 20 · Y = If(App.Height<540,84,140) · Width = App.Width-40 · Height = If(App.Height<540,Max(62,App.Height-287),Max(100, App.Height-418)) · TemplateSize = If(App.Height<540,62,100) · TabIndex = 0 · AccessibleLabel = "Expenses for the selected request"`。

galExpenseItemsItems.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

galExpenseItemsItems.Items · 数据范围与过滤

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,If(IsBlank(varExpenseRequest),Filter('Expense Items','Expense Item'=GUID("00000000-0000-0000-0000-000000000000")),Filter('Expense Items','Travel Request'.'Travel Request'=varExpenseRequest.'Travel Request')),Blank())
```

galExpenseItemsItems.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,Set(varEditingExpense,ThisItem);Reset(txtExpenseDescription);Reset(txtExpenseAmount);Reset(dpExpenseDate);Reset(txtReceiptReference)    ,Notify("Access denied.",NotificationType.Error))
```

**lblExpenseItemsItem** · Label

布局和辅助属性：`X = 20 · Y = If(App.Height<540,0,10) · Width = Parent.TemplateWidth-40 · Height = If(App.Height<540,29,40)`。

Text（用户可见内容） `=ThisItem.'Expense Description'`

OnSelect（单击后执行） `=Select(Parent)`

**lblExpenseItemsStatus** · Label

布局和辅助属性：`X = 20 · Y = If(App.Height<540,29,50) · Width = Parent.TemplateWidth-40 · Height = If(App.Height<540,28,32)`。

Text（用户可见内容） `=Text(ThisItem.'Expense Date',DateTimeFormat.ShortDate) & " • " & Text(ThisItem.Amount,"$0.00")`

OnSelect（单击后执行） `=Select(Parent)`

**txtExpenseDescription** · Classic/TextInput

布局和辅助属性：`X = 20 · Y = galExpenseItemsItems.Y+galExpenseItemsItems.Height+8 · Width = App.Width-40 · AccessibleLabel = "Expense description" · HintText = "Expense description"`。

txtExpenseDescription.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

Default（初始值或编辑回填） `=Coalesce(varEditingExpense.'Expense Description',"")`

**txtExpenseAmount** · Classic/TextInput

布局和辅助属性：`X = 20 · Y = txtExpenseDescription.Y+48 · Width = (App.Width-52)/2 · AccessibleLabel = "Expense amount" · HintText = "Expense amount"`。

txtExpenseAmount.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

Default（初始值或编辑回填） `=If(IsBlank(varEditingExpense),"",Text(varEditingExpense.Amount))`

**dpExpenseDate** · Classic/DatePicker

布局和辅助属性：`X = txtExpenseAmount.X+txtExpenseAmount.Width+12 · Y = txtExpenseAmount.Y · Width = txtExpenseAmount.Width · AccessibleLabel = "Expense date"`。

dpExpenseDate.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

DefaultDate（日期回填） `=Coalesce(varEditingExpense.'Expense Date',Today())`

**txtReceiptReference** · Classic/TextInput

布局和辅助属性：`X = 20 · Y = txtExpenseAmount.Y+48 · Width = App.Width-40 · AccessibleLabel = "Receipt reference (optional)" · HintText = "Receipt reference (optional)"`。

txtReceiptReference.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

Default（初始值或编辑回填） `=Coalesce(varEditingExpense.'Receipt Reference',"")`

**btnExpense** · Classic/Button

布局和辅助属性：`X = 20 · Y = txtReceiptReference.Y+48 · Width = txtExpenseAmount.Width · TabIndex = 0 · Tooltip = If(IsBlank(varEditingExpense),"Add expense","Save expense")`。

btnExpense.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

btnExpense.DisplayMode · 控制是否可操作

```powerfx
=If(!IsBlank(varCurrentEmployee) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And varExpenseRequest.'Request Status'='Request Status (Travel Requests)'.Draft And varExpenseRequest.'Submission Version'=0,DisplayMode.Edit,DisplayMode.Disabled)
```

Text（用户可见内容） `=If(IsBlank(varEditingExpense),"Add expense","Save expense")`

btnExpense.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,With({amount:IfError(Value(txtExpenseAmount.Text),Blank()),description:Trim(txtExpenseDescription.Text)},If(IsBlank(varExpenseRequest) Or IsBlank(description) Or Len(description)>200 Or Len(txtReceiptReference.Text)>200 Or Round(amount,2)<>amount Or IsBlank(amount) Or amount<=0 Or IsBlank(dpExpenseDate.SelectedDate),Notify("Select a request and enter a description, positive amount and expense date.",NotificationType.Error),Refresh('Travel Requests');If(IsBlank(LookUp('Travel Requests','Travel Request'=varExpenseRequest.'Travel Request' And Employee.Employee=varCurrentEmployee.Employee And 'Request Status'='Request Status (Travel Requests)'.Draft And 'Submission Version'=0)) Or (!IsBlank(varEditingExpense) And varEditingExpense.'Travel Request'.'Travel Request'<>varExpenseRequest.'Travel Request'),Notify("Reload your own editable draft.",NotificationType.Error),IfError(Patch('Expense Items',If(IsBlank(varEditingExpense),Defaults('Expense Items'),varEditingExpense),{'Travel Request':varExpenseRequest,'Expense Description':description,Amount:amount,'Expense Date':dpExpenseDate.SelectedDate,'Receipt Reference':Trim(txtReceiptReference.Text)}),Notify("The expense could not be saved.",NotificationType.Error);Blank(),Notify("Expense saved.",NotificationType.Success);Refresh('Expense Items');Set(varBusinessParent,Blank());If(!IsBlank(varExpenseRequest) And varExpenseRequest.'Submission Version'=0 And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,IfError(With({r:ParseJSON('TD-QA-PolicyValidation-20261219'.Run("business-total|" & Text(varExpenseRequest.'Travel Request')).result)},If(Boolean(r.passed) And Text(r.requestId)=Text(varExpenseRequest.'Travel Request'),Set(varBusinessSum,Value(Text(r.total)));Set(varBusinessParent,Text(r.requestId)))),Set(varBusinessParent,Blank())));Select(btnNewExpense);Blank())))),Notify("Access denied.",NotificationType.Error))
```

**btnNewExpense** · Classic/Button

布局和辅助属性：`X = dpExpenseDate.X · Y = btnExpense.Y · Width = txtExpenseAmount.Width · TabIndex = 0 · Tooltip = "New expense"`。

btnNewExpense.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee And (true)
```

Text（用户可见内容） `="New expense"`

btnNewExpense.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Employee" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And !IsBlank(varExpenseRequest) And varExpenseRequest.Employee.Employee=varCurrentEmployee.Employee,Set(varEditingExpense,Blank());Reset(txtExpenseDescription);Reset(txtExpenseAmount);Reset(dpExpenseDate);Reset(txtReceiptReference),Notify("Access denied.",NotificationType.Error))
```


### D3.5 ManagerApproval

通过 inbox 加载本人当前经理任务。选中任务后 open 再查分配和版本，在原生审批页完成有授权的决定。

验证与排错：仅显示未过期且与本人匹配的待办。空列表检查分配源是否完整。撤销后再次打开应拒绝，不用 Patch 改状态。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Clear(colManagerApproval);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"inbox"})}).result)},If(Boolean(reply.ok),ClearCollect(colManagerApproval,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)),Notify("Access denied.",NotificationType.Error))
```

**btnHomeManagerApproval** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 6 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**lblManagerApprovalTitle** · Label

布局和辅助属性：`X = 20 · Y = 58 · Width = App.Width-130 · Height = 40 · Size = 14`。

lblManagerApprovalTitle.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

Text（用户可见内容） `=If(tdBusy,"Loading…",IsEmpty(colManagerApproval),"No rows","Manager Approval Workbench")`

**galManagerApprovalItems** · Gallery

布局和辅助属性：`X = 20 · Y = 104 · Width = App.Width-40 · Height = Max(90,App.Height-174) · TemplateSize = If(App.Width<420,112,82) · TabIndex = 0 · AccessibleLabel = "ManagerApproval results" · DelayItemLoading = true`。

galManagerApprovalItems.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor
```

galManagerApprovalItems.Items · 数据范围与过滤

```powerfx
=If(varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,colManagerApproval,Blank())
```

**lblManagerApprovalItem** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,2,2) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.heading`。

Text（用户可见内容） `=ThisItem.heading`

OnSelect（单击后执行） `=Select(Parent)`

**lblManagerApprovalStatus** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,56,40) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.summary`。

Text（用户可见内容） `=ThisItem.summary`

OnSelect（单击后执行） `=Select(Parent)`

**btnOpenManagerApprovals** · Classic/Button

布局和辅助属性：`X = 20 · Y = App.Height-Self.Height-16 · Width = Min(320,App.Width-40) · Height = 46 · TabIndex = 0 · Tooltip = "Open assigned approvals"`。

btnOpenManagerApprovals.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (varCurrentRole="Manager")
```

DisplayMode（控制是否可操作） `=If(tdBusy Or IsBlank(galManagerApprovalItems.Selected.rid),DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Open assigned approvals"`

btnOpenManagerApprovals.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"open",id:galManagerApprovalItems.Selected.rid,approval:galManagerApprovalItems.Selected.aid})}).result)},If(Boolean(reply.ok),Launch(Text(reply.url));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```

**btnManagerApprovalRefresh** · Classic/Button

布局和辅助属性：`X = App.Width-104 · Y = 58 · Width = 94 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Reload"`。

btnManagerApprovalRefresh.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Reload"`

btnManagerApprovalRefresh.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Manager" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Clear(colManagerApproval);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"inbox"})}).result)},If(Boolean(reply.ok),ClearCollect(colManagerApproval,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```


### D3.6 FinanceApproval

读取待财务阶段的任务。比较版本、财务映射与金额，再打开原生任务。

验证与排错：经理未完成或授权失效时无权读取。检查部门财务对象 ID、阈值及是否超预算。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Clear(colFinanceApproval);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"inbox"})}).result)},If(Boolean(reply.ok),ClearCollect(colFinanceApproval,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)),Notify("Access denied.",NotificationType.Error))
```

**btnHomeFinanceApproval** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 6 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**lblFinanceApprovalTitle** · Label

布局和辅助属性：`X = 20 · Y = 58 · Width = App.Width-130 · Height = 40 · Size = 14`。

lblFinanceApprovalTitle.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

Text（用户可见内容） `=If(tdBusy,"Loading…",IsEmpty(colFinanceApproval),"No rows","Finance Approval Workbench")`

**galFinanceApprovalItems** · Gallery

布局和辅助属性：`X = 20 · Y = 104 · Width = App.Width-40 · Height = Max(90,App.Height-174) · TemplateSize = If(App.Width<420,112,82) · TabIndex = 0 · AccessibleLabel = "FinanceApproval results" · DelayItemLoading = true`。

galFinanceApprovalItems.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor
```

galFinanceApprovalItems.Items · 数据范围与过滤

```powerfx
=If(varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,colFinanceApproval,Blank())
```

**lblFinanceApprovalItem** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,2,2) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.heading`。

Text（用户可见内容） `=ThisItem.heading`

OnSelect（单击后执行） `=Select(Parent)`

**lblFinanceApprovalStatus** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,56,40) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.summary`。

Text（用户可见内容） `=ThisItem.summary`

OnSelect（单击后执行） `=Select(Parent)`

**btnOpenFinanceApprovals** · Classic/Button

布局和辅助属性：`X = 20 · Y = App.Height-Self.Height-16 · Width = Min(320,App.Width-40) · Height = 46 · TabIndex = 0 · Tooltip = "Open assigned approvals"`。

btnOpenFinanceApprovals.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (varCurrentRole="Finance")
```

DisplayMode（控制是否可操作） `=If(tdBusy Or IsBlank(galFinanceApprovalItems.Selected.rid),DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Open assigned approvals"`

btnOpenFinanceApprovals.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"open",id:galFinanceApprovalItems.Selected.rid,approval:galFinanceApprovalItems.Selected.aid})}).result)},If(Boolean(reply.ok),Launch(Text(reply.url));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```

**btnFinanceApprovalRefresh** · Classic/Button

布局和辅助属性：`X = App.Width-104 · Y = 58 · Width = 94 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Reload"`。

btnFinanceApprovalRefresh.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Reload"`

btnFinanceApprovalRefresh.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Finance" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Clear(colFinanceApproval);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"inbox"})}).result)},If(Boolean(reply.ok),ClearCollect(colFinanceApproval,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```


### D3.7 PolicyAdministration

列表选 Edit 或 New。三组输入按 Next fields 切换。金额填整数美分，日期使用 ISO 格式，结束日可空。保存时携带原 ETag。

验证与排错：测试启停、重叠生效期、过期版本、非管理员拒绝。遇 CONFLICT 重新载入，RECONCILE 先核对政策和审计。Routing 是映射管理，不执行审批。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Set(tdMode,"list");Clear(colPolicyAdministration);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"policies"})}).result)},If(Boolean(reply.ok),ClearCollect(colPolicyAdministration,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)),Notify("Access denied.",NotificationType.Error))
```

**btnHomePolicyAdministration** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 6 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**lblPolicyAdministrationTitle** · Label

布局和辅助属性：`X = 20 · Y = 58 · Width = App.Width-130 · Height = 40 · Size = 14`。

lblPolicyAdministrationTitle.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

lblPolicyAdministrationTitle.Text · 用户可见内容

```powerfx
=If(tdBusy,"Loading…",IsEmpty(colPolicyAdministration),"No rows",If(IsBlank(varEditPolicy),"Travel Policies","Request cap / approval threshold"))
```

**galPolicyAdministrationItems** · Gallery

布局和辅助属性：`X = 20 · Y = 104 · Width = App.Width-40 · Height = Max(90,App.Height-220) · TemplateSize = If(App.Width<420,112,82) · TabIndex = 0 · AccessibleLabel = "PolicyAdministration results" · DelayItemLoading = true`。

galPolicyAdministrationItems.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list"
```

galPolicyAdministrationItems.Items · 数据范围与过滤

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list",colPolicyAdministration,Blank())
```

**lblPolicyAdministrationItem** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,2,2) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.heading`。

Text（用户可见内容） `=ThisItem.heading`

OnSelect（单击后执行） `=Select(Parent)`

**lblPolicyAdministrationStatus** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,56,40) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.summary`。

Text（用户可见内容） `=ThisItem.summary`

OnSelect（单击后执行） `=Select(Parent)`

**btnPolicyAdministrationRefresh** · Classic/Button

布局和辅助属性：`X = App.Width-104 · Y = 58 · Width = 94 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Reload"`。

btnPolicyAdministrationRefresh.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Reload"`

btnPolicyAdministrationRefresh.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list",Clear(colPolicyAdministration);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"policies"})}).result)},If(Boolean(reply.ok),ClearCollect(colPolicyAdministration,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```

**lblQAName** · Label

布局和辅助属性：`X = 10 · Y = 102 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAName.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=0
```

Text（用户可见内容） `="Policy name"`

**txtQAName** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 124 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Policy name" · HintText = "Policy name"`。

txtQAName.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=0
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdEdit.name)`

**lblQACap** · Label

布局和辅助属性：`X = 10 · Y = 168 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQACap.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=0
```

Text（用户可见内容） `="Cap in cents"`

**txtQACap** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 190 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Cap in cents" · HintText = "Cap in cents"`。

txtQACap.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=0
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdEdit.cap)`

**lblQAThreshold** · Label

布局和辅助属性：`X = 10 · Y = 102 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAThreshold.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=1
```

Text（用户可见内容） `="Approval threshold in cents"`

**txtQAThreshold** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 124 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Approval threshold in cents" · HintText = "Approval threshold in cents"`。

txtQAThreshold.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=1
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdEdit.threshold)`

**lblQAHotel** · Label

布局和辅助属性：`X = 10 · Y = 168 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAHotel.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=1
```

Text（用户可见内容） `="Hotel cap in cents"`

**txtQAHotel** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 190 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Hotel cap in cents" · HintText = "Hotel cap in cents"`。

txtQAHotel.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=1
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdEdit.hotelCap)`

**lblQAStart** · Label

布局和辅助属性：`X = 10 · Y = 102 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAStart.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=2
```

Text（用户可见内容） `="From YYYY-MM-DD"`

**txtQAStart** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 124 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "From YYYY-MM-DD" · HintText = "From YYYY-MM-DD"`。

txtQAStart.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=2
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdEdit.from)`

**lblQAEnd** · Label

布局和辅助属性：`X = 10 · Y = 168 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAEnd.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=2
```

Text（用户可见内容） `="Until YYYY-MM-DD or blank"`

**txtQAEnd** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 190 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Until YYYY-MM-DD or blank" · HintText = "Until YYYY-MM-DD or blank"`。

txtQAEnd.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit" And tdPanel=2
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdEdit.until)`

**lblQAEmployee** · Label

布局和辅助属性：`X = 10 · Y = 102 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAEmployee.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=0
```

Text（用户可见内容） `="Employee row GUID"`

**txtQAEmployee** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 124 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Employee row GUID" · HintText = "Employee row GUID"`。

txtQAEmployee.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=0
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdRoute.id)`

**lblQAObject** · Label

布局和辅助属性：`X = 10 · Y = 168 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAObject.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=0
```

Text（用户可见内容） `="Employee Entra GUID"`

**txtQAObject** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 190 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Employee Entra GUID" · HintText = "Employee Entra GUID"`。

txtQAObject.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=0
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdRoute.employeeOid)`

**lblQAManager** · Label

布局和辅助属性：`X = 10 · Y = 102 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAManager.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=1
```

Text（用户可见内容） `="Manager row GUID"`

**txtQAManager** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 124 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Manager row GUID" · HintText = "Manager row GUID"`。

txtQAManager.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=1
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdRoute.manager)`

**lblQAFinance** · Label

布局和辅助属性：`X = 10 · Y = 168 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQAFinance.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=1
```

Text（用户可见内容） `="Finance Entra GUID"`

**txtQAFinance** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 190 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Finance Entra GUID" · HintText = "Finance Entra GUID"`。

txtQAFinance.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=1
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=Text(tdRoute.financeOid)`

**lblQARequest** · Label

布局和辅助属性：`X = 10 · Y = 102 · Width = App.Width-20 · Height = 22 · Size = 11`。

lblQARequest.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=2
```

Text（用户可见内容） `="Pending request GUID for recovery"`

**txtQARequest** · Classic/TextInput

布局和辅助属性：`X = 10 · Y = 124 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · AccessibleLabel = "Pending request GUID for recovery" · HintText = "Pending request GUID for recovery"`。

txtQARequest.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=2
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Default（初始值或编辑回填） `=""`

**btnQAEdit** · Classic/Button

布局和辅助属性：`X = 10 · Y = App.Height-108 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Edit"`。

btnQAEdit.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Edit"`

btnQAEdit.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list",If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"policy",change:{operation:"read",id:galPolicyAdministrationItems.Selected.rid}})}).result)},If(Boolean(reply.ok),Set(tdEdit,reply.policy);Set(tdEnabled,Boolean(reply.policy.active));Set(tdPanel,0);Set(tdMode,"edit");Reset(txtQAName);Reset(txtQACap);Reset(txtQAThreshold);Reset(txtQAHotel);Reset(txtQAStart);Reset(txtQAEnd);true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```

**btnQANew** · Classic/Button

布局和辅助属性：`X = (App.Width+10)/2 · Y = App.Height-108 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "New"`。

btnQANew.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="New"`

btnQANew.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list",Set(tdEdit,Blank());Set(tdEnabled,false);Set(tdPanel,0);Set(tdMode,"edit");Reset(txtQAName);Reset(txtQACap);Reset(txtQAThreshold);Reset(txtQAHotel);Reset(txtQAStart);Reset(txtQAEnd))
```

**btnQARoute** · Classic/Button

布局和辅助属性：`X = 10 · Y = App.Height-56 · Width = App.Width-20 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Routing"`。

btnQARoute.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Routing"`

btnQARoute.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="list",Set(tdRoute,Blank());Set(tdPanel,0);Set(tdMode,"route");Reset(txtQAEmployee);Reset(txtQAObject);Reset(txtQAManager);Reset(txtQAFinance);Reset(txtQARequest))
```

**btnQALoad** · Classic/Button

布局和辅助属性：`X = 10 · Y = 240 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Read mapping"`。

btnQALoad.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=0
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Read mapping"`

btnQALoad.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=0,If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"mapping",id:Lower(Trim(txtQAEmployee.Text))})}).result)},If(Boolean(reply.ok),Set(tdRoute,reply);Reset(txtQAEmployee);Reset(txtQAObject);Reset(txtQAManager);Reset(txtQAFinance);Reset(txtQARequest);true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```

**btnQARecover** · Classic/Button

布局和辅助属性：`X = 10 · Y = 240 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Recheck pending"`。

btnQARecover.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=2
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Recheck pending"`

btnQARecover.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route" And tdPanel=2,If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"recover",id:Lower(Trim(txtQARequest.Text))})}).result)},If(Boolean(reply.ok),Notify("Check the existing approval history.",NotificationType.Information);true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```

**btnQAEnable** · Classic/Button

布局和辅助属性：`X = 10 · Y = 240 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = If(tdEnabled,"Enabled · disable","Disabled · enable")`。

btnQAEnable.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `=If(tdEnabled,"Enabled · disable","Disabled · enable")`

btnQAEnable.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit",Set(tdEnabled,!tdEnabled))
```

**btnQASave** · Classic/Button

布局和辅助属性：`X = (App.Width+10)/2 · Y = 296 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Save policy"`。

btnQASave.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Save policy"`

btnQASave.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="edit",If(IsMatch(txtQACap.Text,"[0-9]{1,12}") And IsMatch(txtQAHotel.Text,"[0-9]{1,12}") And IsMatch(txtQAThreshold.Text,"[0-9]{1,12}"),If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"policy",change:{operation:If(IsBlank(Text(tdEdit.id)),"create","update"),id:Text(tdEdit.id),etag:Text(tdEdit.etag),name:Trim(txtQAName.Text),cap:Value(txtQACap.Text),hotelCap:Value(txtQAHotel.Text),threshold:Value(txtQAThreshold.Text),active:tdEnabled,from:Trim(txtQAStart.Text),until:If(IsBlank(Trim(txtQAEnd.Text)),Blank(),Trim(txtQAEnd.Text))}})}).result)},If(Boolean(reply.ok),Notify("Saved. Reload to verify.",NotificationType.Success);Set(tdMode,"list");Clear(colPolicyAdministration);true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)),Notify("Enter whole cents.",NotificationType.Error)))
```

**btnQAMap** · Classic/Button

布局和辅助属性：`X = (App.Width+10)/2 · Y = 296 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Save mapping"`。

btnQAMap.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Save mapping"`

btnQAMap.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode="route",If(!IsBlank(Text(tdRoute.id)) And Text(tdRoute.id)=Lower(Trim(txtQAEmployee.Text)),If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"configure",id:Text(tdRoute.id),department:Text(tdRoute.department),etag:Text(tdRoute.etag),deptTag:Text(tdRoute.deptTag),employeeOid:Lower(Trim(txtQAObject.Text)),manager:Lower(Trim(txtQAManager.Text)),financeOid:Lower(Trim(txtQAFinance.Text))})}).result)},If(Boolean(reply.ok),Notify("Saved. Reload to verify.",NotificationType.Success);Set(tdMode,"list");Clear(colPolicyAdministration);true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)),Notify("Read mapping first.",NotificationType.Error)))
```

**btnQANext** · Classic/Button

布局和辅助属性：`X = (App.Width+10)/2 · Y = 240 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Next fields"`。

btnQANext.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode<>"list"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Next fields"`

btnQANext.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode<>"list",Set(tdPanel,Mod(tdPanel+1,3)))
```

**btnQACancel** · Classic/Button

布局和辅助属性：`X = 10 · Y = 296 · Width = (App.Width-30)/2 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Cancel"`。

btnQACancel.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode<>"list"
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Cancel"`

btnQACancel.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And tdMode<>"list",Set(tdMode,"list");Set(tdEdit,Blank());Set(tdRoute,Blank()))
```


### D3.8 AuditHistory

查询服务端允许的最新 40 条申请或部门事件。列表展示动作、时间和关联键，避免将完整日志下载到客户端。

验证与排错：测试无权访问、空状态、重载和时间顺序。缺少旧事件先核对筛选范围和 40 行上限。

Screen.OnVisible

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Clear(colAuditHistory);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"audit"})}).result)},If(Boolean(reply.ok),ClearCollect(colAuditHistory,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)),Notify("Access denied.",NotificationType.Error))
```

**btnHomeAuditHistory** · Classic/Button

布局和辅助属性：`X = App.Width-Self.Width-20 · Y = 6 · Width = 100 · Height = 44 · TabIndex = 0 · Tooltip = "Home"`。

Text（用户可见内容） `="Home"`

OnSelect（单击后执行） `=Navigate(EmployeeDashboard, ScreenTransition.Fade)`

**lblAuditHistoryTitle** · Label

布局和辅助属性：`X = 20 · Y = 58 · Width = App.Width-130 · Height = 40 · Size = 14`。

lblAuditHistoryTitle.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor And (true)
```

Text（用户可见内容） `=If(tdBusy,"Loading…",IsEmpty(colAuditHistory),"No rows","Audit History")`

**galAuditHistoryItems** · Gallery

布局和辅助属性：`X = 20 · Y = 104 · Width = App.Width-40 · Height = Max(90,App.Height-174) · TemplateSize = If(App.Width<420,112,82) · TabIndex = 0 · AccessibleLabel = "AuditHistory results" · DelayItemLoading = true`。

galAuditHistoryItems.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor
```

galAuditHistoryItems.Items · 数据范围与过滤

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,colAuditHistory,Blank())
```

**lblAuditHistoryItem** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,2,2) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.heading`。

Text（用户可见内容） `=ThisItem.heading`

OnSelect（单击后执行） `=Select(Parent)`

**lblAuditHistoryStatus** · Label

布局和辅助属性：`X = 20 · Y = If(App.Width<420,56,40) · Width = Parent.TemplateWidth-40 · Height = If(App.Width<420,52,38) · Size = 12 · Tooltip = ThisItem.summary`。

Text（用户可见内容） `=ThisItem.summary`

OnSelect（单击后执行） `=Select(Parent)`

**btnAuditHistoryRefresh** · Classic/Button

布局和辅助属性：`X = App.Width-104 · Y = 58 · Width = 94 · Height = 44 · Size = 12 · TabIndex = 0 · Tooltip = "Reload"`。

btnAuditHistoryRefresh.Visible · 控制可见范围，服务端仍复核

```powerfx
=varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor
```

DisplayMode（控制是否可操作） `=If(tdBusy,DisplayMode.Disabled,DisplayMode.Edit)`

Text（用户可见内容） `="Reload"`

btnAuditHistoryRefresh.OnSelect · 单击后执行

```powerfx
=If(varCurrentRole="Administrator" And !IsBlank(varCurrentEmployee) And !IsBlank(varActor) And Lower(varCurrentEmployee.'Entra Object ID')=varActor,Clear(colAuditHistory);If(!tdBusy,Set(tdBusy,true);IfError(With({reply:ParseJSON(TravelDeskQA.Execute({command:JSON({op:"audit"})}).result)},If(Boolean(reply.ok),ClearCollect(colAuditHistory,ForAll(Table(reply.items) As item,{rid:Text(item.Value.id),heading:Text(item.Value.title),summary:Text(item.Value.detail),aid:Text(item.Value.approval)}));true,Notify(Coalesce(Text(reply.reason),"Denied") & " — reload before retrying.",NotificationType.Error);false)),Notify("Result unknown. Refresh and reconcile.",NotificationType.Error);false);Set(tdBusy,false)))
```


## D4. 创建流程，按依赖配置触发器和动作

Solution → New → Automation → Cloud flow。申请路由选择 Automated，提醒选择 Scheduled。首先添加连接引用，再在 Trigger 的 Settings 中输入筛选条件。每个动作通过 New step → 对应连接器 → 选择下列 operationId 所对应的动作，重命名为下列名称，再选择 Expression 编辑动态字段。配置 Run after，确认上游返回的数据类型。保存后通过 Flow checker 和 Run history 对比实际 Inputs、Outputs 和 Skipped。下方顺序按源文件层级列出，同层执行依赖由 runAfter 控制。旧流程是开发基线，部署候选的通知使用独立队列。禁止两个发送路径同时运行。

### TD-ApprovalReminder
**Trigger/Recurrence** · Recurrence

按周期读取逾期待办，检查时区与间隔。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "Recurrence",
  "recurrence": {
    "frequency": "Hour",
    "interval": 12
  }
}
```

**Actions/List_pending_requests** · ListRecords

限定状态和时间，确认没有遗漏下一页。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "ListRecords"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "$filter": "(td_status eq 795710001 or td_status eq 795710002) and td_submittedon lt @{addHours(utcNow(), mul(-1, int(parameters('td_ApprovalReminderHours'))))}"
    }
  }
}
```

**Actions/For_each_pending** · Foreach

逐项读取输入集合，不把单条记录当数组。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "Foreach",
  "foreach": "@outputs('List_pending_requests')?['body/value']"
}
```

**Actions/For_each_pending/Send_reminder** · SendEmailV2

使用原连接与动态收件人，运行前确保已获发送授权。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedoffice365",
      "operationId": "SendEmailV2"
    },
    "parameters": {
      "to": "@parameters('td_OutlookSenderMailbox')",
      "subject": "Overdue travel approval",
      "body": "@items('For_each_pending')?['td_name'] remains pending."
    }
  }
}
```

**Actions/For_each_pending/Log_reminder** · CreateRecord

新增可追溯记录，冲突时查询已有行。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "CreateRecord"
    },
    "parameters": {
      "entityName": "td_auditlogs",
      "item": {
        "td_name": "Approval reminder",
        "td_action": "REMINDER_SENT",
        "td_correlationid": "@items('For_each_pending')?['td_idempotencykey']",
        "td_flowrunid": "@workflow()['run']['name']",
        "td_occurredon": "@utcNow()"
      }
    }
  }
}
```

### TD-TravelRequestApproval
**Trigger/When_request_submitted_or_resubmitted** · SubscribeWebhookTrigger

监听指定列，防止自身更新反复触发。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnectionWebhook",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "SubscribeWebhookTrigger"
    },
    "parameters": {
      "subscriptionRequest/entityname": "td_travelrequest",
      "subscriptionRequest/message": 4,
      "subscriptionRequest/scope": 4,
      "subscriptionRequest/filteringattributes": "td_status,td_submissionversion",
      "subscriptionRequest/filterexpression": "td_status eq 795710001"
    }
  }
}
```

**Actions/Scope_Try** · Scope

分离正常处理与失败处理，核对运行后条件。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "Scope"
}
```

**Actions/Scope_Try/Get_request** · GetItem

根据上游 Lookup 取真实记录，空值时停止。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "GetItem"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "recordId": "@triggerOutputs()?['body/td_travelrequestid']"
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency** · If

按表达式验证正反分支，检查选择值和布尔类型。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "If",
  "expression": {
    "equals": [
      "@outputs('Get_request')?['body/td_lastflowrunid']",
      "@workflow()['run']['name']"
    ]
  },
  "runAfter": {
    "Get_request": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Log_started** · CreateRecord

新增可追溯记录，冲突时查询已有行。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "CreateRecord"
    },
    "parameters": {
      "entityName": "td_auditlogs",
      "item": {
        "td_name": "Approval orchestration started",
        "td_action": "FLOW_STARTED",
        "td_correlationid": "@outputs('Get_request')?['body/td_idempotencykey']",
        "td_flowrunid": "@workflow()['run']['name']",
        "td_occurredon": "@utcNow()"
      }
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_approval** · StartAndWaitForAnApproval

只创建当前阶段原生任务，返回结果后重新核对版本。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnectionWebhook",
  "inputs": {
    "host": {
      "connectionName": "td_sharedapprovals",
      "operationId": "StartAndWaitForAnApproval"
    },
    "parameters": {
      "approvalType": "Basic",
      "WebhookApprovalCreationInput/title": "Travel request @{outputs('Get_request')?['body/td_name']}",
      "WebhookApprovalCreationInput/assignedTo": "@outputs('Get_manager')?['body/td_email']",
      "WebhookApprovalCreationInput/details": "Destination: @{outputs('Get_request')?['body/td_destination']} Amount: @{outputs('Get_request')?['body/td_estimatedamount']}",
      "WebhookApprovalCreationInput/enableReassignment": false
    }
  },
  "runAfter": {
    "Get_manager": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Get_requestor** · GetItem

根据上游 Lookup 取真实记录，空值时停止。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "GetItem"
    },
    "parameters": {
      "entityName": "td_employees",
      "recordId": "@outputs('Get_request')?['body/_td_employeeid_value']"
    }
  },
  "runAfter": {
    "Log_started": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Get_manager** · GetItem

根据上游 Lookup 取真实记录，空值时停止。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "GetItem"
    },
    "parameters": {
      "entityName": "td_employees",
      "recordId": "@outputs('Get_requestor')?['body/_td_managerid_value']"
    }
  },
  "runAfter": {
    "Get_requestor": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate** · If

按表达式验证正反分支，检查选择值和布尔类型。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "If",
  "expression": {
    "equals": [
      "@outputs('Manager_approval')?['body/outcome']",
      "Approve"
    ]
  },
  "runAfter": {
    "Manager_approval": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required** · If

按表达式验证正反分支，检查选择值和布尔类型。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "If",
  "expression": {
    "or": [
      {
        "greater": [
          "@outputs('Get_request')?['body/td_estimatedamount']",
          "@parameters('td_SingleApprovalThreshold')"
        ]
      },
      {
        "equals": [
          "@outputs('Get_request')?['body/td_overbudget']",
          true
        ]
      }
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Finance_approval** · StartAndWaitForAnApproval

只创建当前阶段原生任务，返回结果后重新核对版本。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnectionWebhook",
  "inputs": {
    "host": {
      "connectionName": "td_sharedapprovals",
      "operationId": "StartAndWaitForAnApproval"
    },
    "parameters": {
      "approvalType": "Basic",
      "WebhookApprovalCreationInput/title": "Finance review: @{outputs('Get_request')?['body/td_name']}",
      "WebhookApprovalCreationInput/assignedTo": "@outputs('Get_department')?['body/td_financeapproverobjectid']",
      "WebhookApprovalCreationInput/enableReassignment": false
    }
  },
  "runAfter": {
    "Set_pending_finance": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Get_department** · GetItem

根据上游 Lookup 取真实记录，空值时停止。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "GetItem"
    },
    "parameters": {
      "entityName": "td_departments",
      "recordId": "@outputs('Get_request')?['body/_td_departmentid_value']"
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Set_pending_finance** · UpdateRecord

确认行 ID 与并发版本再写入业务结果。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "runAfter": {
    "Get_department": [
      "Succeeded"
    ]
  },
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "UpdateRecord"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "recordId": "@outputs('Get_request')?['body/td_travelrequestid']",
      "item": {
        "td_status": 795710002
      }
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Finance_decision_gate** · If

按表达式验证正反分支，检查选择值和布尔类型。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "If",
  "expression": {
    "equals": [
      "@outputs('Finance_approval')?['body/outcome']",
      "Approve"
    ]
  },
  "runAfter": {
    "Finance_approval": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Finance_decision_gate/Update_final_status** · UpdateRecord

确认行 ID 与并发版本再写入业务结果。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "UpdateRecord"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "recordId": "@outputs('Get_request')?['body/td_travelrequestid']",
      "item": {
        "td_status": 795710003,
        "td_lastflowrunid": "@workflow()['run']['name']"
      }
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Finance_decision_gate/Notify_requestor** · SendEmailV2

使用原连接与动态收件人，运行前确保已获发送授权。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedoffice365",
      "operationId": "SendEmailV2"
    },
    "parameters": {
      "to": "@outputs('Get_requestor')?['body/td_email']",
      "subject": "Travel request @{outputs('Get_request')?['body/td_name']} approved",
      "body": "<p>The request was approved.</p>"
    }
  },
  "runAfter": {
    "Update_final_status": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Finance_decision_gate/else/Update_finance_rejected_or_returned_status** · UpdateRecord

确认行 ID 与并发版本再写入业务结果。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "UpdateRecord"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "recordId": "@outputs('Get_request')?['body/td_travelrequestid']",
      "item": {
        "td_status": "@if(startsWith(first(outputs('Finance_approval')?['body/responses'])?['comments'], 'RETURN:'), 795710004, 795710005)",
        "td_returnreason": "@first(outputs('Finance_approval')?['body/responses'])?['comments']",
        "td_lastflowrunid": "@workflow()['run']['name']"
      }
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/Finance_decision_gate/else/Notify_finance_rejected_or_returned** · SendEmailV2

使用原连接与动态收件人，运行前确保已获发送授权。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedoffice365",
      "operationId": "SendEmailV2"
    },
    "parameters": {
      "to": "@outputs('Get_requestor')?['body/td_email']",
      "subject": "Travel request requires action",
      "body": "<p>Finance Rejected or Returned the travel request. The approver comment identifies the next step.</p>"
    }
  },
  "runAfter": {
    "Update_finance_rejected_or_returned_status": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/else/Update_final_status** · UpdateRecord

确认行 ID 与并发版本再写入业务结果。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "UpdateRecord"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "recordId": "@outputs('Get_request')?['body/td_travelrequestid']",
      "item": {
        "td_status": 795710003,
        "td_lastflowrunid": "@workflow()['run']['name']"
      }
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/Route_finance_if_required/else/Notify_requestor** · SendEmailV2

使用原连接与动态收件人，运行前确保已获发送授权。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedoffice365",
      "operationId": "SendEmailV2"
    },
    "parameters": {
      "to": "@outputs('Get_requestor')?['body/td_email']",
      "subject": "Travel request @{outputs('Get_request')?['body/td_name']} approved",
      "body": "<p>The request was approved.</p>"
    }
  },
  "runAfter": {
    "Update_final_status": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/else/Update_rejected_or_returned_status** · UpdateRecord

确认行 ID 与并发版本再写入业务结果。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "UpdateRecord"
    },
    "parameters": {
      "entityName": "td_travelrequests",
      "recordId": "@outputs('Get_request')?['body/td_travelrequestid']",
      "item": {
        "td_status": "@if(startsWith(first(outputs('Manager_approval')?['body/responses'])?['comments'], 'RETURN:'), 795710004, 795710005)",
        "td_returnreason": "@first(outputs('Manager_approval')?['body/responses'])?['comments']"
      }
    }
  }
}
```

**Actions/Scope_Try/Guard_idempotency/else/Manager_decision_gate/else/Notify_rejected_or_returned** · SendEmailV2

使用原连接与动态收件人，运行前确保已获发送授权。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedoffice365",
      "operationId": "SendEmailV2"
    },
    "parameters": {
      "to": "@outputs('Get_requestor')?['body/td_email']",
      "subject": "Travel request requires action",
      "body": "<p>The travel request was Rejected or Returned. The approver comment identifies the next step.</p>"
    }
  },
  "runAfter": {
    "Update_rejected_or_returned_status": [
      "Succeeded"
    ]
  }
}
```

**Actions/Scope_Catch** · Scope

分离正常处理与失败处理，核对运行后条件。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "Scope",
  "runAfter": {
    "Scope_Try": [
      "Failed",
      "TimedOut"
    ]
  }
}
```

**Actions/Scope_Catch/Create_failure_audit** · CreateRecord

新增可追溯记录，冲突时查询已有行。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedcommondataserviceforapps",
      "operationId": "CreateRecord"
    },
    "parameters": {
      "entityName": "td_auditlogs",
      "item": {
        "td_name": "Approval orchestration failed",
        "td_action": "FLOW_FAILED",
        "td_flowrunid": "@workflow()['run']['name']",
        "td_newvalue": "@result('Scope_Try')",
        "td_occurredon": "@utcNow()",
        "td_severity": 795710402
      }
    }
  }
}
```

**Actions/Scope_Catch/Notify_support** · SendEmailV2

使用原连接与动态收件人，运行前确保已获发送授权。若未执行先核对 runAfter 与上游分支，再检查连接。

```json
{
  "type": "OpenApiConnection",
  "inputs": {
    "host": {
      "connectionName": "td_sharedoffice365",
      "operationId": "SendEmailV2"
    },
    "parameters": {
      "to": "@parameters('td_OutlookSenderMailbox')",
      "subject": "Travel Desk workflow failure",
      "body": "<p>Run ID: @{workflow()['run']['name']}</p>"
    }
  }
}
```

## D5. 业务集成、失败回退与部署

|场景与目的|平台路径、参数及关键实现|验证与排错|
|---|---|---|
|政策及预算|在 Power Automate → Solutions → 验证流打开 Read_request、Read_department、List_committed、List_expenses。日期覆盖整个行程，按同部门和年度汇总待经理、待财务、已批申请。验证币种、政策启用及金额上限|检查 `committed + amount > budget` 或 `amount > threshold` 决定财务阶段。应比较 1000 与 1000.01。超预算进入额外审批。预算版本变化则拒绝并刷新|
|单级和多级审批|在 Approvals → Received 核对编号和版本。Manager_approval 的 Assigned To 来自经理行，Finance_approval 来自部门财务对象。只有有授权的测试任务可操作|经理低额通过直接结案。高额或超预算先转待财务。拒绝后不应生成下一阶段。历史试验采用同一身份，不能证明四角色隔离|
|退回与重提|在历史 QA 版本的原生响应中用 Reject 并填写约定的 `RETURN:` 前缀。打开 Returned 行，修订原记录，重新校验政策后按原流程提交新版本|原 GUID 不变，v1 历史保留，v2 产生新认领。旧回调不得推进 v2。当前 submitDraft 只接受 v0，不能用新页面把旧状态改回草稿|
|SharePoint 凭证|SharePoint → Site contents → 新建隔离文档库 → Upload → Files。显示 ID 列，从列表读回真实 item ID，先核对文件、父申请和项目 ACL，再写入费用关联|无效 ID 999999 必须拒绝。列表中存在记录不代表文件可读。核验内容哈希、唯一权限和匿名链接。不要把 Documents 绑定当作已实现应用内上传|
|费用服务|Flow 的 Power Apps (V2) 入口接收申请 GUID。读取父行验证调用者后查询 td_expenseitem，以 _td_travelrequestid_value 限定父项。通过 Respond to a Power App or flow 返回行数、总额和币种|空集返回 0。501 条试验为 500 × 1.25 + 7.31 = 632.31。另一申请为 987.65。不可把客户端 Sum 当完整集合。候选事务在出现 nextLink 或超限时拒绝，未声称无限分页|
|持久幂等|Dataverse Web API 批处理中先写可预测主键。`If-None-Match: *` 保护首次创建，`If-Match: W/"当前版本"` 保护编辑。状态更新和审计用同一 change set|竞争的第二次操作应 412。外层批次成功仍要检查每个内层 HTTP 响应和实体读回。写入结果未知时先查同键记录|
|通知与恢复|宿主每分钟检查已批准的 watch。使用 `message(r)` 从服务端读取申请号、金额、状态、版本。`queueReady` 检查待发和下次重试时间。发前先提交 unknown，成功记录回执|仅确认尚未发送时按 60、120 秒等待，第三次失败转 reconcile。超时后必须核对发件和收件记录。已有网页发送的键禁止重用。后文列出两个连接器的单独配置|
|审批恢复|在 Routing 先读取并修复映射，再输入待审申请，选择 Recheck pending。服务核对原生分配、认领及经理历史，再创建独立恢复保留记录|已有任务、版本漂移或不确定时停止。已知两笔申请没有经过此候选恢复。禁止为推进测试创建替代机构身份|
|插件和安全|使用后文 Scoped technical revision 中的注册步骤。先签名、再注册同步事务、再绑定应用角色。审批和审计通过受限 API 返回精简字段|直接调用 API 伪造员工、换父行、修改已提交费用必须失败。插件本轮只完成编译。配置缺失时保持角色未分配|
|Power BI|Desktop → Open 选择 TravelDesk.pbip，Transform data → 数据源设置检查五份 CSV 路径，模型视图核对四条活动关系，Home → Refresh，再逐个核对金额和月份|使用本机实际路径参数，不能把旧开发机路径写回共享项目。先查一侧重复键和孤儿外键，再查金额类型、日期区域及筛选上下文。历史验收仅覆盖 Desktop|
|发布及回滚|在独立工作树执行下方命令。目标环境用已批准连接导入，Maker → Apps → 独立副本 → Save → Publish this version，Power Automate 逐条启用已验证的依赖|下载新修订重读。检查 App checker、Monitor、原生审批和费用服务。出现新错误立即停用新触发器，回到旧版本，保留失败日志和原申请，不覆盖生产应用|

### D5.1 命令行与版本管理

```powershell
pac org who
pac solution export --name $approvedName --path $privateExport --environment $approvedUrl
pac solution unpack --zipfile $privateExport --folder $newReadback
pac solution pack --folder $newReadback --zipfile $rebuilt --packagetype Unmanaged
pac canvas unpack --msapp $isolatedCopy --sources $privateSource --layout SourceCode
pac canvas pack --sources $privateSource --msapp $candidate
pac solution import --path $rebuilt --environment $approvedUrl --settings-file $targetSettings
git diff --cached --check
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
node tests/acceptance.mjs
```

命令按需分开执行。导入行仅适用于经批准的空目标。检查 .github/workflows/validate.yml 中 checkout、actions-install、pack-solution、Node 与 Python 步骤。提交前只暂存已核查的源文件。推送须另获明确授权。在 GitHub → Actions → Validate Power Platform sources 核对 headSha 与结论。旧提交 CI 通过不能代替新提交的远端运行。

### D5.2 从第一个失败动作定位根因

|症状|证据与修复|复查|
|---|---|---|
|401 Unauthorized|运行历史中读取父行失败。验证流激活后在 Run-only users 重设调用者连接，删除并重新添加 QA App 中的流绑定，刷新、保存、发布|同一调用者读回两笔 USD 22.00 与 5.00。检查提交动作处于 Skipped|
|400 0x80060888|费用聚合对 Money 执行 countcolumn，整数序列化与字段类型不符。改用记录计数和金额合计的独立输出|查看具体聚合动作而非仅看外层成功条，核对 501 行和金额|
|Boolean 元数据|检查 Active 与 Over Budget 的实际列类型和选项。历史独立修复包仅处理这两个字段。刷新数据源并使用真正的 Boolean 比较|分别验证 true 和 false，不能靠非空文本判断|
|模板层级超限|Flow checker 报最大嵌套 8。把逐行金额计算从深层条件移到前置并列 Scope，再用执行条件控制后续|保存、激活和执行分别检查。不得关闭错误分支以消除警告|
|类型及控件属性|图库选中项的错误引用引发 22 个级联错误。先修复作用域，再检查 Coalesce、IsBlank 和记录类型。Classic Button 的 AccessibleLabel 曾触发 PA2108|使用描述性 Text 和 Tooltip，TabIndex 为 0。PAC 通过后仍要在 Studio 验证|
|连接身份与并发|Owner 不等于实际发件人。收到超时先查 provider trace。412 时读取当前 ETag、原认领与历史，再判断是否可继续|单次网页收件不证明自动连接器已验证。原生审批不确定时保留认领，禁止重复创建|

## Historical engineering record · earlier revisions

Read the dated sections below as checkpoints. The numbered walkthrough above and the two current matrices take precedence for deployment status.

## Completed operator-assisted delivery

The single-use authorization is consumed. Do not resend the example. The operator matched the From account, one recipient chip, exact generated subject and body, current amount and version, and the absence of prior delivery. The local ledger committed attempted before the Send action. Verification compared the recipient's raw headers and decoded plain text with the immutable intent and the sender's Sent Items. Only then was received committed. A subsequent ledger-only claim failed as expected.

Keep the web result separate from automation. A future connector acceptance would require independently approved sender binding, a new intent and a matching run and delivery receipt. Both notification workers remain disabled. No further work is scheduled.

## Updating one QA employee without granting a role

Select the exact isolated PAC profile and compare pac org who with the saved org and operator. Read systemuser with eq-userid and require an enabled account. Match the directory object ID to its internal email and the exact QA employee. Check that employee name, primary ID and address identify just one row and that no other row uses that object ID. Never copy the personal mailbox identity into the application role.

Use a private one-row migration package restricted to td_employeeid, the unchanged td_name and td_entraidobjectid. Keep plug-ins enabled. Preserve the original row and stop for any concurrent edit. Import once, then use pac org fetch --xmlFile to read back the ID, object ID, role, email, department and manager. Inline XML quoting failed in PowerShell. File-based readback succeeded without repeating the write. If reversal is required, verify the new value and current ETag and conditionally clear only the added attribute under change approval.

Operator-assisted mail uses scripts/qa_mail_ledger.py. Independently re-read the exact request and audit snapshot. Build the subject and body with prepare. Record queued once, verify sender, recipient and all-folder search, then obtain explicit send authorization. Commit attempted before invoking the web UI. Record received only after independent recipient evidence. Hold uncertain results. The ledger has no automatic sender.

## Submission and write confirmation update

The v19 decision is recorded before the version increment. Join the audit primary key and linked request, policy ID, active window and request idempotency key to the exact submitted row. Call reconcilePending from scripts/qa-handoff.mjs on the trusted server projection. Check integer cents, date boundaries, expenses, committed budget and both routing flags. A v0 decision is valid only for the corresponding pending v1. Require employee object ID, an active manager with a distinct directory identity and an independent finance identity when required. Re-read after claiming. Hold changes in role bindings, row version or decision. Never backfill the two historical records.

After a successful policy batch, read the policy by GUID, audit by GUID and department by GUID under the same delegated user. Require the expected policy values, matching audit actor and payload, and new row versions for the edited policy and department. A missing or inconsistent read returns RECONCILE, even after three successful batch responses. Compare the returned IDs before any further write. This is local candidate behavior only.

## Independent QA implementation · local only

Use [the recovery dependency gate](TRAVEL_DESK_RECOVERY.md). The registered personal developer account did not qualify. The suspended source still serves the existing validation-only integration. Keep the independent candidate separate.

1. Start from the reviewed Integrated QA PAC source with business.msapr. Use Python with PyYAML, PAC CLI and an empty private target. A base interpreter without PyYAML failed before packing. The installed PyYAML environment generated the candidate successfully. Substitute only the approved destination environment ID. No upload is performed by these commands.

~~~powershell
python -B scripts/qa-isolated-pages.py $source $candidate $environmentId
pac canvas pack --sources $candidate --msapp $app
pac canvas unpack --msapp $app --sources $readback --layout SourceCode
python -B scripts/verify-isolated-pages.py $candidate $readback
~~~

2. In Studio on a new isolated copy, rebind Employees and the other six tables. Require a unique, active employee mapping for the resource tenant object ID. The candidate reads User().EntraObjectId and fails closed when the mapping is absent. Review the App Checker for new lookup and delegation warnings. Replace legacy organization-wide access with server-enforced record access before sharing. Display filters alone are insufficient.
3. The Employee route saves a draft, submits from history with a busy guard, compares the returned request ID and refreshes. The current validation Flow does not create native approvals. For new events only, wire scripts/qa-handoff.mjs to a server-owned submitted-event source. Provide approvedScope, load, claimIfAbsent, createNativeOnce and bindApproval. Load the actual snapshot, active directory manager, native assignment search, version, current ETag and history. Reject incomplete reads. Use a transaction checking the parent ETag and conditionally creating the deterministic claim. Disable action retries for native creation. Persist its ID against the claim. Treat uncertain dispatch as reconciliation. Never reset a request to force a trigger.
4. Before a live deployment bind the two approval lists to assignedRows over authoritative unexpired grants. Keep native decisions in Approvals. The candidate adds reporting-line and finance-department checks and excludes self. The additional server projection remains a deployment prerequisite. Audit is read-only. The unbound policy screen shows read-only limits.
5. Host scripts/qa-policy-service.mjs under delegated authentication. The read and limits operations below use the same role and department gate as create and update. Return the policy version to the authorized editor. Never silently refresh the ETag on save.

~~~js
const read = await saveSyntheticPolicy(client, scope, {operation:'read', id})
if (!read.policy) throw Error('Access or scope denied')
const edit = {operation:'limits', id, etag:read.policy.etag, cap:25000, threshold:15000}
const result = await saveSyntheticPolicy(client, scope, edit)
~~~

In the approved custom connector expose ReadPolicy and SaveLimits. Bind the read response to varEditPolicy and store its original ETag. Map the service response fields to typed connector outputs. Replace the disabled save formula only after permission review and actual connector testing.

~~~powerfx
If(varCurrentRole="Administrator" And !varSaving,
   Set(varSaving,true);
   IfError(Set(varWrite,PolicyQA.SaveLimits(Text(varEditPolicy.id),varEditPolicy.etag,
       Round(Value(txtCap.Text,"en-US")*100,0),Round(Value(txtThreshold.Text,"en-US")*100,0))),
       Set(varWrite,Blank()));
   Set(varSaving,false);
   If(Coalesce(varWrite.saved,false),Refresh('Travel Policies');Set(varEditPolicy,Blank()),
      Notify("Save unconfirmed. Reconcile or reload.",NotificationType.Error)))
~~~

Validate precision before conversion and block stale or partial reads. Never bind the save button to the submission validation Flow. The production host, native handoff adapter and new connector remain undeployed.

## Current implementation boundary

Start with [the current runbook](#december-22--live-qa-runbook) and [the test log](TESTING_ACCEPTANCE_GUIDE.md#december-22-evidence-and-remaining-acceptance). Source, isolated runtime and production readiness are separate. Compact QA version 3 is the latest employee test app. Only the read-only policy and total service remains active among the project QA flows. The earlier approval and recovery paths are archived. Keep the original solution flows off. Dates and earlier plans below are historical.

## Build from a clean checkout

1. Open [Power Apps](https://make.powerapps.com/) in the correct tenant and select an isolated Developer environment with Dataverse. Confirm the environment ID, current user and maker rights. Review connection policies and quotas in [Power Platform admin center](https://admin.powerplatform.microsoft.com/). Use a shared sandbox for cross-user acceptance. Do not purchase or provision identities during setup.
2. In a clean copy run the commands below. Record Node, PAC and Python versions. Run generation only in a disposable checkout since it regenerates source. Use a fresh private output directory for tenant-bound files. Use Python with PyYAML for the layout tooling.
3. Open Solutions ? Import solution and inspect the publisher, schema and included components first. For a new environment use an unmanaged development package. Review all dependencies and map only approved connection references. Never import over an existing formal app. Keep generated credentials and deployment settings outside Git.
4. In Tables use the [field dictionary](DATA_MODEL_GUIDE.md) to check data types and option values. Populate departments, employees, policies, requests, expenses, approval history and audit events in dependency order with synthetic data. Check unique employee mapping, manager lookup, currency, inclusive date window and status before a positive test. An employee who can see someone else's row is a failed test.
5. In Canvas Studio select Data ? Add data ? Tables and bind the seven current-environment tables. Set Scale to fit, Lock aspect ratio and Lock orientation off. Use App.OnStart to resolve the signed-in employee and role. On EmployeeDashboard limit navigation by role. For each screen check the actual source expressions under src/canvas-app/TravelDesk/Src and compare the exported native source after testing. The later private layout transform contains the Business QA adjustments.
6. In [Power Automate](https://make.powerautomate.com/) open the solution-aware flow. Verify its trigger, owner, connection references, run-only permissions and response schema. For the Power Apps V2 reader accept one text parameter and return result as JSON text. Configure the Dataverse connection as provided by the invoking user. Re-bind in Studio after any input or response contract change. Use test-only approvers and native decisions. Do not turn on historical triggers.
7. Create a restricted QA document library in the approved SharePoint site. Require sign-in, prevent anonymous sharing, grant item access only to approved roles and confirm denial by direct link. Upload a synthetic file, read the native numeric ID and verify parent plus owner before linking an expense. Reject missing, wrong-parent or unapproved references. The earlier native upload test does not establish embedded upload or permission isolation.
8. Run node scripts/prepare-powerbi.mjs to create an isolated copy. Open the resulting TravelDesk.pbip in Desktop, verify all five CSV parameters and four active relationships, then run Refresh. Match the measure totals to the independently grouped rows described in [the report dictionary](../src/power-bi/DATA_DICTIONARY.md). Do not publish the private data model or credentials.

```powershell
node --version
python --version
pac --version
pac auth list
pac org who
pac solution pack --folder src/solution/src --zipfile artifacts/TravelDeskPowerPlatform_1_0_0_0_unmanaged.zip --packagetype Unmanaged
node tests/acceptance.mjs
node --test tests/canvas-pages.mjs tests/powerbi-data.mjs tests/dataverse-conditional.mjs tests/linked-qa-definition.mjs tests/qa-approval.mjs tests/qa-notification-worker.mjs tests/qa-operation-key.mjs tests/qa-policy-definition.mjs tests/qa-policy-matrix.mjs
python -B tests/expense_boundary.py
python -B tests/delivery_checks.py
```

| Source setting | Configuration and confirmation |
|---|---|
| td_sharedcommondataserviceforapps | Bind the target environment and verify caller identity on every read-only entry. |
| td_sharedapprovals | Confirm an eligible test approver before any native approval. |
| td_sharedoffice365 | Keep inactive until the test mailbox supports REST and the recipient is explicitly approved. |
| td_sharedsharepointonline | Use the restricted library connection. Test record and file permissions independently. |
| td_ApprovalReminderHours | Source default 24. The reminder flow is off. No scheduled reminder is claimed. |
| td_SingleApprovalThreshold | Source default 1000. Compare with the selected effective policy and the recorded snapshot. |
| td_SharePointSiteUrl | Supply the approved private site in the target environment. Never export the current value publicly. |
| td_OutlookSenderMailbox | Supply only an administrator-approved mailbox. A connected reference does not prove delivery. |

### Build and deployment recovery

On a failed import capture the operation ID, current solution version and missing dependencies. Reconcile publisher, lookup targets and connection references. Fix the source and use an unused version. On a failed run inspect inner branches and the returned JSON before retry. Preserve claim and correlation IDs. Never replay a completed decision. Verify that the imported XML state matches the intended active or inactive status and that the correct application ID appears on the Live row.

## Contents

- [Successful repair and annotated results](#successful-repair-after-activation)

- [Actual development chronology](#actual-development-chronology)
- [Current source increment](#current-source-increment)
- [Eight-page source inventory](#eight-page-source-inventory)
- [Recovery and rollout](#recovery-and-rollout)
- [Evidence awaiting publication](#evidence-awaiting-publication)

## Actual development chronology

Use [Development history](DEVELOPMENT_GUIDE.md#actual-development-chronology) for the dated timeline and
[QA results](QA_RESULTS.md) for the actual Studio, Dataverse,
Power Automate, SharePoint and approval operations. The protected evidence IDs
are indexed in [HANDOFF](DELIVERY_REVIEW.md). Use the current QA state above before reusing a connection. The formal app and flows have separate scope.

## Current source increment

- Studio > Tree view > ExpenseItems > Gallery Items: the failed comparison
  of a GUID with `Blank()` is replaced in the local source by a typed all-zero
  GUID comparison. Validate in Studio and preserve the already working literal
  filter if the platform rejects the candidate.
- The server total candidate uses the existing policy service, exact QA parent
  allowlist, invoker connection and bounded complete pages. It rejects negative,
  missing or mixed-currency values. The deployed 1.0.0.9 returned both verified QA totals. Later source changes require a separate
  reviewed deployment.
- `complete-policy-qa.mjs` checks the saved request, caller mapping, active
  effective policy, budget and amount constraints, and rechecks version and
  modified time before creating a snapshot. The scoped service now rechecks the department budget and draft version. The existing snapshot acts as a durable
  submission claim. Do not delete it to recover a partial submission.
- `scope-low-qa-approval.mjs` now creates a deterministic approval claim before
  updating the run ID, with distinct deterministic stage-history IDs. The QA deployment matched one new request and version. Readback confirmed the derived Manager history ID.

## Recovery and rollout

For a failed claim, read the audit row, native approval, stage history and
current request/version. `qa-operation-key.mjs` defines the reconciliation
decision contract. A completed history may permit a conditional state update;
an existing pending approval must be reused. Ambiguous native approval creation
or notification delivery requires reconciliation. A durable stage recovery
worker and CAS state update now have local reference implementations in
`qa-notification-worker.mjs` and `dataverse-conditional.mjs`. The generated
approval candidate persists a unique outbox intent; the generated manual
reconciliation entry (`build-qa-recovery-flow.mjs`) returns authorized durable
record evidence without side effects. The manual fault rehearsal ran against Dataverse. Unattended scheduling and mailbox delivery remain open. Never replay
completed A/B/C or low-amount records to test these changes.

Before deployment, export the existing QA Solution, review the scoped candidate,
restore the caller-provided connection after import, and verify exact trigger
scope. Capture before/after/error/validation images using the existing evidence
script. Follow [release scope](QA_RESULTS.md#release-scope) before pushing any
candidate. Raw screenshots and tenant-bound packages stay in protected storage.

## Eight-page source inventory

| Page | Runtime evidence | Source gap / next operation |
|---|---|---|
| Employee Dashboard | QA landing/navigation only | Full role dashboard, independent identity verification |
| New Request | Free-input QA draft/save/edit/policy/submit and return/resubmit verified | Source button now saves Draft v0; bind general validated server submit endpoint before deployment |
| Expense Details | QA add/edit/reload, receipt link verified | Both Player totals passed. 501-row boundary passed. Write invalidation pending |
| Request History | QA employee history selection and same-GUID edit verified | Dedicated page source filters employee lookup; publish and verify |
| Manager Approval | Native Approvals real responses verified | Workbench source now links native portal; assigned row security and page runtime pending |
| Finance Approval | Native Approvals real responses verified | Same workbench gap; no direct client status Patch |
| Policy Management | Real isolated policy data validated via service | Gallery source present, admin editing and independent admin identity pending |
| Audit History | Actual Dataverse history verified via PAC | Gallery source present; role-scoped Player access pending |

The local role fallback is Unassigned when no employee mapping exists. Canvas
filters are usability controls; the current organization-owned tables still
require a separate server-side ownership migration before multi-user release.

## Evidence awaiting publication

The following historical evidence queue predates the reviewed crops. Keep any missing originals marked unavailable.
The following exact capture folders are indexed for later access, redaction and
annotation. Use screenshots only for the operation recorded by the capture.

| Capture folder | Caption and annotation target |
|---|---|
| `20261221T0029181700706Z-failed` | InvalidTemplate; highlight failed Condition and Boolean parse error |
| `20261221T0037039747552Z-passed` | Low amount response; highlight approval result |
| `20261221T0531235755795Z-passed` | Manager returned v1; highlight response |
| `20261221T0546485208502Z-passed` | Revised same record; highlight USD125 and save notification |
| `20261221T1019407320335Z-passed` | Actual v2 successful run; highlight run outcome |
| `20261221T1021284302744Z-passed` | Stale run guard; highlight Condition False |
| `20261221T1654498296947Z-passed` | Actual SharePoint upload; highlight filename |
| `20261221T1655473053609Z-passed` | Library native item ID; highlight ID column |
| `20261221T1706458318721Z-passed` | Invalid receipt ID rejected; highlight error |
| `20261221T1707298032057Z-passed` | Valid receipt ID linked; highlight success |

Before public use, irreversibly cover organizational identity, mailbox, URL,
environment, app, record and approval identifiers and unrelated browser tabs.
Retain original private captures unchanged. No redacted image is claimed until
its contents have been inspected.

## December 21 published expense total checkpoint

The Gallery Items formula compares the primary GUID with a typed all-zero GUID in empty-parent mode. Studio reported no formula errors, saved at 14:27:49 Pacific, and reported Publish successful. Evidence `20261221T2228510060303Z-deployed`. In the existing Player, use the latest-version Refresh notification and QA expense details. Calculate server total appeared (`20261221T2230146154085Z-passed`). At that earlier checkpoint the policy/total flow was Draft. Its run-only connection change returned to owner-provided after refresh despite Save and OK; runtime acceptance remains open. Protected evidence `20261221T2231594113286Z-fixed` is an intermediate connection dialog capture, not persisted-configuration proof.

### Flow activation nesting failure

Flow details confirmed caller-provided execution (The user who runs the flow); PAC confirmed `runtimeSource: invoker` and Active connection reference. In Flow checker, expand This flow is off and select Turn this flow on. The service rejected four accumulation actions at nesting level 9 (maximum 8). Evidence `20261221T2239100290434Z-failed`. The original policy and expense branches were separated into sequential siblings in `scripts/add-qa-expense-total.mjs`; the policy branch remains identical, and only an exact independently authorized expense call replaces its default denial. `tests/qa-policy-definition.mjs` checks this and the generator enforces depth <=8 with top-level depth zero. An isolated 1.0.0.9 repair package was generated, with the original package retained for rollback. Later activation and Player results are recorded below.

The 1.0.0.9 import and activation succeeded (`20261221T2243344259285Z-deployed`). Open the first new run, Expand all action groups, Zoom view to fit, select Read expense total parent. HTTP 401 Unauthorized, initial failed run; evidence `20261221T2246230284060Z-failed`. Studio > More > Power Automate > existing QA flow > More options > Refresh, Save and Publish (`20261221T2248560648148Z-deployed`), Player latest-version Refresh. Retry still failed closed (`20261221T2250105674214Z-failed`). The later active-flow repair is recorded below.

## Reproducing the December 21 binding repair

1. In TravelDesk-Dev identify the isolated QA Studio tab and the same app in PAC. Back up the app with `pac canvas download --name "<QA display name>" --file-name "<protected folder>/before.msapp"`. Keep the downloaded package private.
2. In the failed run expand Validate and Expense total authorized. Open Read expense total parent. Record the HTTP status and the reason field alone. A handled error can leave the run green.
3. After Refresh alone failed, use Power Automate → the QA policy flow → More options → Remove from app. Use Add flow and select the same instant flow. This changes the app binding only. Keep Dataverse provided by the caller. [Microsoft's V2 trigger guidance](https://learn.microsoft.com/en-us/troubleshoot/power-platform/power-automate/flow-creation/known-issues-power-apps-v2-trigger) describes this sequence.
4. Check formulas, save and compare the saved application with the backup. All five YAML entries matched here. Confirm the exact app and Developer environment in the publish dialog. In Player accept the latest-version prompt before testing. Restore the previous app version if pages or formulas change unexpectedly.

| S016 → 父项读取返回 Unauthorized |
|---|
| ![Retrospective crop of the second failed run showing Unauthorized](expense-401-redacted.png) |

This annotated crop was captured retrospectively from the second run detail panel. Only the status label was retained. The diagnostic caption comes from the action output. The protected original remains separate.

### Building the eight-page candidate

Run `node scripts/build-canvas-source.mjs --bindings-only` to regenerate the seven local bindings. The full build invokes PAC before copying the compiled app into solution source. Run it in an isolated checkout because it updates the solution binary and metadata. Verify the copied file hash and unpack to a new folder. Check eight screen files plus App. PAC warns that Experimental layout is deprecated. Conversion to the current source layout and Studio validation are separate work.

The QA backup has three screens. Keep its working receipt and flow bindings during migration. The portable Expense Items screen intentionally shows Total unavailable until an authorized service is attached. No client Sum is presented as a full total.

| S038 → 修复绑定后的旧版发布成功提示 |
|---|
| ![QA publication confirmation cropped to the status text](qa-publish-redacted.png) |

The deployment capture is from the publication step. The latest Player subsequently rejected the total. The 15:31 run repeated the same authorization-header error after the binding replacement. Do not repeat a refresh or replacement without new evidence.

## Successful repair after activation

The run-only setting had to persist on the active QA flow. Open the flow details, confirm On and verify the Run-only user section shows no sharing. Use Edit within that section. In Connections Used select Microsoft Dataverse → Provided by run-only user. Acknowledge OK before Save. Reload details, open the same section, and verify the selection persists with Save disabled. Check the workflow is still Activated. Do not rely on the exported invoker property or the plan label alone.

In the existing published Player select QA expense details. Load the first approved parent, verify its identifier privately, and select Calculate server total. Load the second parent and check that the first amount disappears before recalculating. Compare both responses to independent Dataverse results.

| S018 → 父项一，2 行共 22 美元 |
|---|
| ![First QA parent returned two expenses totaling USD 22](expense-parent-1-redacted.png) |

| S019 → 父项二，1 行共 5 美元 |
|---|
| ![Second QA parent returned one expense totaling USD 5](expense-parent-2-redacted.png) |

These are annotated crops of the live results captured during validation. The original “1 rows” label remains visible for traceability. Correct the singular form at the next app revision. The connection-setting screenshot is unavailable. No live batch-limit verification is implied.

## Expense aggregation beyond the client limit

1. Check MaxGetRowsCount in the downloaded QA app (500). Export the active policy solution and verify the caller connection in the active flow. Keep the formal app and approvals unchanged.
2. Use scripts/build-expense-fixtures.py in a protected directory. Require an empty collision query before importing. Verify three Draft v0 parents and 502 child rows. Reserve the empty and single-row parents as controls.
3. Build the restricted service extension with scripts/extend-qa-boundary.py from the verified 1.0.0.9 export. Version 1.0.0.10 failed inside Dataverse with HTTP 400, 0x80060888. A countcolumn over Money returned Int32 where the serializer expected Money. Inspect the failing action even when the outer run completes.
4. Version 1.0.0.11 counts primary keys and checks invalid amounts separately. After import verify activation and the run-only connection. Use the published Player, load each authorized draft, check that the old result disappears and select Calculate server total. Match the returned identifier privately to the selected record.
5. Compare the results to independent grouped FetchXML and inspect the exported definition. Preserve the previous solution version for rollback. Do not reuse these drafts for submission.

| S017 → 501 行计数，金额由另行对账确认 |
|---|
| ![Retrospective crop of the Player row count](expense-501-redacted.png) |

The window clipped the amount. The crop documents only the 501 rows. The Player text and independent totals are recorded in [QA results](QA_RESULTS.md). The single-row screenshot and successful inner-action screenshot are missing. A failed-action capture is retained privately.

## Desktop report repair

Desktop rejected the report without themeCollection. Supply an empty collection, omit the unused null connection and keep CSV source column names unquoted. After refresh the chart repeated the grand total every month. Check the four business relationships in Model view. Restore the active many-to-one StartDate to Date relationship and apply the monthly measure in TravelRequest.tmdl. Refresh, compare January 2024 against USD 64,935.28 in Executive Overview, and verify all grouped outputs before saving the private copy. See [reconciliation](../src/power-bi/DATA_DICTIONARY.md#desktop-checkpoint).

## Reproducing the submission guard and recovery tests

### Scope and deployment

1. In Power Apps → Solutions open the isolated QA policy solution. Record the version, exact environment, current invoker and active state. Export the unmanaged rollback package. In Power Automate confirm the run-only connection is provided by the caller. Keep the formal app and workflows untouched.
2. Provision six new synthetic Draft v0 records with distinct random request IDs and a dedicated employee department. Use the private manifest field ids with keys ZERO, END, MAP, CAP, RACE and CLAIM. The values respectively represent zero amount, dates outside the policy, missing department, USD 5,001, USD 99 and USD 91. Require a zero-collision query, verify each lookup and check for zero history before deployment. The valid submission needs an authorized native approval recipient.
3. From the protected working directory use the repository tooling below. Keep output files in a private directory. Never distribute an exported workflow, the native resource bundle or the manifest.

```powershell
python -B scripts/build-qa-submit.py $guard12 $scope $candidate
pac solution import --path $candidate --activate-plugins --async --max-async-wait-time 8
pac solution export --name TravelDeskQAPolicyRuntime --path $readback
pac solution unpack --zipfile $readback --folder $review
```

The example starts from the archived 1.0.0.12 scaffold. Do not import it over a newer version. Generate a fresh increment after comparing the current export. Check all request and submit expressions for the exact allowlist, both expense branches for equality and the connection for impersonation.source = invoker. The first deployment returned a generic failure on zero. Version 1.0.0.14 returns the negative decision only when validation succeeded and passed is false. Only Mark_submitted success can return submitted = true.

4. Generate the linked workflow with scripts/scope-low-qa-approval.mjs from a private, authorized version-one scaffold. Inspect the held filter before activation. Restrict the released trigger to the new exact GUID and name, Pending Manager and version 1. Disable native email and reassignment in the QA copy. Require one approved recipient, a matching submission snapshot and run concurrency of one. The claim runs before Update_a_row. Manager and Finance history use distinct keys. After export compare the complete definition against the reviewed candidate.
5. Follow the [actual test sequence](TESTING_ACCEPTANCE_GUIDE.md#formal-submission-and-concurrency). The 30-second delay exists only for the isolated RACE fixture. Record the QA budget before changing it, inspect the intervening revision and restore only if the value is still the test write. Keep all real decision IDs private.

### Dataverse recovery web resource

Under Solutions create a separate unmanaged QA solution with an HTML web resource. The private input to scripts/assemble-qa-recovery.py contains user, organization, request, number, intent, test and events. Use the actual authorized IDs and the linked notification key. Allocate seven new GUIDs for test and six events. Keep the generated files outside Git. The Python builder loads the conditional transport, retry policy and worker, checks the JavaScript syntax with Node and writes recovery.html.

The solution root for type 61 must use the resource schemaName. Using only an ID failed at import. The XML declaration uses utf-8. Open the resource in the signed-in Dataverse environment. WhoAmI, approved parent version, exact test request and linked intent must match before buttons appear. The resource writes only the new audit keys. No mail transport is configured.

```javascript
const etag = entry['@odata.etag']
const result = await transport.updateObserved('td_auditlogs', test, etag, {
  td_newvalue: JSON.stringify({ state: 'unknown', failures: 0 })
})
if (result !== 'UPDATED') throw new Error('Reconcile the existing claim')
```

Select initialize once. A duplicate conditional create and competing stale worker should both return 412. Resume only after confirming the injected interruption preceded dispatch. Select attempt, observe the persisted nextRetry and check that an early retry is refused. After the 60-second and 120-second waits invoke the next attempts. Select verify. Require three failures, no fourth dispatch, and unchanged live notification content and ETag. The solution readback matched the locally reconstructed resource.

### Eight-screen Studio workflow

The initial isolated solution import used the older Experimental format. The cloud accepted the component but Player failed to publish it. A second import with a modified resource cache returned ErrOpeningDocument_UnknownError. The working editor path preserved the complete native resource file and used the current page sources. Use a private directory, Python with PyYAML, and the updated policy collection name td_travelpolicys.

```powershell
python -B scripts/build-qa-pages.py $freshStage
pac canvas pack --layout Experimental --sources "$freshStage/app" --msapp $packedEight
pac canvas unpack --msapp $workingQA --layout SourceCode --sources $native
python -B scripts/modernize-qa-pages.py $packedEight $nativeResource $modern
pac canvas pack --layout SourceCode --sources $modern --msapp $studioInput
```

Open [Apps → Import app → From file](https://learn.microsoft.com/en-us/power-apps/maker/canvas-apps/export-import-single-app) in the same Developer environment. Select the local candidate. Inspect all eight names in Tree view. Add Approval Records and Audit Logs using Data → Add data → Tables in the current environment. Keep the existing five native data sources. In App checker → Formulas inspect the first error by property. On ExpenseItems the gallery's Self.Selected caused 22 cascading errors. The repaired formula cleared all 22 in Studio.

```powerfx
Set(varEditingExpense,ThisItem);
Reset(txtExpenseDescription);
Reset(txtExpenseAmount);
Reset(dpExpenseDate);
Reset(txtReceiptReference)
```

Save only to the isolated target. A read-only notice followed the first Save as. The independent Travel Desk Business QA app appeared in the cloud inventory after a delay. The separate Pages QA solution still held the older version. Verify the correct target with the commands below.

```powershell
pac canvas list
pac canvas download --name "Travel Desk Business QA" --file-name $privateDownload
python -B scripts/verify-qa-pages.py $privateDownload
```

The downloaded standalone app passed this check. Dataverse canvasapp lookup by display name did not return a solution component. Keep the standalone document and the failed solution package separate. Review accessibility and performance separately. The standalone eight-page Player and 390 px run are still open.

### CI and rollback

Run the exact test commands in .github/workflows/validate.yml on each increment. Also pack the isolated candidate, inspect root components, compare readback and verify the runtime. Stage only reviewed source, tests, guides and annotated evidence. Check both Git identities, the staged diff and public artifact boundary. Push only the authorized SHA and match the Actions head SHA. A successful source job gives no runtime assurance.

For rollback stop new QA entry, preserve running IDs and export the current package. Restore a known good app version from Apps → Details → Versions and publish only after checking its identity. For an unmanaged workflow repackage the previous scoped definition with an appropriate new version. Validate caller permissions, exact trigger and queue state before enabling. Do not replay an approval or delete a durable claim to force a retry. No production rollback was necessary.

## December 22 • Live QA runbook

The separate Business QA v1 and Compact QA v1 apps have different IDs. Preserve their private native downloads. Never target the original app. In Maker select the Developer environment, Apps → My apps and search by exact name. Open Details → Versions and record the Live row. Use Play from that record. Compare the name, account, environment and current release before accepting any result.

### Restore the tested layout

Use a new private directory for every build. The first argument to the layout script is the unpacked Business QA v1 download. The file must be named business.msapp before unpacking so the resource is business.msapr. The transform keeps that resource and the seven table references. The verified layout uses blank defaults, an 18-character suffix after the 12-character QA prefix, and lowercase yyyy-mm-dd. The candidate option adds accessibility labels. This last option is local only.

```powershell
pac org who
pac canvas download --name "Travel Desk Business QA" --file-name "$private/business.msapp"
pac canvas unpack --layout SourceCode --msapp "$private/business.msapp" --sources "$private/business"
python -B scripts/layout-business-qa.py "$private/business" "$private/verified"
pac canvas pack --layout SourceCode --sources "$private/verified" --msapp "$private/compact.msapp"
python -B scripts/layout-business-qa.py "$private/business" "$private/candidate" candidate
```

Use Import app → From file for an isolated copy. Check all table and flow bindings. In App checker → Formulas require zero errors. Inspect Accessibility and Performance separately. The observed checker reported 17 accessibility and two performance findings before release. In Save as select a fresh QA name. Never confirm a replacement of an existing app without a separate review. Select Publish this version. Reopen from the app list, read the Live version, download again and inspect each screen in Src.

For a short viewport use the actual properties below. The label references the verified parent, so switching to a new request clears the previous amount. Recalculate on entry and after a successful Patch. The full OnVisible and btnExpense.OnSelect expressions are assembled by scripts/layout-business-qa.py.

```powerfx
// dtEnd.Width
If(App.Height<540,dtStart.Width,280)
// galExpenseItemsItems.Height
If(App.Height<540,Max(62,App.Height-287),Max(100,App.Height-418))
// lblExpenseTotal.Text
If(!IsBlank(varBusinessParent) And varBusinessParent=Text(varExpenseRequest.'Travel Request'),
   "Total $"&Text(varBusinessSum,"[$-en-US]0.00"),"Total unavailable")
```

### Read-only expense service

The tested generator requires the retained 1.0.0.14 export as source. Verify a single caller-to-employee mapping and a fresh scoped version-zero draft before generating a package. Compare the draft employee with the caller. Reject unrelated or closed requests. The live 1.0.0.17 definition removes Submit_if_requested. A new deployment requires an unused higher version, the correct existing run-only connection and a readback diff. No public package contains the caller or the fixture identifiers.

```powershell
python -B scripts/qa-business-read.py $source14 $employeeId $draftId $draftNumber $privateZip
pac solution import --path $privateZip --activate-plugins --async --max-async-wait-time 7
pac solution export --name TravelDeskQAPolicyRuntime --path $verifiedZip
pac solution unpack --zipfile $verifiedZip --folder $exportFolder
```

Preserve the caller check for x-ms-user-email and the invoker setting. Restrict the Business QA path to the mapped employee and the designated record or the QA prefix, status Draft, version 0 and a nonempty currency lookup. Interpolate only the Dataverse parent UUID into FetchXML. Do not return a partial result when a page, amount or currency check fails. Example expressions used in the service follow.

```text
@last(split(triggerBody()?['text'],'|'))
@body('Boundary_parent')?['_td_employeeid_value']
@first(body('Boundary_aggregate')?['value'])?['amountsum']
@string(if(equals(actions('Validate')?['status'],'Succeeded'),variables('decision'),json('{"passed":false,"reason":"Validation failed"}')))
```

Version 15 imported but the flow stayed off. Flow checker showed zero errors. Activation exposed an extra @ inside or at position 361. Version 16 removed that prefix. Its wrapper succeeded but Player showed no total because _td_employee_value was the wrong lookup. Version 17 uses _td_employeeid_value. Verify the successful amount against the expense table filtered by the same parent. Treat a successful action wrapper alone as inconclusive.

### Automatic recovery

The earlier web resource proved manual reconciliation. A separate solution exercised unattended recovery with synthetic events. Before recreating the exercise, use a new scope in an empty authorized test environment. Check both generated collision queries and solution inventory. Never import the queue file twice. Never connect a real transport to this fault harness.

```powershell
python -B scripts/build-qa-auto-recovery.py $lowApproval8 $work
pac org fetch --xmlFile "$work/collision.xml"
pac org fetch --xmlFile "$work/query.xml"
python -B scripts/build-qa-auto-recovery.py schedule $work
```

The initial event trigger did not start for the migration insert. Keep that observation separate from the successful run. For a fresh reproduction, insert the synthetic queue from queue.zip once with pac data import. Import scheduled.zip only after verifying the queue. In Power Automate verify Scheduled, every two minutes, concurrency one. An isolated dependency check receives HTTP 404. Only that expected missing dependency enters a one-minute wait. A later action creates the synthetic dependency and retries once. The internal receipt and completion audit have distinct persistent keys. The second poll reads the receipt and writes one duplicate event. Export the solution, confirm the definition and compare event IDs. Turn off the worker via the solution's selected Cloud Flow row. Confirm Draft with PAC and export again.

This single-queue pilot does not sweep arbitrary failures or recover an unknown external send. For production use a server-side dispatcher with independent owner and recipient checks. Store operation, request, version, recipient key, attempt count, nextRetry, state, lease expiry and provider correlation. Use a unique operation key and conditional claim. Disable the mail action's implicit retries. Only known pre-dispatch failures may be rescheduled. Keep ambiguous delivery in reconciliation.

```text
for row in due_pending_rows(now, bounded_page):
    verify_parent_version_recipient_and_access(row)
    if not claim_if_match(row.etag, state="unknown"): continue
    if delivery_evidence_exists(row.key): reconcile_without_resend(row)
    elif safe_to_dispatch(row):
        try: persist_receipt_and_audit(send_once(row.key))
        except ConfirmedNotSent: schedule_or_stop(row, delays=[60,120], max_attempts=3)
        except UnknownDelivery: hold_for_operator(row)
```

### Solution handover

In Maker → Solutions → New solution choose Travel Desk Lab, unmanaged version 1.0.0.0, preferred solution unchanged. In Travel Desk Compact QA select Add existing → App → Canvas app → Outside Dataverse. Choose the single Compact QA app. A Studio lock blocked the first attempt. Save and exit the authoring session normally. If the message persists after closing all sessions, follow its 15-minute wait and retry. Verify the app is now in Objects, check dependencies and run-only connections, then export, unpack and compare all eight YAML documents, current Live version and bindings. Reopen Player after conversion. On December 22 the retry succeeded after normal Studio exit and the 15-minute wait. The unmanaged 1.0.0.0 export contained one Canvas root (type 300). Its app matched Live v3 byte for byte across the conversion. The same Player URL reopened successfully.

Keep the current application and policy archives together. A rollback must preserve the read-only boundary. Stop new use, retain evidence, restore the last confirmed QA app version and publish after checking its bindings. Do not reactivate old submission fixtures when rolling back reads. Reconcile queues without replaying any completed approval.

## Compact revision and readback check

In Studio select NewTravelRequest → txtDestination and txtPurpose and set each Default to an empty string. On btnSubmit → OnSelect keep the existing Patch and use the request-number expression below. The prefix is 12 characters. The source limit is 30. For dtStart, dtEnd and ExpenseItems → dpExpenseDate enter the lowercase custom format shown here. Uppercase text rendered as a literal instead of a date. Inspect the actual live values after refreshing.

```powerfx
"TD-QA-PAGES-" & Left(Substitute(Text(GUID()),"-",""),18)
"yyyy-mm-dd"
```

Read the published Compact app with pac canvas download into a private folder. Run python -B scripts/verify-compact-qa.py with the downloaded msapp path followed by the directory generated in verified mode. The December 22 standalone source comparison covered all eight screens, App properties and seven table names. A separate local candidate adds accessibility labels. It was packed but has no live checker result. Record the Live row, not just the Studio saved notification, before a release decision.

## How to handle a blocked tenant

If a connector or table grant is unavailable, preserve the native error, keep the connection reference disabled and continue the unrelated checks. Confirm the signed-in profile again after an administrator provisions access. Treat extra privileges, failed readback, active test schedules and unreconciled dispatches as explicit release issues. The [test guide](TESTING_ACCEPTANCE_GUIDE.md) distinguishes local guards from account-level validation.
## December 22 follow-up | Integrated QA

Use the Integrated QA app for this increment. The earlier Compact QA package is the rollback reference. In Maker open Apps → Import app → From file and select the private PAC package generated by `scripts/qa-integrated-pages.py` from the original Business download. Use Save as with a distinct name. Never replace the formal app. Studio rejected 24 Classic/Button AccessibleLabel properties (PA2108) even though PAC packed them. Use descriptive button text and Tooltip, label input fields and give each of six galleries TabIndex 0. Move resets to NewTravelRequest.OnVisible and remove the unused mobile flag. Open App checker and recheck. The new version cleared formula, accessibility and performance checks. Documents and Approval Records remain unused bindings. Automated checks do not certify screen reader behavior, delegation or latency.

Download the new app after it becomes visible in the correct environment. The first PAC and Maker reads missed it for several minutes. Compare all screens with `python -B scripts/verify-compact-qa.py <download> <generated-source> integrated`. The verifier allows Studio to omit only four known literal defaults. The saved app includes six additional controls across History and Policy. Keep downloaded packages and connection settings private.

### Employee submission

Select the saved draft in Request History. The button disables during the call and after refresh for non-drafts. The core Power Fx call is

```powerfx
ParseJSON('TD-QA-PolicyValidation-20261219'.Run(Text(q.'Travel Request') & "|submit").result)
```

Use `scripts/qa-player-submit.py` against private exports 1.0.0.14 and 1.0.0.17 only after a separate Dataverse read identifies a fresh QA draft. Dataverse can issue sequential GUIDs. Validate canonical nonzero form and bind both ID and request number. The 1.0.0.18 import requires invoker credentials, the authenticated QA email, mapped employee, Employee role, department, draft, version zero, policy and budget checks. Compare the draft ETags on reread. One literal audit primary key precedes the request update. The pre-write comparison is not a transactional If-Match on the final update. A failed write after the claim requires reconciliation. All older submission keys and the artificial budget-delay branch are outside the write window. Only one new draft is enabled. Do not expand this to general submissions without transactional authorization, assignment and downstream approval routing.

### Policy and notification deployment gates

The Administrator page supports cap and threshold entry in minor units. The deployed QA Flow has no policy writer. It fails closed for this command. Host `scripts/qa-policy-limits.mjs` in an approved transactional service. On read, issue a session-bound snapshot with the record ETag. At save, resolve the authenticated business principal independently of Canvas, lock policy and department, read every effective window, validate the snapshot and conditional write, and audit the two changed fields in the same transaction. Publish only after stale reads, overlap, direct access, audit failure and unauthorized-role tests in a shared sandbox. A directory admin role is never required for the business user.

For a single approved synthetic message use Connections → New connection → Outlook.com, verify the personal account separately, and map the connector reference in the private settings file. Use the isolated `scripts/build-qa-personal-mail.py` package, independently read the binding and workflow while off, then verify the unique queue primary key before turning it on. Keep one serial recurrence every three minutes, one pre-dispatch retry after one minute and no automatic transport retries. Inspect the recipient copy separately. If transport status is ambiguous, hold the claim, inspect the mailbox, and never replay blindly. Turn off the worker after the duplicate audit. Roll back the app by returning to Compact QA. For the service, restore the verified read-only definition with a newer QA solution version and confirm its invoker connection. Keep historical claims and audit records intact.
### New-draft service 1.0.0.19

This version supersedes the single-record window above. Query the verified Employee test row with a FetchXML createdby eq-userid predicate and retrieve its department and system user. The legacy request table has no ownerid field. Do not infer user-owned security from the separate seven-table security pilot. Build with `scripts/qa-new-drafts.py` using the v18 export, verified creator, QA department, UTC cutoff and private output path. Import into the isolated environment and verify the exported action graph and invoker setting before testing.

The command must be a GUID followed by `|submit`. Before any aggregation, require the canonical Dataverse GUID to match the input. Reuse that server ID for the filter, audit claim and write. The existing sender, Employee mapping, status, version, policy, currency, expenses, department and budget guards remain. A separate createdon cutoff excludes earlier records. Only the mapped QA creator is eligible. The service accepted a fresh draft whose ID was unknown when packaged. Select the intended row explicitly after saving because a previous gallery selection may persist. Native approvals remain off for this test. Never infer manager routing or identity isolation from Pending Manager alone.


## Isolated policy editor and recovery

Follow the [capture and restore procedure](TRAVEL_DESK_RECOVERY.md) before touching a suspended environment. The existing validation workflow is separate from the new local write candidate. No live write endpoint is deployed.

1. Keep the [role and sandbox gate](DELIVERY_REVIEW.md) closed until independently authorized. Resolve the four SharePoint privilege differences. Create a new synthetic USD department with prefix TD-QA-POLICY-. Validate the resource tenant object ID, business administrator role GUID and org from server configuration. Verify complete policy read scope. Prevent writes outside the service through Dataverse security and a server-side validation plug-in for any alternate path.
2. Host scripts/qa-policy-service.mjs behind authenticated delegated access. The host must validate issuer, audience and caller and acquire a delegated Dataverse token. Keep the approved org, actor, role, department and currency outside the request. Never accept role or connection identity from Canvas.

~~~js
const client = delegatedDataverse(approvedOrigin, getCallerToken)
const result = await saveSyntheticPolicy(client, reviewedServerScope, input)
~~~

3. Bind a reviewed connector in Studio. Map operation, id, etag, name, active, cap, threshold, hotelCap, from and until. Use integer cents and ISO calendar dates. Create with null id and etag. For update keep both from the server read. Disable Save while busy. On conflict reload the record and ask the editor to compare changes. On RECONCILE read policy and audit IDs before further action.
4. Confirm td_travelpolicys and td_departmentid against the target metadata. The exported source confirms both names. Verify optimistic concurrency, a row version advance on same-value department update, transactional rollback, audit length and date behavior. If the department version does not advance, block deployment and replace that mechanism with a transactional plug-in updating a dedicated version column. Never grant global department write to make the test pass.
5. Save, publish to the isolated group, and execute the [policy tests](TESTING_ACCEPTANCE_GUIDE.md#preservation-and-receipt-checks). Keep the personal worker disabled until connector identity and destination are reauthorized independently.

## Scoped technical revision · frozen local candidate

Use the [technical matrix](TECHNICAL_COMPLETENESS.md) for deployment status. This revision supersedes the disabled policy editor only in the isolated candidate. The old app and standalone validator are unchanged.

1. Use the protected hardened source containing business.msapr, the eight screens and App. Keep the signing key in separate protected custody. Use the installed PAC SDK assembly and a Python interpreter with PyYAML. The CLI also uses Python 3.12 and Node 20.

```powershell
./scripts/Test-TechnicalCandidate.ps1 -Source $hardened -Output $newPrivateDirectory -SigningKey $separateKey -SdkDll $sdk -YamlPython $yamlInterpreter
```

2. On an authorized empty target only, use the recovery procedure for TravelDeskScopedQA. Validate ownership first. Register TravelDeskGuard.dll with the Plug-in Registration Tool under the scoped service user. Configure department GUID, USD currency GUID and service systemuser GUID separated by commas. Register synchronous PreOperation Create and Update on both td_travelrequest and td_expenseitem. Do not share or unlock writes until verifying these steps. Direct non-service status changes must fail. Draft expense updates require parent, amount and original ownership. The service identity is privileged and must be restricted to the reviewed host.
3. Generate the connector and workflow definitions with `node scripts/qa-host.mjs <new-private-folder>`. Copy scope.example.json outside Git. Resolve the target organization through WhoAmI, the service user, worker object ID, currency, synthetic department and resource-tenant directory identities. Configure the roles map with Employee, Manager, Finance and Administrator role IDs. The people map uses object ID keys with role, department, employee row ID and, only if approved, numeric sharePointId. Set adminRole and actor independently. Restrict requests and employees to explicit approved synthetic GUIDs. Add each fresh draft to scope after owner review. Never add historical delivery keys to allowedKeys.
4. Mount runtime(cfg, credentials).execute(session, body) at POST /travel-qa/command behind authenticated ingress. Check issuer, tenant, audience and scope before dispatch. Supply service(origin) and onBehalfOf(session, origin) from the tenant credential provider. The latter must represent the current user. Use credentials.invoke(name, body) for existing protected adapters or configure an already approved gateway and gateway() token provider. No new gateway purchase is required by the source. Never trust request-supplied identity, role, grants or target URLs.
5. Under Power Apps → Custom connectors import connector.json, replace the invalid host and OAuth placeholders and restrict to the delegated execute scope. Bind the resulting TravelDeskQA connector and the existing expense validation service in a **new** QA copy. Check the Execute operation accepts a body record and returns the result string. Inspect Power Fx after rebinding. Example from the generator follows.

```powerfx
ParseJSON(TravelDeskQA.Execute({command:JSON({op:"mapping",id:Lower(Trim(txtQAEmployee.Text))})}).result)
```

6. Under Policy Administration select New or Edit. Cycle through three pairs of fields with Next fields. Use whole USD cents, ISO dates and an optional inclusive end. Save returns a result only after policy, department and audit readback. Reload after a conflict. For RECONCILE compare the persisted policy and audit before making a new request. Routing → Read mapping returns employee and department versions. Save mapping validates all principals. Recheck pending requires separate authorization, current native assignments and an existing conditional-claim adapter. Never bind the historical fixed-request webhook to this endpoint.
7. Feed authenticated native creation and revocation events to syncAssignment. For a projection set assignmentFeedReviewed and projectedFeed only after independent feed verification. For authoritative lookup return complete and items with approval, principal, request, stage, environment, version, active and epoch-millisecond expires. Recovery requires live lookup. Its resume adapter must enforce the supplied key and ETag and return accepted and key. The app delegates decisions to the native approval page. It never patches approval status.
8. In each separate disabled Flow import or recreate the corresponding template. Bind shared_outlook or shared_office365 independently. Restrict the HTTP trigger to the authenticated service only. Explicitly verify the sender and eligible mailbox. Leave enabled false and recipients and keys empty without a new authorization. Send_once uses SendEmailV2 with retryPolicy none. The success response returns `@workflow()?['run']?['name']`. Provider acceptance alone does not establish receipt.
9. The scheduled host takes watch entries containing id, version and status. The value observe evaluates the current business state. Each event also requires its computed key and approved recipient. runtime.start(report) polls every minute after scheduler approval. It returns the stop function. Persist the report in private custody. Each actual dispatch also requires enabled and connectionVerified. Stop scheduling on uncertainty, inspect queue transitions and provider records, then use reconcile with independently reviewed evidence. Keep the original webmail blocked.
10. Import into a separate app, bind and check formulas before publishing to any pilot. The new service projection removes raw approval and audit reads. The generator removes unused Documents and Approval Records and the now unused Audit Logs binding only in the candidate. The actual Studio checker still needs a run. Keep previous packages for rollback.
