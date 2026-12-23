# Travel Desk · 两套验收矩阵

**Microsoft QA · 16/18 verified** (14/15 business, 2/3 supplemental). **Independent local QA · 18/18 equivalent scenarios passed** (15/15 business, 3/3 supplemental). The two totals use separate evidence.

[Local launch and release scope](LOCAL_LAUNCH.md) · [Evidence gallery](EVIDENCE_GALLERY.md)

## T8. 两套验收分开计数

微软原版保持 14 PASS、1 BLOCKED，补充 2 PASS、1 PARTIAL。独立版完成 15 项业务对应能力和 3 项补充对应能力的本机验证。两套验收互不替代。

### 微软 Power Platform

|编号|范围|状态|依据|
|---|---|---|---|
|1–4|申请、费用、输入、政策与预算|4 PASS|原有真实 Player、Flow、Dataverse 证据|
|5–11|低额、多级、经理、财务、拒绝、退回、重新提交|7 PASS|原有原生审批及历史|
|12|未授权操作|BLOCKED|原租户四独立身份仍缺|
|13–15|防重、审计、恢复和通知|3 PASS|原云端证据，企业邮箱限制单列|
|16|Power BI Desktop|PASS|先前实际刷新|
|17|八屏及移动端|PARTIAL|原版受限页面真实操作未齐|
|18|Solution|PASS|原版导出及解包回读|

### 独立运行模式

下列 PASS 仅限本地替代标准。UI 表示 Edge 独立会话，API 表示回环 HTTP 加 PostgreSQL，恢复使用独立目标数据库。明细日志分别为 ui.log、fresh.log、recovered.log、postrestart.log 和 postcheck.log。

|编号|测试与操作|实际结果|证据与边界|状态|
|---|---|---|---|---|
|1|独立登录后新建、修改、提交|估算由 810 改为 825，v2 结案|UI S125–126、133–136|PASS|
|2|编辑费用、上传下载、跨记录隔离、大量明细|文件字节一致，编辑为 72.50。另一个库通过 501 行共 51.00|UI S127–128 与 API；大批量用 SQL 准备 500 行，非 SharePoint|PASS|
|3|错误费用总额及缺路由提交|拦截且保持草稿|API|PASS|
|4|启停、日期、金额上限、政策并发与预算|同版本一胜一冲突，两次已占用分别为 1900 和 1970 美元，第二笔超预算追加财务|API、UI S137–138|PASS|
|5|等于 500 美元阈值|仅经理，历史一条|API|PASS|
|6|超过阈值|经理后财务，v2 通过|UI S129–134|PASS|
|7|经理处理、查看附件|仅受派经理成功|UI 与 API|PASS|
|8|财务处理|终态与历史可读|UI 与 API|PASS|
|9|分别在两级拒绝|两笔均为 Rejected|API|PASS|
|10|要求调整日期|原申请 Returned|UI|PASS|
|11|改期后再次提交|同一 ID，v2 与旧历史保留|UI S133–134|PASS|
|12|独立登录、跨记录读写、角色撤销和恢复|六会话 API，四会话 UI，员工不能提权，旧会话失效，非指派人不能下载|API 与恢复后管理员操作；本机身份|PASS|
|13|6 个相同键同时提交、并发决策|仅一个任务和一次决策，改载荷冲突|API|PASS|
|14|查看历史和审计|申请、政策、拒绝访问及授权事件可审计|UI S139–140、API|PASS|
|15|站内投递、失败和恢复|员工看到 825 美元 v2 终态。连续 3 次注入失败，人工恢复后两消费者只交付 19 份唯一通知|UI、API；加速测试等待时间，不发外部邮件|PASS|
|16|部门 SQL 与页面核对|6 笔、2580.01 美元估算、51.00 费用、1 超预算、3 待审批、83.33% 预算内|S141，月度趋势与审批耗时，非 PBIX|PASS|
|17|八页两种尺寸、登录、角色导航、交互|16 组合无横向溢出，控件标签初筛通过|S125–140；不等于完整 WCAG 认证或 Player|PASS|
|18|空库安装、打包、恢复和回滚|47 个源文件读回，10 表 775 条记录一致，重启后重新登录|独立源码包和 PostgreSQL 快照，非 Solution|PASS|

实际步骤见 D10.2。计时是浏览器导航加载样本，不是吞吐或生产性能基准。首次其他员工缺经理时服务拒绝，先修复合成初始化顺序。首次数据库恢复因 JavaScript 时间精度降至毫秒导致审计排序差异，改为 PostgreSQL 原生 JSON UTC 微秒输出后重新建库校验。
