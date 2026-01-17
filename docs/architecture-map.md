# 功能-模块映射（初稿）

| 功能 | 代码位置 | 备注（audit-core / extensions） |
| --- | --- | --- |
| 审读流程（任务列表/审读浮层/提交） | `apps/web/src/ui/pages/ReviewPage.tsx`, `apps/web/src/ui/review/*`, `apps/server/src/routes/tasks.js`, `apps/server/src/routes/records.js` | audit-core |
| 导入（订单/实物任务导入） | `apps/web/src/ui/pages/OrderPage.tsx`, `apps/web/src/ui/pages/PhysicalPage.tsx`, `apps/server/src/routes/imports.js` | audit-core |
| 解析（Excel 解析与任务生成） | `apps/server/src/routes/imports.js` | audit-core |
| 词库维护（敏感词） | `apps/web/src/ui/pages/AdminSensitiveTermsPage.tsx`, `apps/server/src/routes/sensitiveTerms.js` | audit-core |
| 规则命中（机审规则与敏感词命中） | `apps/server/src/routes/machineReview.js` | audit-core |
| 结果画像（风险信号/记录/决策） | `apps/web/src/ui/pages/RiskFactorsPage.tsx`, `apps/server/src/routes/signals.js`, `apps/server/src/routes/decisions.js` | audit-core |
| AI 增强（AI 提示/配置） | `apps/web/src/ui/pages/AdminAiConfigPage.tsx`, `apps/server/src/routes/ai.js` | extensions |
| 外部采集（平台主库/字段） | `apps/web/src/ui/pages/PlatformMasterDataPage.tsx`, `apps/server/src/routes/platformBooks.js` | extensions |
| 报表/看板 | `apps/web/src/ui/pages/DashboardPage.tsx`, `apps/server/src/routes/dashboard.js` | extensions |
