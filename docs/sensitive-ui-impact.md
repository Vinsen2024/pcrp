# 敏感元素管理（双域：用户侧 + 平台运营侧）影响分析

## A) 盘点现状（双入口页面）

### 1) 双入口页面与路由

| 入口 | 页面组件 | 路由入口 | 菜单入口 | 数据来源/说明 |
| --- | --- | --- | --- | --- |
| 用户侧敏感要素管理 | `UserSensitiveElementsPage`（`RiskFactorsPage.tsx`） | `/sensitive-elements` | 侧边栏「敏感要素管理」 | 现为本地演示数据 + UI 表单，占位为主 |
| 平台运营侧风险要素中心 | `PlatformRiskFactorsPage`（`RiskFactorsPage.tsx`） | `/ops/risk-factors` | 侧边栏「风险要素中心」 | 现为本地演示数据 + UI 表单，占位为主 |

### 2) 用户侧 `/sensitive-elements` 5 个 Tab 现状

> 该页面由 `RiskFactorsPage.tsx` 内部 5 个 Tab 组成（主体要素/内容要素/主题要素/名单管理/要素配置），当前均为本地数组数据 + UI 占位输入，未接入后端 API。

| Tab | UI 段落/区域 | 数据来源 | 是否占位 | 说明 |
| --- | --- | --- | --- | --- |
| 1) 敏感内容（敏感词） | 「内容要素（敏感词）」列表 + 新增表单 + 导入/导出 | 本地 `userContentFactors` | 是 | 搜索/分页基于本地数组 |
| 2) 敏感实体 | 「主体要素」列表 + 新增表单 + 导入/导出 | 本地 `userSubjectFactors` | 是 | 角色/风险等级等为示意 |
| 3) 敏感主题 | 「主题要素」列表 + 新增表单 + 导入/导出 | 本地 `userTopicFactors` | 是 | 规则说明为示意 |
| 4) 名单管理 | 「名单管理」列表 + 新增表单 + 导入/导出 | 本地 `userLists` | 是 | 规则与条目数为示意 |
| 5) 要素配置 | 「触发字段」列表 + 「风险规则」列表 + 新增表单 | 本地 `userTriggerFields` / `userRiskRules` | 是 | 目前仅展示，无实际生效 |

### 3) 平台运营侧 `/ops/risk-factors` 现状

> 平台运营侧页面复用 `RiskFactorsPage.tsx`，但展示的是 `platform*` 本地数组（演示数据），并未接入后端 API。

- 展示模块：平台敏感实体/知识库、平台敏感词/模式、平台主题/语义规则、平台策略配置。
- 所有新增/导入/导出按钮为 UI 占位（alert）。

## B) 盘点后端现状

### 1) 旧版敏感词 API 与机审使用方式

- 旧版 API：`/api/sensitive-terms`（CRUD + import）。
- 前端旧页：`AdminSensitiveTermsPage.tsx` 使用该 API 维护敏感词。
- 机审：`machineReview.js` 读取 `SensitiveTerm`（`enabled=true`）参与机审规则。

### 2) 审读流程中敏感相关字段

- `ReviewRecord` 中包含：`sensitiveReason` / `sensitiveTerms` / `sensitiveEntities` / `sensitiveTopics`。
- 审读流程使用这些字段记录机审/人工审读结果，但与“敏感要素管理”页面尚未打通。

### 3) Prisma Schema 是否已有矩阵模型

- 当前 Prisma 中仅有 `SensitiveTerm`（旧版敏感词）。
- 未发现矩阵化模型（Group/Anchor/Context/RuleConfig）。
- 需要新增双域模型（平台域 + 用户域）或同表带 domain/tenantId。

## C) 差距清单（逐项）

### 1) 用户侧（User Space）

- 需要新增：用户域矩阵模型与 API（Group/Anchor/Context/Rule + slop）。
- 需要联调：`/sensitive-elements` 页面至少让“敏感内容”Tab 读写后端数据。
- 需要新增入口：在“要素配置”或新增页进入“矩阵规则（V2）”维护。
- 需要数据隔离：所有 user API 强制按 tenantId 过滤。

### 2) 平台侧（Platform Space）

- 需要新增：平台域矩阵模型与 API（Group/Anchor/Context/Rule + slop）。
- 需要联调：`/ops/risk-factors` 页面接入 platform API，可新增/编辑/发布/启停。
- 需要发布/分发最小闭环：标记平台版本 + 租户引用关系。

### 3) 机审引擎侧

- 需要新增：矩阵规则读取与生效逻辑。
- 需要新增：优先级策略（用户矩阵 > 平台矩阵 > 旧 SensitiveTerm）。
- 需要新增：开关控制（默认不启用矩阵，确保不破坏旧结果）。
- 需要提供：编译/生效入口（保存后机审可读取最新规则）。
