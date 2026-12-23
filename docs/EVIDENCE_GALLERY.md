# Evidence gallery

126 annotated, redacted captures. Select an image ID for the full-size file. Historical and source views are labeled in the [coverage register](SCREENSHOT_COVERAGE.md). The register also lists the 15 remaining evidence gaps.

[Portfolio](../README.md) · [Acceptance matrix](INDEPENDENT_ACCEPTANCE.md)

## Independent browser walkthrough

| Screen | Desktop | Mobile |
|---|---|---|
| New Travel Request | [S125 · 1440 px](evidence/independent-125.png) | [S126 · 390 px](evidence/independent-126.png) |
| Expense Items | [S127 · 1440 px](evidence/independent-127.png) | [S128 · 390 px](evidence/independent-128.png) |
| Manager Approval | [S129 · 1440 px](evidence/independent-129.png) | [S130 · 390 px](evidence/independent-130.png) |
| Finance Approval | [S131 · 1440 px](evidence/independent-131.png) | [S132 · 390 px](evidence/independent-132.png) |
| Request History | [S133 · 1440 px](evidence/independent-133.png) | [S134 · 390 px](evidence/independent-134.png) |
| Employee Dashboard | [S135 · 1440 px](evidence/independent-135.png) | [S136 · 390 px](evidence/independent-136.png) |
| Policy Management | [S137 · 1440 px](evidence/independent-137.png) | [S138 · 390 px](evidence/independent-138.png) |
| Audit History | [S139 · 1440 px](evidence/independent-139.png) | [S140 · 390 px](evidence/independent-140.png) |

[S141 · Restored database reporting](evidence/independent-141.png)

## Microsoft QA, engineering and local contract evidence

