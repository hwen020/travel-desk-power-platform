# Travel Desk recovery runbook · 22 December 2026

**Windows deployment update.** [One-click start, stop and isolation checks](LOCAL_LAUNCH.md). Stop only launcher-owned processes. Keep credentials and restore snapshots outside the public release.

## R10. PostgreSQL 恢复顺序

1. 先停止写入，记录目标库与源版本。保护 TD_HOME。执行 `node backend/standalone/manage.mjs backup td_lab local.json`。REPEATABLE READ 导出十张业务表，含账号验证摘要与合成附件，排除会话。快照和校验文件均须受保护。不要将其加入 Git。凭据单独保管。
2. 在已初始化的独立集群运行 `node backend/standalone/manage.mjs restore td_rehearsal_target local.json`，再执行 `node backend/standalone/manage.mjs verify td_rehearsal_target local.json`。本次恢复使用同一 PostgreSQL 集群的不同数据库，未验证跨主机迁移。若迁移到新主机，先按 D10 初始化独立集群，安装兼容版本，离线安全传递快照和校验文件。不要复制 live 数据目录。
3. 用事务恢复 schema、账号、部门、政策、申请、费用、任务、审计、幂等及通知，保留 UUID 和外键。先核验再启动服务，登录会改变审计。目标库通过 TD_DATABASE 选择。重新登录后检查分配、待办、通知、合成附件、报表与权限。外部邮箱不参与。
4. 若迁移失败先保留诊断，切回未改动源库。仅在确认演练目标可丢弃后，将 TD_ROLLBACK 设为该 td_rehearsal_ 库的完整名称，执行 `node backend/standalone/manage.mjs down <演练库名>` 清空 desk schema。随后 `node backend/standalone/manage.mjs reload <演练库名> local.json` 再校验。禁止对源库执行。演练记录 recovered.log、postrestart.log、postcheck.log。
5. 进程离线不消费通知。恢复后按 due 继续。连续失败三次后进入 reconcile，排除故障再由管理员使用 Audit History 中的 Retry delivery。原生外部投递结果不明时不可套用站内重试策略。

---

## R9. 后端恢复与回滚

1. `python backend/pack.py <新文件路径>` 仅打包白名单源码。核验归档内 SHA256SUMS.txt 后解压，保留 backend 与 scripts 相邻。执行 D9 的依赖安装和测试。真实配置、密钥与状态文件不包含在候选包内。
2. 停止入口与轮询。使用同一版本和审核配置，在专用目录恢复获准私有状态。确认无活动进程和写入者后才能处理遗留 .lock。禁止多副本共享此文件。配置指纹改变必须单独复核并迁移，不能以空文件替代旧认领。
3. 先读回 WhoAmI、授权、历史键、申请 ETag 和任务状态。keys 中存在意图而无结果时停止重放，按审计和业务对象人工对账。若提交成功但进程在登记轮询前退出，先由已授权管理员核对历史及旧认领，符合条件时使用 recover。held 由管理员在上游恢复后调用 reconcile。对外结果不确定时禁止补建。
4. 以原审核版本恢复私有配置与客户端引用。保留新历史与授权审计，不倒写已决申请。先检查 health，再进行受限读取。未完成目标环境恢复演练。

---

## R8. 服务恢复断点

先验证目标组织与来源不同。按 D8.3 重建实际服务、授权和连接引用，逐一核对 16 处控件。源环境中的 Office 365 Outlook 引用不可复用为业务服务。若仅有占位配置，记录为未绑定并停止发布。完成只读检查后按 T6 申请合成写入授权。失败时停用新增入口，恢复上次目标配置，保留请求键、版本及审计记录供对账。禁止覆盖源应用。本轮仅保留增量证据，未做目标恢复。

---

## R7. 已结案审批增量恢复

