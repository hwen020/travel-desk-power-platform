# TravelDeskQA · HTTP 后端运行手册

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
