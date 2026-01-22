# 敏感元素维护（管理台）影响分析

## A) 盘点现状

### 1) 前端 5 个 Tab 现状（组件/路由/API）

> 当前“敏感元素维护”页面为用户侧 `/sensitive-elements`，由 `RiskFactorsPage` 内部 5 个 Tab 组成（主体要素/内容要素/主题要素/名单管理/要素配置）。该页面当前主要为本地演示数据与 UI 表单，未接入后端 API。

| Tab | UI 文案/含义 | 组件文件 | 路由入口 | API 调用（抓取 fetch/axios/api client） |
| --- | --- | --- | --- | --- |
| 1) 敏感内容（敏感词） | 内容要素（敏感词） | `services/audit-core/apps/web/src/ui/pages/RiskFactorsPage.tsx` | `/sensitive-elements`（`UserSensitiveElementsPage`） | **无**（本地数组 + UI 占位输入） |
| 2) 敏感实体 | 主体要素 | `services/audit-core/apps/web/src/ui/pages/RiskFactorsPage.tsx` | `/sensitive-elements`（`UserSensitiveElementsPage`） | **无**（本地数组 + UI 占位输入） |
| 3) 敏感主题 | 主题要素 | `services/audit-core/apps/web/src/ui/pages/RiskFactorsPage.tsx` | `/sensitive-elements`（`UserSensitiveElementsPage`） | **无**（本地数组 + UI 占位输入） |
| 4) 名单管理 | 名单管理 | `services/audit-core/apps/web/src/ui/pages/RiskFactorsPage.tsx` | `/sensitive-elements`（`UserSensitiveElementsPage`） | **无**（本地数组 + UI 占位输入） |
| 5) 要素配置 | 要素配置（触发字段/风险规则） | `services/audit-core/apps/web/src/ui/pages/RiskFactorsPage.tsx` | `/sensitive-elements`（`UserSensitiveElementsPage`） | **无**（本地数组 + UI 占位输入） |

补充：导航与路由入口
- 菜单入口：`services/audit-core/apps/web/src/ui/AppLayout.tsx` 中侧边栏“敏感要素管理”指向 `/sensitive-elements`。
- 路由入口：`services/audit-core/apps/web/src/router.tsx` 中 `<Route path="/sensitive-elements" element={<UserSensitiveElementsPage />} />`。

### 2) 后端相关 routes/controller/service/prisma

> 后端目前仅存在与“敏感词”相关的 API（`/api/sensitive-terms`），其余 Tab 暂无对应服务接口。

| Tab | 后端 routes | controller/service | prisma 模型 |
| --- | --- | --- | --- |
| 1) 敏感内容（敏感词） | `services/audit-core/apps/server/src/routes/sensitiveTerms.js`（挂载 `/api/sensitive-terms`） | `services/audit-core/apps/server/src/services/prisma.js`（PrismaClient） | `SensitiveTerm`（`services/audit-core/apps/server/prisma/schema.prisma`） |
| 2) 敏感实体 | 无 | 无 | 无 |
| 3) 敏感主题 | 无 | 无 | 无 |
| 4) 名单管理 | 无 | 无 | 无 |
| 5) 要素配置 | 无 | 无 | 无 |

### 3) 当前功能点摘要（按 Tab）

> 以下为 UI 层呈现的功能能力（多数为占位/示意，无真实 API 写入）。

- 敏感内容（敏感词）
  - 列表浏览、分页、搜索（本地过滤）。
  - 新增敏感词表单（按钮触发 alert）。
  - 导入/导出按钮（按钮触发 alert）。
  - 状态展示（启用/停用）。
- 敏感实体
  - 列表浏览、分页、搜索、类型筛选（本地过滤）。
  - 新增实体表单（按钮触发 alert）。
  - 导入/导出按钮（按钮触发 alert）。
- 敏感主题
  - 列表浏览、分页、搜索（本地过滤）。
  - 新增主题表单（按钮触发 alert）。
  - 导入/导出按钮（按钮触发 alert）。
- 名单管理
  - 列表浏览、分页、搜索（本地过滤）。
  - 新增名单表单（按钮触发 alert）。
  - 导入/导出按钮（按钮触发 alert）。
- 要素配置
  - 触发字段列表/分页/搜索（本地过滤）。
  - 风险规则列表/分页/搜索（本地过滤）。
  - 新增配置表单（按钮触发 alert）。

## B) 影响评估（逐 Tab）

| Tab | 是否必须修改 | 修改策略 | 风险与回归点（验证方式） |
| --- | --- | --- | --- |
| 1) 敏感内容（敏感词） | NO | 完全不动（保留原 UI/路由/行为），新增 V2 入口旁路 | 风险：误改原 Tab 文案或交互；回归：进入 Tab，列表/搜索/分页/新增/导入导出按钮仍可操作（即使是示意）。 |
| 2) 敏感实体 | NO | 完全不动（保留原 UI/路由/行为），新增 V2 入口旁路 | 风险：误改筛选/分页逻辑；回归：进入 Tab，筛选/搜索/分页正常。 |
| 3) 敏感主题 | NO | 完全不动（保留原 UI/路由/行为），新增 V2 入口旁路 | 风险：误改搜索/分页；回归：进入 Tab，列表/搜索/分页正常。 |
| 4) 名单管理 | NO | 完全不动（保留原 UI/路由/行为），新增 V2 入口旁路 | 风险：误改列表/分页/表单；回归：进入 Tab，列表/新增/导入导出按钮正常。 |
| 5) 要素配置 | NO（仅新增入口） | 优先在“要素配置”内新增 V2 子区块/入口（或新增独立页面） | 风险：入口布局干扰旧逻辑；回归：进入 Tab 原有触发字段/风险规则区块正常，新增入口可达且不影响旧交互。 |