先验证上一 Functional.tdenc，再验证 Pair.tdenc 和内部清单。恢复前关闭临时调度和邮件。两条旧快照的最终状态已变为 Approved v1。核对 pair-proof.json、closed.log、events.log、receipts.log 中的 GUID、主键、决策和运行号，不要把两条恢复成 Pending 后重跑。证据查询为核对材料，不是可直接导入的完整新数据包。恢复外键时先映射获准目标身份，不能沿用合成占位 ID。恢复后确认每笔仅一条 Manager 历史和 held 意图。若历史或时间字段不全，停止导入并先做获准的精确数据导出。

pair-readback.zip 仅供归档，禁止重启或复用已消耗的审批授权。当前可用应用基线为 cloud.msapp，候选见 release/candidate.msapp 和 roundtrip.msapp。须先完成 D7.3 的服务绑定和 Studio 复核。旧 bound.msapp 仍隔离。回滚应用版本不能覆盖已发生的真实 QA 审批。独立介质和目标环境恢复未完成。

---

## R6. 12 月 22 日功能增量

先验证原加密链再核对 Functional.tdenc 的外置哈希。原 608 行保持不变。增量包括发布前后应用、独立 1.0.0.2 导出、七条审计的只读核查、已消费授权索引、测试及手册。先保留快照并禁止所有调度。旧 SnapshotOutbox 是限定身份和时间的历史证据，禁止将原包绑定到新邮箱或恢复发送。对照队列键、Claim、Accepted 和受保护的邮件指纹拒绝重放。恢复时只迁移获准的合成记录，禁止拷贝私人邮件、连接 ID 或密钥到目标。

恢复应用优先选 live.msapp，核实业务环境、连接、员工映射和六个在用数据表。若需撤回本次引用清理，选择 Apps → Integrated QA → Versions → 上一已核对版本 → Restore，重新检查后按授权发布。不得将旧 bound.msapp 作为可直接安装的包。部署宿主、注册委托 OAuth、校验服务端授权后再在 Studio 重建受限页，下载并重跑控件差异检查。没有新环境恢复或异地保管证明。

## R1. 目标与权限预检

将原环境视为只读保全源。管理中心显示 Suspended，不以可读数据推断允许迁移。需要一个明确获准使用 Dataverse、Canvas、所需连接器、工作流和插件的隔离目标。检查目标账号的实际 Power Apps 权益、每个独立用户的应用访问和邮箱资格。个人 Microsoft 注册、连接器显示 Connected、曾经的开发者计划均不能证明这些权益。不得通过扩大机构权限补足许可证。

用 pac org who 核对目标 URL、资源租户、组织和操作员。目标必须区别于来源。备份目标当前状态，先禁用自动化和所有发件渠道。解封时将密钥与数据分开保管。使用前核对 SHA256SUMS、密文摘要和解密后摘要。既有保护包、邮件增量、Technical 增量和本轮 Delivery 增量按依赖顺序读取。校验失败停止并保留原件。

## R2. 选择且只选择一条架构路径

|顺序|历史恢复路径|干净候选路径|继续条件|
|---|---|---|---|
|1|从 coverage.json 和源 Solution.xml 建依赖图|仅导入 TravelDeskScopedQA，先查询七个逻辑名均不存在|发行者、目标、版本和 SHA-256 匹配|
|2|安装原基础架构，再按依赖安装必要修复包，不重复覆盖新修订|确认 5 张 UserOwned、2 张 OrgOwned，检查四个未分配角色|任何已有同名表或权限漂移都中止|
|3|按已批准清单恢复应用和所需流程，默认关闭|先注册签名插件、部署受限服务和授权连接，再导入独立画布副本|平台检查无错误，所有触发器仍关闭|
|4|从实际配置重建引用|通过目标提供方创建新引用，不复用原连接 ID|分别验证委托调用者和服务账号、DLP、权限和邮箱|

在 Connections → New connection 逐个登录。核对实际租户后在 Solution → Connection references 指定新连接。使用目标变量覆盖站点、提醒小时、审批阈值和发件配置。未通过角色复核、连接或 OAuth 失效时不要启用工作流。确切参数和命令见本手册末尾 Scoped technical recovery overlay。

## R3. 数据、关系与凭证

