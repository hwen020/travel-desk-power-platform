# Manual chapter coverage

## 双架构增量

D10 运行和验证、M10 关系与授权、T8 双矩阵、I10 双语技术问答、R10 备份与回滚。S125–141 为独立版实拍。微软原版保持 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。独立版完成 15 项业务对应能力和 3 项补充对应能力的本机验证。两套验收互不替代。

---

## HTTP 专项覆盖

D9 运行及绑定、M9 持久状态、T7 验证、I9 双语技术问答、R9 恢复。S123–124 为本地报告实拍。2026-12-23 · 本地 HTTP 后端专项完成。原始 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。未运行云端审批、邮件或四角色 Player。以下旧章节按历史记录保留。

---

## 本轮章节覆盖

原始 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。第 17 项仍缺服务绑定后的四页真实验收。本轮仅做只读检查和本地核对。

|章节|核查内容|证据范围|
|---|---|---|
|D8|调用清单和 OAuth|两包核对、目标未绑定|
|M8|角色与委托|源环境只读|
|T6|四屏操作|条件未满足|
|I8|双语授权问答|本地契约|
|R8|恢复断点|无目标恢复|

---

每行对应一节。编号章按复现顺序阅读，历史章节用于追溯旧版本及错误。记录完整不代表目标环境运行通过。图号按截图矩阵查询。

