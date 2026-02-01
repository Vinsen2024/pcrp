# 租户端图书元数据库复用方案（/ops/book-metadata → /app/book-metadata）

## 目标与边界
- **目标**：把平台端“图书元数据中心”功能完整复用到租户端，新增租户侧左侧菜单“图书元数据库”，支持接口/批量导入/单条新增，并具备增删改查能力；保证**租户间隔离**、**租户与平台隔离**、模块与主流程解耦。当前平台端入口与组件位于 `/ops/book-metadata` 与 `PlatformMasterDataPage`。因此租户端实现以该模块为基线复用。现状参考：`/ops/book-metadata` 路由与平台页组件。 【F:services/audit-core/web/src/router.tsx†L159-L187】【F:services/audit-core/web/src/ui/pages/PlatformMasterDataPage.tsx†L1-L560】
- **边界**：
  - 不影响现有审读任务与审读详情主流程，仅提供接口互通。
  - 插件化结构保持独立发布与独立配置，不与平台主数据共库。

## 现有平台模块梳理（复用对象）
- 路由层：`/ops/book-metadata` 由 `PlatformMasterDataPage` 渲染。 【F:services/audit-core/web/src/router.tsx†L169-L187】
- 页面能力：图书列表筛选、分页、详情弹窗、编辑保存、字段配置增改（前端状态）。 【F:services/audit-core/web/src/ui/pages/PlatformMasterDataPage.tsx†L1-L560】

## 租户端复用方案总览
### 1) 前端层（租户侧 UI 与路由）
- **菜单**：在租户侧 `AppLayout` 左侧导航中新增“图书元数据库”入口，路径建议 `/app/book-metadata`，并显示在“组织与个人用户”区块下。现有导航结构参考 `AppLayout`。 【F:services/audit-core/web/src/ui/AppLayout.tsx†L74-L221】
- **路由**：新增 `/app/book-metadata` 路由入口，与 `PlatformMasterDataPage` 复用相同 UI 结构，但租户端需要替换为**插件化页面壳 + 租户 API 适配器**。
- **页面复用策略**：
  1. 抽取“通用 UI 组件层”（表格、筛选、详情抽屉/弹窗、字段配置面板）为 `BookMetadataModule`；
  2. 提供 `DataProvider` 接口（`listBooks / getBook / createBook / updateBook / deleteBook / importBooks / listFields / updateField`）；
  3. 平台端 `PlatformMasterDataPage` 迁移为 `PlatformBookMetadataPage`，注入平台端 `DataProvider`；
  4. 租户端 `TenantBookMetadataPage` 注入租户端 `DataProvider`。

### 2) 服务端与数据隔离
- **多租户隔离策略**：
  - **强隔离**：租户数据落地在 `tenant_id` 维度隔离的数据表（或独立 schema / 独立库）。平台主数据与租户主数据独立存储，严禁共享表。
  - **鉴权层**：所有租户端 API 需从 token 中解析 `tenant_id`，并强制在查询条件中带上该字段（或独立 schema 路由）。
- **建议数据模型（租户库）**：
  - `tenant_book_metadata`：书目主数据（isbn、title、author、publisher、category、status、summary、updated_at、created_at、tenant_id）。
  - `tenant_book_metadata_fields`：字段配置（field、label、type、required、editable、visible、tenant_id）。
  - `tenant_book_metadata_imports`：导入批次记录（batch_id、tenant_id、status、error_report_url、created_at）。

### 3) 插件化架构
- **插件注册**：在租户端入口创建 `plugins/book-metadata`，暴露 `register()` 与 `routes()`，由主应用在启动时加载（配置中心/插件配置表驱动）。
- **接口互通**：审读任务/详情需要的图书元数据通过**对接接口**拉取，禁止在审读流程内直接耦合 UI 或强依赖数据库表。
  - 例如：审读详情页仅调用 `GET /tenant/book-metadata/{isbn}` 或 `GET /tenant/book-metadata?isbn=...` 获取展示信息。

### 4) 功能能力覆盖
- **接口**：
  - `GET /tenant/book-metadata`（支持分页/筛选/搜索）
  - `POST /tenant/book-metadata`（单条新增）
  - `PUT /tenant/book-metadata/{id}`（更新）
  - `DELETE /tenant/book-metadata/{id}`（删除）
  - `POST /tenant/book-metadata/import`（批量导入）
  - `GET /tenant/book-metadata/fields`（字段配置列表）
  - `PATCH /tenant/book-metadata/fields/{field}`（字段配置更新）
- **UI**：
  - 列表查询/筛选/分页
  - 详情查看
  - 编辑保存
  - 批量导入与导入结果查看
  - 字段配置（可见/必填/可编辑）

## 接口互通与解耦（与审读流程）
- 审读任务创建/详情中引用元数据仅通过 API 调用，不允许跨模块直接读库或调用 UI。接口层抽象可由 `book-metadata-adapter` 提供。
- 审读主流程不做任何行为变更，仅新增“可选展示/查询”能力（例如“查看图书元数据”按钮/链接）。

## 交付里程碑（建议）
1. **基础复用**：提取复用 UI 与 DataProvider 接口，平台端回归可用。
2. **租户模块**：新建租户路由 + 菜单 + 插件注册，完成 CRUD + 字段配置。
3. **批量导入**：提供 Excel/CSV 模板与导入错误反馈。
4. **互通接口**：对接审读详情页展示，不影响主流程。
5. **权限与隔离审计**：租户隔离测试、平台/租户互不访问验证。

## 风险与防控
- **隔离风险**：平台与租户不可共用主数据表；将 `tenant_id` 强制注入数据层。
- **兼容风险**：复用 UI 需拆出 DataProvider，避免平台端逻辑耦合。
- **导入风险**：批量导入要有字段校验、事务回滚与错误报告。

## 验收标准（最小可用）
- 租户端菜单“图书元数据库”可访问；列表、详情、编辑、删除、单条新增可用。
- 支持批量导入并可查看导入结果。
- 与平台端数据严格隔离；租户间隔离验证通过。
- 审读流程不受影响，仅通过接口在详情页获取元数据。