先在独立库上传获准的合成凭证。通过字节摘要匹配后读取目标 item ID 和唯一权限，生成 receiptItemIds。数据按真实 Lookup 依赖拓扑排序。保留业务 GUID，用户与团队重新映射，不复制机构目录身份。对无目标的经理、财务、所有者或币种停止，不以管理员代填。各行条件创建后回读，比较金额、日期、父项、ownerid 和外部文件编号。恢复范围为部门 3、员工 4、政策 2、申请 24、费用 509、审批 11、审计 55，合计 608。原始 XML 转义审计文本按真实修复规则还原，不重写历史内容。

## R4. 中断与回滚

同一载荷、操作员、目标和 journal 才可使用 --resume。begin 未对应 verified 时，先按 GUID 查目标行。内容匹配则核验后继续；内容冲突停止；只有再次独立确认不存在才填写 confirmedAbsent。Flow 外部副作用不能随数据回滚。先停调度器和触发器，记录不确定邮件和审批，恢复授权目标快照或切回旧应用版本。删除环境、批量删除行或替换原应用不属于自动回滚。

## R5. 验收报告与分批启用

逐项签核 steps.json、journal、.report.json、目标表数量、孤儿键、所有权、角色有效权限、凭证哈希、页面版本和连接身份。先只验证读取与费用，再验证新合成草稿、服务端提交、指定的单次原生审批。最后仅在有独立发信授权后开放测试发送。每一阶段保留回退位置、操作者、运行及证据时间。审批任务或邮件归属不确定则回到 HOLD。记录源包校验通过、608 离线载荷通过、云恢复未验证三个独立结果。

## Historical engineering record · earlier revisions

Read the dated sections below as checkpoints. The numbered walkthrough above and the two current matrices take precedence for deployment status.

## Final mail evidence overlay

The last encrypted delta supersedes the earlier queued ledger for the same intent. Restore its SQLite file to a separate protected staging folder. Verify integrity_check and the queued → attempted → received sequence against the private receipt digest and request key. Treat received as terminal. Do not replay the older queued snapshot or the stale unsent draft. Retain the raw source only with the authorized private evidence. The public-safe guide contains cropped extracts only. Independent offsite custody remains deferred.

## Latest identity and notification delta

Apply the updated code after the previous follow-up. Reconcile the single changed employee field separately in each approved target. The latest source identity is tenant-bound. Resolve it against the destination systemuser, confirm the operator is enabled and check uniqueness. Never bulk import a source directory ID into a new tenant. Keep manager and finance unbound until independently verified. The earlier 608-row snapshot remains immutable.

Preserve the private mail ledger and attempt evidence as history. Run SQLite integrity_check on the recovered copy. Never start a send just because a restored queue entry exists. Reconcile any attempted or held entry before taking action. Authorized consent does not transfer with the archive. Keep access tokens and keys outside logs. Independent storage remains pending.

## Zero-cost follow-up · 22 December 2026

Keep the encrypted base, first delta and follow-up delta together with the SHA-256 inventory and offline tools. The local DPAPI-protected keys are in a separate restricted directory outside the project and its evidence logs. Keep the Windows profile recoverable. Local separation does not establish offsite custody. No upload is approved. When authorized independent storage becomes available, use the portable key procedure below separately for every archive. Do not include keys in a data archive, transcript or repository.

Restore in chronological order to separate private working directories. Check the ciphertext digest, authenticate and decrypt, compare the plaintext digest and verify each inner file manifest. Keep the original base unchanged. Use the latest reviewed scripts for materialization. The migration export left an extra quote-escape layer on 15 structured audit new-value strings. All 15 decoded values matched a scoped live read exactly. One source value is malformed JSON and must remain intact as evidence. Compare any new export to its own live source before relying on the same normalization. Never apply a global HTML decoder to free text.