|手册|实际章节|核查内容|证据与限制|
|---|---|---|---|
|[1](DEVELOPMENT_GUIDE.md)|D1. 先选账号、环境和交付路径|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|D2. 先建立数据和最小权限|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|D3. 创建画布与逐页配置|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|D3.1 EmployeeDashboard|逐步配置、控件与操作|S003、S010|
|[1](DEVELOPMENT_GUIDE.md)|D3.2 NewTravelRequest|逐步配置、控件与操作|S007、S011、S034、S058、S059|
|[1](DEVELOPMENT_GUIDE.md)|D3.3 RequestHistory|逐步配置、控件与操作|S009、S025、S032、S055、S057|
|[1](DEVELOPMENT_GUIDE.md)|D3.4 ExpenseItems|逐步配置、控件与操作|S004、S026、S033|
|[1](DEVELOPMENT_GUIDE.md)|D3.5 ManagerApproval|逐步配置、控件与操作|S086|
|[1](DEVELOPMENT_GUIDE.md)|D3.6 FinanceApproval|逐步配置、控件与操作|S087|
|[1](DEVELOPMENT_GUIDE.md)|D3.7 PolicyAdministration|逐步配置、控件与操作|S088|
|[1](DEVELOPMENT_GUIDE.md)|D3.8 AuditHistory|逐步配置、控件与操作|S089|
|[1](DEVELOPMENT_GUIDE.md)|D4. 创建流程，按依赖配置触发器和动作|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|TD-ApprovalReminder|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|TD-TravelRequestApproval|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|D5. 业务集成、失败回退与部署|逐步配置、控件与操作|源码与历史运行分开|
|[1](DEVELOPMENT_GUIDE.md)|D5.1 命令行与版本管理|逐步配置、控件与操作|S006、S020、S038、S096、S097|
|[1](DEVELOPMENT_GUIDE.md)|D5.2 从第一个失败动作定位根因|逐步配置、控件与操作|S016、S028、S041、S056、S069、S074、S075、S099|
|[1](DEVELOPMENT_GUIDE.md)|Historical engineering record · earlier revisions|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Completed operator-assisted delivery|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Updating one QA employee without granting a role|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Submission and write confirmation update|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Independent QA implementation · local only|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Current implementation boundary|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Build from a clean checkout|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Build and deployment recovery|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Contents|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Actual development chronology|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Current source increment|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Recovery and rollout|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Eight-page source inventory|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Evidence awaiting publication|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|December 21 published expense total checkpoint|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Flow activation nesting failure|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Reproducing the December 21 binding repair|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Building the eight-page candidate|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Successful repair after activation|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Expense aggregation beyond the client limit|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Desktop report repair|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Reproducing the submission guard and recovery tests|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Scope and deployment|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Dataverse recovery web resource|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Eight-screen Studio workflow|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|CI and rollback|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|December 22 • Live QA runbook|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Restore the tested layout|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Read-only expense service|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Automatic recovery|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Solution handover|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Compact revision and readback check|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|How to handle a blocked tenant|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|December 22 follow-up / Integrated QA|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Employee submission|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Policy and notification deployment gates|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|New-draft service 1.0.0.19|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Isolated policy editor and recovery|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|Scoped technical revision · frozen local candidate|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|M1. 从导出文件核对模型|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|M2. 字段字典与默认值|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_approvalrecord · Approval Record|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_auditlog · Audit Log|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_department · Department|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_employee · Employee|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_expenseitem · Expense Item|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_travelpolicy · Travel Policy|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|td_travelrequest · Travel Request|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|M3. 行版本、业务唯一性和安全边界|历史导出与候选字段比对|M2 定义和导出范围|
|[2](DATA_MODEL_GUIDE.md)|Historical engineering record · earlier revisions|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Final notification reconciliation|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Mapping delta and mail custody|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Live mapping diagnostics|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Independent target and operation contract|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_approvalrecord|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_auditlog|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_department|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_employee|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_expenseitem|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_travelpolicy|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|td_travelrequest|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Ownership and access|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Durable QA operation records (source candidate)|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Expense read contract and currency|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Verified outcomes|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|QA aggregate in 1.0.0.11|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Identity boundary|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Persisted keys and independent recovery records|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Isolated ownership pilot|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Security acceptance gate|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Durable queue and evidence|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Access contract for implementation review|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|December 22 follow-up / Identity and delivery boundaries|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Runtime schema distinction|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Recovery inventory and relationships|历史章节保留|按原日期与版本使用|
|[2](DATA_MODEL_GUIDE.md)|Clean target projection and technical revision|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|T1. 测试准备与证据边界|实际与预期分列|T2、T3 按编号复核|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|T2. 原始业务验收 1–15|实际与预期分列|T2、T3 按编号复核|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|T3. 补充项目 16–18|实际与预期分列|T2、T3 按编号复核|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|T4. 分离执行结果|实际与预期分列|T2、T3 按编号复核|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Historical engineering record · earlier revisions|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Final cross-account check · 22 December 2026 · PASS for web delivery|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Mapping and quota recheck|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Live read and offline replay follow-up|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Independent checkpoint · 22 December 2026|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Earlier test plan and regression coverage|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Local regression evidence|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Independent policy fixture cases|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Recovery steps|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Repeatable checks for the eight pages|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|December 21 result|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Additional live checks|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Formal submission and concurrency|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|December 22 evidence and remaining acceptance|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Employee Player|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Restricted roles and missing operations|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Recovery evidence and mailbox test|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Historical capture review|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Publication and retirement|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|December 22 solution conversion check|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Integrated QA follow-up / December 22|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Environment and entitlement evidence|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Dynamic follow-up|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Preservation and receipt checks|历史章节保留|按原日期与版本使用|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|Technical closeout and reproducible checks|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|I1. 30 秒项目介绍 · 30-second pitch|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I2. 两分钟介绍 · Two-minute walkthrough|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I3. 五分钟技术介绍 · Five-minute technical walkthrough|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4. 技术问题、实际源码与证据 · Questions, code and evidence|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.1 如何划分系统边界？ How are the system boundaries defined?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.2 审批怎样分流？ How do you choose the approval route?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.3 为何不按员工姓名匹配？ Why avoid name-based identity matching?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.4 Power Apps 怎样拒绝未映射角色？ How does the app handle an unmapped user?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.5 如何排查 Power Automate？ How do you diagnose a successful flow with missing data?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.6 Dataverse 并发如何解决？ What prevents lost updates?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.7 SharePoint 如何迁移？ How are receipts migrated?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.8 怎样验证报表模型？ How is the report model verified?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.9 OAuth 与连接所有者有什么区别？ Is the owner the delegated identity?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.10 怎样防重？ How is replay detected?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.11 如何隔离审批人？ How is reviewer access isolated?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.12 超时能自动重试吗？ Can a timeout be retried automatically?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.13 恢复断点如何保护？ How is a checkpoint protected?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.14 DevOps 检查什么？ What does CI validate?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.15 为什么限制查询大小？ Why bound the query?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|I4.16 如何确认发布限制？ What prevents premature deployment?|双语表述与证据|I4 映射到相应试验|
|[4](INTERVIEW_GUIDE.md)|Historical engineering record · earlier revisions|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How did you verify a single delivery? 如何核实只发送了一次？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Does mapping a maker prove record isolation? 映射现有操作员能证明记录隔离吗？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What did the restore drill uncover? 恢复演练发现了什么？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Independent acceptance questions|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How does the system route approvals? / 如何分流审批？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How do you handle returns and stale runs? / 如何处理退回和旧运行？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How do you store receipts? / 如何保存凭证？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What would you improve for production? / 生产化需要什么？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How do you recover an interrupted notification? / 通知中断如何恢复？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How could a successful flow return no total? / 流程成功为什么没有金额？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What does the eight-page build prove? / 八页打包能证明什么？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What finally resolved the 401? / 最终怎样修复 401？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How did you rule out a truncated client total?|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Why check each month in Desktop?|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What did the simultaneous test prove? / 双会话实测证明了什么？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Is the budget safe under concurrency? / 预算并发是否完全解决？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How do you avoid duplicate delivery? / 如何避免重复发送？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Why did a successful import fail acceptance? / 为什么导入成功仍不能通过验收？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What did export reveal about security? / 为什么导出后还要复核权限？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How did you prove recovery was automatic? / 如何证明恢复是自动执行的？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Why did you leave the security gate closed? / 为何没有开放四身份验收？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|How did you validate the mobile view? / 移动端如何验收？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|What does a green pipeline mean? / CI 通过能证明什么？|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Integrated QA interview follow-up|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Recovery and mail evidence|历史章节保留|按原日期与版本使用|
|[4](INTERVIEW_GUIDE.md)|Scoped technical follow-up · 本地技术专项|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|R1. 目标与权限预检|恢复流程与护栏|真实恢复未验证|
|[5](TRAVEL_DESK_RECOVERY.md)|R2. 选择且只选择一条架构路径|恢复流程与护栏|真实恢复未验证|
|[5](TRAVEL_DESK_RECOVERY.md)|R3. 数据、关系与凭证|恢复流程与护栏|真实恢复未验证|
|[5](TRAVEL_DESK_RECOVERY.md)|R4. 中断与回滚|恢复流程与护栏|真实恢复未验证|
|[5](TRAVEL_DESK_RECOVERY.md)|R5. 验收报告与分批启用|恢复流程与护栏|真实恢复未验证|
|[5](TRAVEL_DESK_RECOVERY.md)|Historical engineering record · earlier revisions|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Final mail evidence overlay|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Latest identity and notification delta|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Zero-cost follow-up · 22 December 2026|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Independent route decision · 22 December 2026 Pacific|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Protected offline transfer|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Restore dependency gate|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Earlier preservation assessment|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Decision and deadline|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|What the protected copy contains|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Capture and offline rehearsal|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Target restore under change control|历史章节保留|按原日期与版本使用|
|[5](TRAVEL_DESK_RECOVERY.md)|Scoped technical recovery overlay|历史章节保留|按原日期与版本使用|
|[1](DEVELOPMENT_GUIDE.md)|D6. 用一次合成事件核验自动投递及修复应用警告|功能专项增量|S111、S112、S118–120 及受保护运行索引|
|[2](DATA_MODEL_GUIDE.md)|M6. 属性差集与实测队列|功能专项增量|S111、S112、S118–120 及受保护运行索引|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|T4. 已授权的连接器实测与重放边界|功能专项增量|S111、S112、S118–120 及受保护运行索引|
|[4](INTERVIEW_GUIDE.md)|I6. How did you prevent an accidental resend? 如何避免误重发？|功能专项增量|S111、S112、S118–120 及受保护运行索引|
|[5](TRAVEL_DESK_RECOVERY.md)|R6. 12 月 22 日功能增量|功能专项增量|S111、S112、S118–120 及受保护运行索引|
|[1](DEVELOPMENT_GUIDE.md)|D7. 两笔真实审批与五屏重建|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[1](DEVELOPMENT_GUIDE.md)|D7.1 从历史决策定位实际路由|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[1](DEVELOPMENT_GUIDE.md)|D7.2 恢复仅限已核准的一次操作|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[1](DEVELOPMENT_GUIDE.md)|D7.3 修复 PAC 读回只验证一份源码的问题|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[2](DATA_MODEL_GUIDE.md)|M7. 合成角色与真实响应人|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[3](TESTING_ACCEPTANCE_GUIDE.md)|T5. 两笔恢复的验收证据|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[4](INTERVIEW_GUIDE.md)|I7. Why did approval work without a manager lookup? 没有经理映射为何可以审批？|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
|[5](TRAVEL_DESK_RECOVERY.md)|R7. 已结案审批增量恢复|原生审批、重建与部署边界|S121、S122 及受保护差异报告|