| ID | Chapter | Recorded view |
|---|---|---|
| [S001](app-total-live-redacted.png) | D5 | 转换后重新读取的汇总金额 |
| [S002](business-total-redacted.png) | D5 | 独立业务应用的桌面汇总值 |
| [S003](compact-employeedashboard-redacted.png) | D3.1 | 紧凑版员工首页和导航 |
| [S004](compact-history-draft-redacted.png) | D3.4 | 选中草稿后查看关联费用的入口 |
| [S005](compact-in-solution-redacted.png) | D1 | 紧凑版应用与 Solution 的组件关联 |
| [S006](compact-live-redacted.png) | D5.1 | 应用版本列表中的已发布标记 |
| [S007](compact-newtravelrequest-redacted.png) | D3.2 | 紧凑版申请输入框及日期 |
| [S008](compact-owner-redacted.png) | D2 | 应用共享面板中的所有者数量 |
| [S009](compact-total-redacted.png) | D3.3 | 紧凑明细页显示的父项总额 |
| [S010](dashboard-wide-redacted.png) | D3.1 | 桌面首页的创建和历史入口 |
| [S011](draft-qa-input-redacted.png) | D3.2 | 合成草稿输入控件组 |
| [S012](dual-accepted-redacted.png) | T2 | 并发请求中的获胜会话 |
| [S013](dual-denied-redacted.png) | T2 | 第二会话收到拒绝，必须刷新 |
| [S014](employee-sent-redacted.png) | T2 | 网页已发送文件夹定位，需结合收件原文 |
| [S015](environment-decommission-redacted.png) | R1 | 历史停用警告和无客户延期选项 |
| [S016](expense-401-redacted.png) | D5.2 | 父项读取返回 Unauthorized |
| [S017](expense-501-redacted.png) | T2 | 501 行计数，金额由另行对账确认 |
| [S018](expense-parent-1-redacted.png) | T2 | 父项一，2 行共 22 美元 |
| [S019](expense-parent-2-redacted.png) | T2 | 父项二，1 行共 5 美元 |
| [S020](final-live-version-redacted.png) | D5.1 | 旧版发布修订的时间与版本 |
| [S021](guest-license-redacted.png) | R1 | 来宾许可检查界面，不能据此推断许可充足 |
| [S022](guest-rule-redacted.png) | D1 | 来宾邀请限制，不改变租户策略 |
| [S023](integrated-checker-redacted.png) | D3 | 已部署旧版的 Studio 检查结果 |
| [S024](integrated-submit-late-redacted.png) | T2 | 390 像素下提交成功反馈 |
| [S025](integrated-zero-redacted.png) | D3.3 | 移动版费用输入与新增按钮 |
| [S026](integrated390-submit-redacted.png) | D3.4 | 草稿费用和提交按钮 |
| [S027](linked-off-redacted.png) | R5 | 关联审批 Flow 已关闭 |
| [S028](low-approval-invalid-json-redacted.png) | D5.2 | 历史审批条件表达式失败 |
| [S029](manager-new-search-redacted.png) | T2 | 发信前经理邮箱的无匹配结果 |
| [S030](manager-received-redacted.png) | T2 | 收件内容中的待审状态及版本 |
| [S031](mapped-history-redacted.png) | D2 | 映射后历史仍处于待经理状态 |
| [S032](mobile-empty-redacted.png) | D3.3 | 空父项总额为零 |
| [S033](mobile-history-redacted.png) | D3.4 | 手机历史中选中的草稿 |
| [S034](new-required-wide-redacted.png) | D3.2 | 必要字段缺失的错误提示 |
| [S035](offline-qa-redacted.png) | T4 | 本地回归结果，未部署 |
| [S036](personal-connected-redacted.png) | D1 | 个人 Outlook 连接已建立 |
| [S037](qa-etag-redacted.png) | T2 | 条件创建及 ETag 冲突证据 |
| [S038](qa-publish-redacted.png) | D5.1 | 修复绑定后的旧版发布成功提示 |
| [S039](qa-retry-redacted.png) | T2 | 失败重试达到上限后停止 |
| [S040](quota-rechecked-redacted.png) | D1 | 个人账户存储复核，容量不代表发件授权 |
| [S041](quota-visible-redacted.png) | D5.2 | 历史邮箱容量告警 |
| [S042](receipt-site-redacted.png) | R3 | 隔离文档库内的合成凭证文件 |
| [S043](recipient-message-redacted.png) | T2 | 早期邮件的接收时间，勿混作跨账号证据 |
| [S044](return-revision-same-record-saved-redacted.png) | T2 | 退回申请使用原记录修改 |
| [S045](return-v2-run-succeeded-redacted.png) | T2 | 修订后的 v2 运行成功 |
| [S046](sandbox-result-redacted.png) | R1 | 个人开发者沙盒资格结果 |
| [S047](sharepoint-invalid-item-rejected-redacted.png) | T2 | 不存在的凭证编号测试输入 |
| [S048](sharepoint-native-item-id-redacted.png) | D5 | SharePoint 原生项目 ID 列 |
| [S049](stale-v1-replay-guard-redacted.png) | T2 | 旧版本执行进入拒绝分支 |
| [S050](studio-formulas-redacted.png) | D3 | Studio 画布和公式检查器 |
| [S051](submit-budget-redacted.png) | T2 | 预算版本变化后的提交拦截 |
| [S052](submit-cap-redacted.png) | T2 | 超限条件被拒绝，提示涵盖多种原因 |
| [S053](submit-policy-redacted.png) | T2 | 没有唯一有效政策 |
| [S054](submit-zero-redacted.png) | T2 | 正式提交时零金额被拒绝 |
| [S055](v3-aggregate-redacted.png) | D3.3 | 版本三明细页与合计 |
| [S056](v3-case-fix-redacted.png) | D5.2 | 修复后公式错误清零 |
| [S057](v3-expenseitems-redacted.png) | D3.3 | 成功保存费用的应用反馈 |
| [S058](v3-newtravelrequest-redacted.png) | D3.2 | 版本三新申请页面 |
| [S059](v3-short-date-redacted.png) | D3.2 | 移动短日期输入 |
| [S060](v3-total-amount-redacted.png) | D5 | 同一父项保存后重算为 2.35 美元 |
| [S061](verified-pending-redacted.png) | T2 | 动态提交后待经理申请 |
| [S062](web-preflight-redacted.png) | T2 | 通知草稿中金额、版本及状态 |
| [S063](worker-off-redacted.png) | R5 | 自动恢复试验结束后停用 |
| [S064](worker-trigger-redacted.png) | D4 | 恢复试验触发器的初始设置 |
| [S065](evidence/trigger.png) | D4 | Dataverse 修改触发器、表和范围 |
| [S066](evidence/finance-result.png) | T2 | 路径 A 财务同意响应已记录 |
| [S067](evidence/manager-action.png) | T2 | 路径 C 经理同意面板，确认前 |
| [S068](evidence/reject-action.png) | T2 | 路径 C 财务拒绝面板，确认前 |
| [S069](evidence/boolean-import.png) | D5.2 | 布尔修复包所含的两张表 |
| [S070](evidence/flow-action.png) | D4 | Power Apps V2 触发器和按行读取动作 |
| [S071](evidence/run-only.png) | D1 | 调用者提供 Dataverse 连接的配置 |
| [S072](evidence/return-action.png) | D5 | 退回意见中的 RETURN 前缀 |
| [S073](evidence/receipt-upload.png) | D5 | 凭证上传后列表中的合成文件 |
| [S074](evidence/nesting.png) | D5.2 | 模板超过最大嵌套层级 8 |
| [S075](evidence/checker.png) | D5.2 | 图库选中项导致 22 项连锁错误 |
| [S076](evidence/fields.png) | M2 | 政策表列名和数据类型 |
| [S077](evidence/formula.png) | D3 | Studio 公式栏中的错误通知分支 |
| [S078](evidence/threshold.png) | D5 | 阈值 1000 的核验结果 |
| [S079](evidence/disabled.png) | D5 | 禁用政策后的无适用政策提示 |
| [S080](evidence/flat-flow.png) | D1 | 数据连接引用区域，敏感账户已裁去 |
| [S081](evidence/suspended.png) | R1 | 本轮管理中心再次确认环境暂停 |
| [S082](evidence/edit-flow.png) | R5 | 隔离 Flow 具有编辑和启用菜单，未点击启用 |
| [S083](evidence/import.png) | D1 | 独立解决方案新建和导入入口，未导入 |
| [S084](evidence/app-edit.png) | D3 | 已选中独立 QA 应用后的编辑、运行和导出入口 |
| [S085](evidence/oauth.png) | D1 | 本轮个人 Outlook 连接详情状态，不包含发件身份 |
| [S086](evidence/managerapproval.png) | D3.5 | 经理页面的原生任务打开公式 |
| [S087](evidence/financeapproval.png) | D3.6 | 财务页面的授权复核公式 |
| [S088](evidence/policyadministration.png) | D3.7 | 政策编辑控件与配置入口 |
| [S089](evidence/audithistory.png) | D3.8 | 审计页的按需加载和异常处理 |
| [S090](evidence/schema.png) | M2 | 真实导出字典中的 Lookup 关系 |
| [S091](evidence/roles.png) | D2 | 角色包员工权限与深度 |
| [S092](evidence/guard.png) | D5 | 同步插件的调用者和草稿约束 |
| [S093](evidence/mail.png) | D5 | 双连接器发送开关和拒绝重发保护 |
| [S094](evidence/audit.png) | M3 | Dataverse 条件队列更新与审计 |
| [S095](evidence/model.png) | D5 | Power BI 模型中的四条关系源码 |
| [S096](evidence/pac.png) | D5.1 | PAC 命令打包及读回的实际日志 |
| [S097](evidence/ci.png) | D5.1 | GitHub API 读回已发布基线的成功检查 |
| [S098](evidence/restore.png) | R4 | 解密验证、恢复数量和中断保护源码 |
| [S099](evidence/flow400.png) | D5.2 | 400 故障的技术记录，非现场错误截图 |
| [S111](evidence/qa-export.png) | D5.1 | 隔离 Solution 历史显示 1.0.0.2 导出和更新均成功 |
| [S112](evidence/qa-error.png) | D5.2 | 历史 Boundary aggregate 动作输出 statusCode 400，回顾性截图 |
| [S117](evidence/action-success.png) | D5.1 | c5a94d5 的 GitHub Actions 成功状态 |
| [S118](evidence/qa-receipt.png) | T4 | Manager 实收自动通知，金额、状态和版本。地址及邮件头仅本机核验 |
| [S119](evidence/qa-warnings.png) | D6 | Studio 定位两个未使用的数据源 |
| [S120](evidence/qa-published.png) | D6 | Integrated QA 发布成功及复查面板 |
| [S121](evidence/pair-recorded.png) | D7 | 原生 Approve 已记录，第二笔操作后的真实回执 |
| [S122](evidence/pair-approved.png) | D7 | 重新加载 Integrated QA，历史页两笔均为 Approved |
| [S123](evidence/api-smoke.png) | D9 | 独立 HTTP 服务健康与匿名访问 |
| [S124](evidence/api-tap.png) | T7 | 本机 12 组接口测试与合成上游 |