Additional eligibility checks found no qualifying four-identity destination. [Dynamics 365 Sales](https://learn.microsoft.com/en-us/dynamics365/sales/sales-trial-faq) can provision a limited trial using personal email, but [consumer-account trials](https://learn.microsoft.com/en-us/power-platform/admin/trial-environments) cannot administer tenant users or environment users. The personal Sales trial expires after 30 days. [Power Pages](https://learn.microsoft.com/en-us/power-pages/getting-started/trial-faq) requires an organizational account connected to Microsoft 365. [Dataverse for Teams](https://learn.microsoft.com/en-us/power-platform/admin/about-teams-environment) no longer supports creating new Teams environments from 15 November 2026. No trial, charge or renewal was started.

## Independent route decision · 22 December 2026 Pacific

No IT contact, tenant policy change, new paid subscription or trial activation. The current scope supersedes earlier escalation recommendations. The existing institutional developer environment remains at risk. [Personal program dashboard result](sandbox-result-redacted.png) after registration showed no qualifying sandbox. There is no independently verified destination, administrator, group of four licensed users or Exchange Online mailbox.

| Option | Tenant, administrator, four users and mail | Dataverse and managed access | Duration, payment and decision |
|---|---|---|---|
| [Microsoft 365 Developer Program](https://learn.microsoft.com/en-us/office/developer-program/microsoft-365-developer-program-faq) | Personal Microsoft account registration succeeded. Only an eligible sandbox gives a tenant with an administrator, 24 test identities, SharePoint and Outlook mail. No tenant offered to this account. | E5 alone cannot establish full Dataverse Premium rights for this app. Verify separate entitlements before any restore. | [Setup terms](https://learn.microsoft.com/en-us/office/developer-program/microsoft-365-developer-program-get-started) describe up to 90 days and conditional renewal. Free sandbox, possible billing verification. No payment instrument requested during this registration. Provisioning was unavailable. |
| [Power Apps trial](https://learn.microsoft.com/en-us/power-apps/maker/signup-for-powerapps) | Requires an Entra work or school identity. Personal Outlook alone cannot enroll. No new tenant administrator, four identities or Exchange mailboxes included. | Dataverse trial capabilities. Check each user's license and environment creation policy separately. | 30 days. Trial rights lapse. No eligible independent organizational account reached the billing screen. No payment method supplied. |
| [Developer Plan](https://learn.microsoft.com/en-us/power-platform/developer/plan) | Work or school account required. No new identity tenant or Exchange. | Development with Dataverse. Since 15 November 2026 signup no longer provisions an unmanaged environment. At most one managed developer environment per user, subject to policy. | Free plan subject to eligibility and inactivity rules. No guaranteed permanent shared environment. No billing enrollment attempted. |
| [Business Standard trial](https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-business-standard-one-month-trial) | New business setup can provision an organization, admin and up to 25 users with Exchange. | Separate premium rights required for this workload. | One month, credit card required, automatic paid conversion. Excluded. |
| [New workforce tenant](https://learn.microsoft.com/en-us/entra/fundamentals/create-new-tenant) and [Azure free](https://azure.microsoft.com/en-us/pricing/offers/ms-azr-0044p/) | Additional workforce tenants in Entra admin center restricted to paid customers. An initial Azure directory may offer user administration, without Exchange. | Directory users alone lack Dataverse and managed app licensing. | Azure free requires a card and can place a verification hold. Credit ends after 30 days or exhaustion. Continued service requires upgrade. Excluded. |
| [Azure for Students](https://azure.microsoft.com/en-us/pricing/offers/ms-azr-0170p/) | Requires verified eligible full-time enrollment. Does not supply an independent four-mailbox Microsoft 365 tenant. | No automatic Power Apps licensing or Dataverse entitlement. | No card, 12 months of credit, academic eligibility required to renew. Eligibility unverified. No academic identity submitted. |

[Managed Environment licensing](https://learn.microsoft.com/en-us/power-platform/admin/managed-environment-licensing) applies per active user or qualifying capacity. Trial rights can apply while valid. Check Power Apps rights for this premium application separately from Flow rights. Do not use the original organization's identity as a substitute for a separate tenant.

### Protected offline transfer

The existing archive was encrypted from its previously verified ZIP without re-exporting it. The updated code and proof form a separate delta. Keep both ciphertexts and their independent checksums. The original private ZIP remains sensitive. The local DPAPI keys depend on this Windows user. The temporary fixture proves a same-machine key round trip only. No independent storage location was supplied. No private archive may be uploaded to a personal account.

1. Use reviewed scripts from the current checkout, Node 20+, Windows PowerShell 5.1 and an access-controlled local evidence directory on each computer. Use absolute paths. Compare the trusted plaintext SHA-256 with the prior signed-off record. Verify both encrypted files before moving them.
2. After custody approval only, use a separate approved encrypted key medium. Set $localKey to the corresponding local DPAPI file, $wrapped to a new absolute file on the key medium, and $cipher to the existing encrypted backup. Use a unique high-entropy passphrase stored offline away from both media. Repeat separately for each archive. Never paste a secret into a command or transcript.

~~~powershell
./scripts/Protect-TravelDesk.ps1 verify $cipher $localKey $plainHash
./scripts/Transfer-TravelDeskKey.ps1 export $localKey $wrapped
Get-FileHash -Algorithm SHA256 -LiteralPath $cipher
Copy-Item -LiteralPath $cipher -Destination $newApprovedDataFile -ErrorAction Stop
Get-FileHash -Algorithm SHA256 -LiteralPath $newApprovedDataFile
~~~

Use an empty destination and confirm matching hashes on independent physical storage. The key wrapper uses scrypt and authenticated encryption. The PowerShell wrapper passes secrets through local process pipes. Never invoke the key helper directly. On the approved destination copy the ciphertext to a protected local folder and import the key to a new file.

~~~powershell
./scripts/Transfer-TravelDeskKey.ps1 import $newLocalKey $wrapped
./scripts/Protect-TravelDesk.ps1 verify $localCipher $newLocalKey $plainHash
./scripts/Protect-TravelDesk.ps1 restore $localCipher $newLocalKey $plainHash $newPrivateZip
~~~

Verify the base manifest and the delta manifest separately. Keep the sealed base immutable. Overlay reviewed project files in a separate working copy only. Keep raw evidence and candidate apps private. Preserve the source if any key, path, checksum, backup, authorization or target dependency fails.

### Restore dependency gate

The source check matched all 66 selected field names to exported XML. Before importing rows verify schema types and limits, optimistic concurrency, base currency, table ownership and pilot role differences on the new target. Compare directory object IDs, never just addresses. Create and test connections individually with all flows held. Rebuild Dataverse invoker bindings before app binding. Confirm library and item grants before receipt lookup. Confirm assigned users and disable reassignment before Approvals. Prove Exchange REST and personal account sender separately before enabling any notification. Require both approval and policy endpoint readback before a new synthetic request. Never enable the historical exact-ID trigger as a general router. Offline plan verified previously. Cloud restore unverified.

## Earlier preservation assessment

## Decision and deadline

Export while accessible. Microsoft describes suspension from 15 December as a warning. [Deletion starts 15 January 2027 regardless of activity](https://learn.microsoft.com/en-us/power-platform/admin/automatic-environment-cleanup). No individual deletion time was supplied. No entitlement to an extension was demonstrated. The [delivery decision](DELIVERY_REVIEW.md) keeps the earlier draft private and unsent. Preserve the source unchanged until the owner accepts a restored target. A second environment was visible, with no evidence that it was an authorized project sandbox.

| Path | Operator and checks | Cost and current decision |
|---|---|---|
| Keep the environment | Power Platform administrator opens [Manage → Environments](https://admin.powerplatform.microsoft.com/environments), selects the suspended developer environment, checks eligibility for [Enable Managed Environments](https://learn.microsoft.com/en-us/power-platform/admin/managed-environment-enable) and asks Microsoft support to confirm retention in writing after the warning. | The [recommended conversion window](https://learn.microsoft.com/en-us/power-platform/important-changes-coming) has passed. Conversion availability and protection remain unconfirmed. Check [qualifying rights for each active user](https://learn.microsoft.com/en-us/power-platform/admin/managed-environment-licensing). Managed solution packaging alone has no effect on environment status. |
| Institutional isolated target, preferred | Admin checks database capacity, region, DLP and security group. [Provision a Sandbox](https://learn.microsoft.com/en-us/power-platform/admin/create-environment) with Dataverse and USD base currency, or authorize an empty existing target. Reserve a managed developer environment for eligible development. | Potentially zero incremental cost with sufficient capacity and existing entitlements. Capacity and four user licenses remain unverified. |
| Separate authorized tenant | Obtain written data transfer approval, including documentation and captures. Target admin provisions isolated identities, Dataverse, SharePoint, mail and connector policy. Rebuild source-bound components in the target and move only approved sanitized content. | Separate tenant services and storage may cost extra. [Microsoft 365 developer sandbox eligibility](https://learn.microsoft.com/en-us/office/developer-program/microsoft-365-developer-program-faq) alone does not establish Power Apps Premium rights. |
| Existing rights | Licensing admin checks [Power Apps inventory](https://admin.powerplatform.microsoft.com/billing/licenses/powerApps/overview) and each user assignment, Dataverse premium rights, standalone Flow use, SharePoint and mailbox access. | Current operator cannot confirm assignments. Obtain written confirmation before assigning. [US annual-billing list prices](https://www.microsoft.com/en-us/licensing/news/power-apps-premium-price-update) illustrate USD 20 per user/month, rising to 22 for applicable terms from 1 January 2027. Four seats would be 80 or 88 per month before other services. Contract pricing may differ. |
| Free or trial | An eligible work or school account checks [Developer Plan](https://learn.microsoft.com/en-us/power-apps/maker/developer-plan) for individual development or [Power Apps trial](https://learn.microsoft.com/en-us/powerapps/signup-for-powerapps) for an approved temporary test. Confirm duration, allowed sharing and export date before use. | No paid upgrade authorized. A 30-day trial cannot provide durable retention. Personal mailboxes alone establish neither organizational enrollment nor four licensed users. |

## What the protected copy contains

Eleven unmanaged solutions were re-exported and unpacked. Their shared workflow IDs and canonical JSON hashes resolve to six definitions. The core has seven organization-owned tables, 34 relationships and four roles. The security pilot has seven additional tables, 49 relationships and four roles, with zero rows at capture. Relationship counts include platform references. Six standalone app downloads and YAML trees include Integrated QA separately. For the original, name selection was ambiguous despite CLI success. Resolve the unique logical name, download by ID and check Properties.json. Keep the actual msapp as well as generated source.

The archive contains index/coverage.json, references.json, variables.json, schema.json, lookups.json and receipt.json. Eleven settings templates cover nine connection reference names and four variable definitions. No connector session, password or usable authentication is required for offline validation. Treat every file as private. Archived definitions may contain institution identifiers or signed data. Keep a separately approved encrypted copy and trusted checksum outside this machine. No off-device retention was verified.

## Capture and offline rehearsal

Use Windows PowerShell, Power Platform CLI, Python 3.12 and a fresh protected directory outside Git. Verify the PAC identity, selected org, permission and synthetic scope first. Pause competing edits by agreement. Creator equality alone cannot establish business authorization. Stop for new data, new components, changed schemas or live pilot rows. Capture is an application snapshot across operations, with no transactional environment snapshot guarantee.

~~~powershell
Get-FileHash $zip -Algorithm SHA256
Expand-Archive -LiteralPath $zip -DestinationPath $archive
py -3.12 -B scripts/travel_recovery.py verify $archive
./scripts/Restore-TravelDesk.ps1 -Archive $archive
./scripts/Backup-TravelDesk.ps1 -Baseline $archive -Destination $fresh -SourceUrl $approvedSource
~~~

Compare the first hash to the independently retained digest before extraction into an empty short private path. Run trusted scripts from the reviewed checkout. The final command is for a later approved recapture only. It checks PAC scope, exports named components and data, and creates settings. Add the approved receipt original and preview, updated target template, model, evidence, code and guides separately. Review the changes against the old inventory before sealing.

~~~powershell
py -3.12 -B scripts/travel_recovery.py index $fresh
py -3.12 -B scripts/travel_recovery.py seal $fresh
py -3.12 -B scripts/travel_recovery.py verify $fresh
~~~

## Target restore under change control

1. Record target tenant, org, operator, environment type and isolation approval independently. Use a new USD database. Restrict access to migration operators. Disable outbound actions, triggers and scheduled jobs. Keep a clean target checkpoint and separate the analyst role from the importer. Never apply to the source.
2. In Maker → Solutions → Import, inspect dependencies for TravelDeskPowerPlatform first. Prepare a reviewed schema-only package if source actions cannot be kept dormant. The core contains two original flows. Keep activation off and verify the actual Flow list before any data write. Do not import all eleven in sequence. For the shared validation and approval definitions select one reviewed version per workflow after comparing index/coverage.json. Hold security pilot assignments and all mail connections. Keep the six app copies separate until an owner chooses the release app.
3. Recreate connections in the destination under approved identities. Populate copies of settings files with destination connection IDs. Verify Dataverse caller identity, Approvals recipient, SharePoint library, Office 365 mailbox REST capability and personal Outlook.com sender separately. Set td_ApprovalReminderHours and td_SingleApprovalThreshold to approved numeric values. Set td_SharePointSiteUrl to the new isolated site. Hold td_OutlookSenderMailbox until verified. Inspect each definition for embedded source URLs, actor GUIDs, callback URLs, exact queue filters, run-only mappings and trigger scopes. Rebuild them instead of copying tokens.
4. Recreate the private synthetic document library, review access and upload the 177-byte original once. The cloud preview matched after newline normalization only. Verify a new download against receipt.json, record the target item ID and map old item 1. Reconcile the expense and parent request IDs, display label and link before enabling navigation. Original permissions, versions, recycle bin and cloud file bytes were not independently exported.
5. Copy index/target.example.json outside the archive. Complete every identityMap entry with a valid approved target identity or synthetic placeholder for inert historical actors. Never translate a display name into authorization. Map receiptItemIds to integers. Populate url, tenant, organization and operator using the actual target URL, directory ID, organization ID and Dataverse system user ID. Set approval flags only after documented checks. For a different tenant, inspect free text, historical snapshots, audit values and run IDs for source references. Require a separate sanitized dataset if transfer is restricted.
6. With approval, install requests and azure-identity into the reviewed Python 3.12 environment and authenticate Azure CLI to the target tenant. Run the following only after reviewing the offline plan. Live apply is untested.

~~~powershell
./scripts/Restore-TravelDesk.ps1 -Archive $archive -TargetConfig $privateConfig -Journal $newPrivateJournal -ApplyData
~~~

The data script checks WhoAmI, enabled project workflows, empty tables and navigation metadata. It orders rows by dependencies, creates by GUID with If-None-Match star, and verifies returned values. Twelve audit names repeat. Import by name risks losing history. Compare all 608 records and 609 populated lookups against the protected index, allowing only approved mappings. Reconcile dates, monetary precision, USD, versions, evidence links and the 501-row case. Historical run IDs are inert references. Never replay pending approvals or accepted notifications. On timeout or mismatch, stop, compare the journal to target IDs and investigate. Revert only an authorized isolated target to its clean checkpoint or provision a new one. The tool refuses populated tables. No automated cleanup or blind retry.

7. Import or open each selected app as a new QA copy in Studio. Rebind tables and flows, refresh data sources, run App Checker, save and publish to the isolated group. Verify all eight pages with four independent identities, desktop, 390 px, keyboard, error paths, denied deep links and record access. Confirm disabled workers before restoring any trigger. Test only newly authorized synthetic items. Preserve new run IDs and rejection evidence.
8. Open the tested Power BI project copy, retarget the parameter or regenerate with node scripts/prepare-powerbi.mjs from the portable source, inspect five CSV sources and four active relationships, refresh in Desktop and compare totals to protected result CSVs. Check report filters and visuals. Service credentials, workspaces and refresh schedules require separate configuration.
9. Sign off counts, effective permissions, retries, delivery, audit and rollback before cutover. App sharing, user/team membership, connection grants, native Approvals tasks, Flow run history, platform audit history, tenant policy, licenses, mailbox contents and all system timestamps are outside solution restore. Selected proof files are evidence only. Retain the earlier 77 inaccessible backup entries as exceptions.

## Scoped technical recovery overlay

The new package follows the mail overlay. Store its ciphertext and checksum list in private custody. Keep the DPAPI envelope and assembly signing material separate. No offsite copy has been made. The original manifest has 736 file entries plus the manifest itself. The offline drill reconstructed 608 payloads. No tenant was restored.

1. Verify the archive SHA-256, decrypt into a separate approved location and verify the per-file manifest. Use the reviewed destination URL, tenant, organization and operator GUID. Source URL and organization are rejected. Leave all flows, schedules and delivery disabled. Require a target snapshot and reviewed rollback ownership before import.
2. Choose the historical application schema **or** a clean isolated security schema. Never combine the two in place. For the latter specify order containing only TravelDeskScopedQA, rolePackage, approvedHashes, versions, dependencies and cleanSchemaReviewed. The script checks that all seven table names are absent. The new roles are imported unassigned. Check exported role diffs, global SharePoint privileges, owner teams and inherited rights before access.
3. For historical packages use approved solution names from index/coverage.json, with explicit dependency lists. Place the base before its dependants. Prepare fresh target connectors in Power Apps → Connections. Review the signed-in owner and run-only configuration. In cfg.connections map each logical reference to connector, target id and verified. In cfg.variables supply every td_ target value. Review threshold, reminder hours, sender and site specifically. Do not copy source connection identifiers into the new settings. Validate PAC active identity separately. Use freshTargetReviewed and pacIdentityReviewed only after review.
4. Run the offline command first. The following commands show separate future stages. All apply modes require an approved target configuration. Use Azure CLI delegated credentials for the configured tenant. Use separate private paths for the provisioning directory and data journal.

```powershell
py -3.12 -B scripts/restore_travel.py $archive
py -3.12 -B scripts/restore_travel.py $archive --apply $config --journal $newSetup --provision
py -3.12 -B scripts/restore_travel.py $archive --apply $config --journal $newJournal
py -3.12 -B scripts/restore_travel.py $archive --apply $config --journal $sameJournal --resume
```

5. Provision uses explicit PAC import without forced overwrite or activation, then checks version and active TD workflows. Stop on a mismatch. For receipt-only continuation use an empty order and a fresh setup directory. Configure sourceSite, site, library, restoreReceipt, uniqueAclReviewed and newSiteApproved. Require an empty dedicated library and compare the synthetic file hash. If the upload exists, review unique item permissions, then set resumeReceipt. The tool reads back the same file without overwriting it. Transfer receiptItemIds.json into the reviewed data configuration.
6. Preserve primary GUIDs and resolve lookup navigation names from target metadata. Supply identityMap and an owners map indexed by table and GUID with approved, type (systemusers or teams) and target id for each user-owned row. Resolve these independently. Missing references and cycles halt execution. No default account substitution. This revision does not automatically reassign the prior tenant’s users.
7. Begin and verified markers are flushed before and after each conditional creation. The journal binds target, operator and ordered payloads. On interruption use the same plan. Recheck every completed row and compare the pending row if present. Require an independent absence check and exact confirmedAbsent path for a missing uncertain create. A new plan needs a fresh target review.
8. Read steps.json, the data journal and its .report.json together. Compare table inventory, money fields, parent links, owners, role definitions, receipt permissions and disabled flows before Player checks. On failure stop workers, preserve the failed position and inspect any partial import. The reverse list is for review. Recover the authorized pre-import snapshot or discard an expressly authorized disposable destination. The tools never delete tenant rows or roll back a shared environment automatically. Real rollback and cloud restore remain unverified.
