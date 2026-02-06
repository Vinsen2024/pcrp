# 审读详情页 `/app/review/tasks/:id/assessment` 页面说明

> 对应前端路由实际参数名是 `:taskId`，完整路径为 `/app/review/tasks/:taskId/assessment`。

## 1. 页面入口与路由

- 路由定义在 `services/audit-core/web/src/router.tsx`：
  - `review/tasks/:taskId/assessment` 渲染 `AssessmentRouteGuard + NewReviewPage`。
  - `review/tasks/:taskId/new`、`review/tasks/:taskId/v2` 都重定向到 `../assessment`。

## 2. 数据获取（API）

该页面核心组件是 `NewReviewPage`，主要数据请求如下：

1. 自主机审扫描
   - `POST /api/machine-review/scan?dryRun=true&includeDecision=1`
   - 触发：任务加载后自动请求。
   - 请求体：`{ taskId, segments }`，`segments` 由书籍元数据字段构建。
   - 结果：写入 `scanHits`、`scanConfigVersion`、`decision`。

2. 机审 findings 回填（状态持久化）
   - `GET /api/machine-review/findings?taskId=${task.id}`
   - 触发：任务存在时请求。
   - 结果：构建 `assessmentHitFindingIdMap` 与 `assessmentHitStatusMap`，用于把命中项和已落库 finding/status 对齐。

3. 机审反馈提交（确认/误报）
   - `POST /api/machine-review/findings/${findingId}/feedback`
   - 触发：列表或详情面板中点击“确认/误报”。
   - 结果：本地 optimistic 更新状态，失败回滚并提示错误。

4. 平台机审扫描
   - `POST /api/platform-machine-review/scan?dryRun=true`
   - 触发：切到“平台机审”tab 且平台能力启用。
   - 结果：写入 `platformScanHits`、`platformScanConfigVersion`。

5. 规则元信息补充
   - `GET /api/sensitive/rules/meta?...`
   - 触发：命中中的 ruleId/version 集合变化后。
   - 作用：补齐规则生效状态、发布时间等展示信息。

## 3. 数据处理

1. 命中身份 key 归一化
   - 命中项使用 `toAssessmentHitIdentityKey(hit)`。
   - 落库 finding 使用 `toPersistedFindingIdentityKey(finding)`。
   - 两者同构字段（如 category/term/field/offset/chapter/page/paragraph），用于稳定映射 `hit -> findingId/status`。

2. 三态状态模型
   - `UNHANDLED / CONFIRMED / FALSE_POSITIVE`。
   - 默认无记录为 `UNHANDLED`。
   - 支持按状态筛选与统计聚合。

3. 非 Matrix 过滤
   - 使用 `isMatrixLikeHit` 剔除 Matrix-like 命中（例如规则来源/平台来源特征）。
   - 风险画像和主要命中列表默认基于非 Matrix 命中。

4. 多维筛选链路
   - 支持“风险维度 + 解释码 + 状态”叠加过滤。
   - 相关聚合函数用于生成画像卡片、解释码选项和列表结果。

## 4. 布局结构（页面模块）

该页的机审展示可概括为以下区块：

1. 机审 tab 容器
   - `自主机审` / `平台机审`。
   - 在名单自动裁决场景下可能默认折叠机审风险区块。

2. 风险画像分布（非 Matrix）
   - 展示各维度命中计数。
   - 支持点击维度筛选与状态 pill 筛选。

3. 敏感词命中列表（ScanResult.hits 子集）
   - 显示命中字段、snippet、解释码、规则状态等。
   - 每条支持反馈按钮与结构化解释展开。

4. 命中详情面板
   - 展示当前选中命中的详细解释信息。
   - 详情内也可执行“确认/误报”。

5. 平台机审命中列表
   - 在平台 tab 下展示平台扫描命中及结构化解释。

## 5. 展示与交互要点

- 列表项与详情联动：点击命中项后更新右侧（或下方）详情。
- 反馈按钮具有 pending/回滚处理，避免重复提交和状态错乱。
- 规则元信息可提示“停用规则”等背景信息，辅助人工判断。
- 由于过滤器与折叠逻辑，用户可能“感觉命中变少”，但原始扫描命中并未删除。

## 6. 已有更完整盘点文档

如需更细粒度（含新旧模块 blame、接口“未出现”清单、恢复旧信息建议），可直接看：

- `docs/assessment_machine_review_inventory.md`

