# Machine Review 字段与流程对齐扫描（final）

> 扫描分支：`codex/add-traceable-fields-to-machine-review`  
> 扫描范围：元素库 / 规则库 / 清单 / 命中解释 / 审读流程 / 审计能力  
> 约束：**仅扫描与结论，不改业务逻辑**

---

## 结论先行（Executive Summary）

1. **单一词/短语（TERM）与组合词（COOCCUR/MATRIX）在“定义层”与“命中层”存在语义割裂**：
   - 定义层（规则库）中 MATRIX 的 `ruleEvidence.elements` 是对象数组（含 `elementId/canonical`）；
   - 命中归一化层（findingRuleMeta + normalization）中 MATRIX 常退化成字符串数组，TERM/ENTITY/THEME 常是纯字符串列表。
2. **审读“选词快速添加”主链路可用，但存在认知断点**：元素草稿入库与规则草稿创建是两段式流程，默认只入元素、规则默认不创建；虽然 UI 有提示“不立即生效”，但仍可能被理解为“一次提交即可生效”。
3. **风险字段（dimension/level/reasonCode/language）当前仍以“元素属性”存在，但在命中与规则层没有完全统一映射**：
   - `dimension` 在元素、finding、risk-fact、解释文案中混用；
   - `riskDimension` 作为显式命名未统一落地（目前 UI 表单字段名仍为 `dimension`）。
4. **rulesetHash 体系存在 P0 级一致性风险**：
   - 扫描时 `computeRulesetHash` 仅基于 active snapshot + matrix；
   - 发布规则集使用 `computeDraftRulesetHash(base+drafts)`；
   - 两套哈希计算口径不同，且 draft publish 目前并不驱动底层扫描规则输入变更，存在“发布后 hash 变化但判定逻辑未变化 / 或草稿变化对扫描 hash 不可见”的可解释性风险。
5. **审计 use-case 存在但未挂 HTTP route，前端无可用入口**：`queryMachineReviewFindingsAudit` 已实现、repo 已支持，但路由层未暴露。

---

## 1) 概念-字段归属表（字段级）

### 1.1 Element（敏感元素）

| 字段 | 当前来源（模块） | 当前存储位置 | UI 展示位置 | 预期归属（新共识） | 重复/冲突/误导 |
|---|---|---|---|---|---|
| elementId / elementKind / canonical / language / aliases / variants / synonyms | `resolveSensitiveLibrarySnapshot` 规范化（term/entity/theme/cooccur） | 发布快照（release JSON）+ 运行期聚合对象 | 规则库列表/详情（部分）；元素页主要展示业务字段 | 元素域主键与可读属性，供规则引用与 explain | **Y**（命中层常退化为字符串） |
| dimension（=riskDimension 语义） | 元素 CRUD（terms/entities/themes） | `SensitiveTerm/Entity/Theme` 表 | 元素管理表单与列表 | 元素默认风险标签（不直接等于裁决） | **Y**（与 finding.dimension 语义混用） |
| level | 元素 CRUD、COOCCUR CRUD | 元素表 | 元素列表 badge | 元素风险等级（提示） | N |
| reasonCode | 元素 CRUD（term/entity/theme） | 元素表 | 元素表单 | 元素解释维度（提示） | N |
| language | TERM CRUD / 规则 TERM 草稿 | 元素表 + ruleDraft payload | TERM 元素表单、规则 TERM 草稿表单 | 词项语言标注 | **Y**（多处来源，不总是一致） |

### 1.2 RuleDraft（规则草稿）

| 字段 | 当前来源（模块） | 当前存储位置 | UI 展示位置 | 预期归属 | 重复/冲突/误导 |
|---|---|---|---|---|---|
| ruleId/ruleType/ruleTrack | `createMachineReviewRule` + `ruleDraftHelpers` | `MachineReviewRuleDraft` | 规则列表/详情 | 规则草稿标识 | N |
| ruleStatus | Draft 表 `status`，在 `listMachineReviewRules` 映射 | `MachineReviewRuleDraft.status` + 聚合 | 规则列表/详情 | 草稿生命周期（DRAFT/READY/ACTIVE/DISABLED） | N |
| hasUnpublishedChanges / isInActiveRuleset / lastPublishedAt | `mergeRulesWithDrafts` 计算 | 只读聚合 | 规则列表/详情/引用卡片 | 发布状态可视化 | N |
| ruleEvidence（TERM/MATRIX） | `buildRuleFromDraft` | draft.payloadJson -> 聚合对象 | 规则详情（结构化 + JSON） | 规则定义事实源 | **Y**（与命中层 ruleEvidence 结构不对齐） |

### 1.3 Rule（active ruleset）

| 字段 | 当前来源 | 当前存储位置 | UI | 预期归属 | 重复/冲突/误导 |
|---|---|---|---|---|---|
| ruleId/ruleType/ruleTrack/summary | `listMachineReviewRules` from snapshot/matrix/lists | 只读聚合 | 规则列表/详情 | 线上规则视图 | N |
| ruleEvidence TERM | `createElementRule`（elements 数组，含 elementId/canonical） | 聚合对象 | 规则列表/详情 | 元素绑定证据 | **Y**（命中层同名字段退化） |
| ruleEvidence MATRIX | `createMatrixRule`（anchors/contexts 对象数组） | 聚合对象 | 规则列表/详情 | 组合规则证据 | **Y**（命中层对象→字符串） |
| ruleEvidence LIST | `createListRule` | 聚合对象 | 规则列表/详情 | 清单规则证据 | N |

### 1.4 Hit（normalizationJson.hit）

| 字段 | 当前来源 | 当前存储位置 | UI | 预期归属 | 重复/冲突/误导 |
|---|---|---|---|---|---|
| hit.match（matchKind/matchedText/canonical/language） | `normalizationSchema.buildHitMatch` | `MachineReviewFinding.normalizationJson` | Explain 弹窗 | 命中归因标准结构 | N |
| hit.locator | `normalizationSchema.buildLocator` | normalizationJson.hit.locator | Explain 弹窗 | 定位事实源 | N |
| hit.listEvidence | `normalizationSchema.buildListEvidence` | normalizationJson | Explain（LIST 区块） | 权威清单证据 | N |
| hit.matrixEvidence | `normalizationSchema.buildMatrixEvidence` | normalizationJson | Explain（MATRIX 区块） | 组合命中证据 | **Y**（只保留 term 字符串） |
| hit.ruleEvidence | `findingRuleMeta.buildRuleEvidenceFromHit` | normalizationJson | Explain（规则证据） | 统一规则证据 | **Y**（结构与规则库定义层不一致） |

### 1.5 Finding（DB）

| 字段 | 当前来源 | 当前存储位置 | UI | 预期归属 | 重复/冲突/误导 |
|---|---|---|---|---|---|
| ruleId/ruleType/rulesetHash | `toFindingFromHit` | `MachineReviewFinding` 表 | Finding 详情、Explain | 命中所用规则标识 | N |
| context/offsetStart/offsetEnd/chapter/page/paragraph | `toFindingFromHit` + `getMachineReviewFindingDetail` 二次优先 hit.locator | 表 + 派生返回 | Explain / 审读命中详情 | 兼容字段（旧）+ 新规范字段（hit.locator） | **Y**（双轨并存） |
| normalizationJson | `buildNormalizationJsonFromHit` | `MachineReviewFinding.normalizationJson` | Explain | 命中标准主载体 | N |
| dimension | `toFindingFromHit`（matrix取ruleName，else explain.evidence.dimension） | DB 列 | 列表/详情 | 建议退化为展示标签，避免与元素风险维度混淆 | **Y** |

### 1.6 Job / Decision / Audit

| 组 | 字段 | 当前来源 | 存储 | UI | 预期归属 | 重复/冲突/误导 |
|---|---|---|---|---|---|---|
| Job | effectiveAt/rulesetHash | `scanMachineReview` 创建 job | `MachineReviewJob` | job/finding detail | 扫描执行上下文 | N |
| Decision | decision/reason/evidence | `getMachineReviewFindingDetail.buildDecisionSummary` | 运行期返回（未持久化） | Explain“决策摘要” | 命中决策解释层 | **Y**（非持久审计） |
| Audit | filters/returned fields | `queryMachineReviewFindingsAudit` | 用例已实现（读取 finding+job） | 无正式入口（仅本地会话日志 modal） | 应挂 HTTP + UI 查询页 | **Y**（能力存在但不可用） |

---

## 2) “单一词/短语 vs 组合词”现状解释（可验证代码路径）

### 2.1 关键观察

- **TERM（单一词/短语）**：当前本质是字符串 canonical；系统未提供独立 `surfaceKind=word/phrase` 结构字段。是否“短语”由内容本身体现（空格/长度），不是 schema 字段。`matchKind` 在命中层有 `EXACT/NORMALIZED/...`，但不是词性分类。  
- **COOCCUR（元素侧）**：在敏感元素库定义为 `anchor + companions + slop`，属于元素管理域；但扫描时真正启用的组合规则来自 MATRIX（feature flag + matrix groups）路径。  
- **MATRIX（规则侧）**：在规则库定义为 `anchors/contexts/slop/order/window`（草稿）或 matrix group（active）；命中时 ruleEvidence/matrixEvidence 主要反映 anchors/contexts 与条件。  
- **LIST**：不走元素引用关系，属于 AUTHORITATIVE_METADATA；仅展示清单入口合理。

### 2.2 对照表：类型 → 定义来源 → 命中生成路径 → ruleEvidence 呈现 → 页面入口

| 类型 | 定义来源 | 命中生成路径 | ruleEvidence 呈现 | 页面入口 |
|---|---|---|---|---|
| TERM（单一词/短语） | 元素快照 terms + 规则 TERM（draft/active） | `scanCore` 命中 `SINGLE` -> `deriveRuleMeta/buildRuleEvidenceFromHit` -> normalization | 规则库：`elements:[{elementId,canonical,language}]`; 命中：常为 `elements:[string]` | 元素库“单一词”、规则库 TERM |
| COOCCUR（元素） | 元素库 cooccurrence（anchor/companions/slop） | 在当前机审主路径中不直接作为独立 ruleType 输出（更多用于元素管理/快照） | 命中侧通常不出现 `ruleType=COOCCUR` 的稳定结构 | 元素库“组合词(tab=cooccurrence)” |
| MATRIX（规则） | user/platform matrix groups + rule draft MATRIX | `scanCore` 命中 `COMPOSITE` + explain.ruleId -> ruleMeta MATRIX -> normalization | 规则库：`elements:{anchors:[obj],contexts:[obj]}`；命中：`anchors/contexts` 多为字符串数组 | 规则库 MATRIX、Explain MATRIX 区块 |
| LIST（清单） | 发布快照 lists.groups/items | `detectListByIsbn` -> list signal hit -> normalization | `ruleTrack=AUTHORITATIVE_METADATA` + listType/decisionSemantic/matchKey | 清单管理 + 规则库 LIST 只读 |

---

## 3) “审读选词快速添加”流程核对（流程级）

### 3.1 从按钮到 API 的链路

1. 审读页元数据选词后，可走“新增证据 + 提交入库（pending element）”。
2. 入库 API：`POST /api/admin/sensitive/pending-elements`（元素草稿，不直接生效）。
3. 成功后弹窗（`metaPickPostSubmitOpen`）提示：不立即影响机审，可去规则库。
4. 可选勾选“同时创建 TERM 规则草稿”：调用 `createRule` -> `POST /api/machine-review/rules`。
5. 成功后：
   - 若返回 ruleId：跳转规则详情；
   - 否则跳转规则列表 `q=term`。

### 3.2 用户理解风险与断点

| 断点 | 现状 | 用户可感知问题 | 级别 |
|---|---|---|---|
| 元素草稿成功但未创建规则 | 默认不勾选“同时创建 TERM 规则草稿” | 用户以为“已加入敏感元素=已生效” | P1 |
| 创建规则草稿时 elementId 绑定不稳定 | 快速创建 TERM 规则只传 canonical/language，不强绑定 pending elementId | 规则与元素关系在审计/回溯时弱绑定 | P1 |
| 跳转后下一步发布路径认知依赖文案 | 有提示，但流程非强引导 | 用户可能遗漏“设 READY/发布 ruleset” | P2 |

### 3.3 是否受本次“引用可见性”影响

- 已新增的“元素↔规则引用只读可见”能降低困惑，但**不能替代流程引导**：仍需确保从审读页到规则发布链路可追踪。

---

## 4) rulesetHash 输入范围与生效绑定核对（必须）

### 4.1 当前两套 hash 口径

1. **扫描口径**：`computeRulesetHash({sensitiveSnapshot, matrixRules})`
   - 包含：发布敏感快照（terms/cooccurrences/lists/entities/themes）与 matrixRules；
   - 不包含：rule draft 状态与 payload。  
2. **发布口径**：`computeDraftRulesetHash({baseRulesetHash, tenantId, drafts})`
   - 包含：baseRulesetHash + drafts（READY/ACTIVE/DISABLED）payload；
   - 不直接参与扫描规则装载（扫描仍按 active snapshot/matrix 计算）。

### 4.2 输入覆盖检查

| 输入项 | computeRulesetHash（扫描） | computeDraftRulesetHash（发布） | 结论 |
|---|---:|---:|---|
| 敏感快照（元素） | ✅ | 间接（通过 base） | 基本覆盖 |
| matrix rules | ✅ | 间接（通过 base） | 基本覆盖 |
| 清单 release 标识/快照 | ✅（lists 在 snapshot 中） | 间接（通过 base） | 基本覆盖 |
| 规则草稿（READY/ACTIVE）定义 | ❌ | ✅ | **口径分裂** |

### 4.3 风险判定

- **P0 风险：hash 口径与真实生效规则口径不一致**。  
  具体表现：发布返回的 hash 可能主要反映 draft 状态变化，但扫描时记录在 job/finding 的 hash 由另一套逻辑计算，导致审计解释“为何同 hash/异 hash”存在不确定性。

### 4.4 最小修复建议（不改代码，仅建议）

1. 统一“生效口径”哈希函数，至少保证：**用于 job/finding 的 rulesetHash 与发布返回 hash 同源**。  
2. 若 draft 发布只改变管理态、不改变扫描输入，应在发布结果显式返回 `effective=false/no-op` 元信息，避免“hash 变化=判定变化”的误读。  
3. 将 list release version/configVersion 显式纳入审计返回字段，避免仅靠 hash 反推。

---

## 5) 审计能力核对

| 项目 | 现状 | 结论 |
|---|---|---|
| `queryMachineReviewFindingsAudit` use-case | 已实现（支持 rulesetHash/effectiveAt/ruleTrack/ruleType/listType/decision 过滤） | ✅ 代码可用 |
| HTTP route | machineReview 路由未挂该 use-case | ❌ 外部不可用 |
| Repo 支撑 | `machineReviewFindingRepo.findManyForAudit` 已实现并带 job 关联字段 | ✅ |
| UI 审计入口 | 审读页仅本地会话 auditTrail（明确 TODO 后端接口） | ❌ 缺正式审计入口 |
| 规则/元素引用 API 用于审计跳转 | 已有只读引用 API，可支持“finding->rule->elements”链路 | ✅ 可复用 |

---

## 6) 待优化清单（P0/P1/P2，<=12 条）

| 优先级 | 问题描述（用户可感知） | 影响范围 | 最小修复建议（优先前端/只读接口） | 关联文件/模块 |
|---|---|---|---|---|
| P0 | rulesetHash 两套口径导致“发布与扫描哈希不可比” | 发布、审计、对账 | 统一 hash 口径或在响应明确“管理态哈希/执行态哈希”双字段 | `domain/machineReview/rulesetHash.js`、`machineReview/ruleDraftHelpers.js`、`publishMachineReviewRuleset.js`、`scanMachineReview.js` |
| P0 | 审计用例未挂路由，用户无法查询历史命中证据 | 运维审计、合规回溯 | 挂只读 route：`GET /api/machine-review/findings/audit`（复用现有 use-case） | `queryMachineReviewFindingsAudit.js`、`entrypoints/http/routes/machineReview.js` |
| P1 | ruleEvidence 在“规则定义层 vs 命中层”结构不一致，审计难对齐 | 规则详情、Explain、审计 | 先加只读映射层（adapter）统一字段，不改检测逻辑 | `listMachineReviewRules.js`、`findingRuleMeta.js`、`normalizationSchema.js` |
| P1 | TERM 快速建规则未强绑定 elementId，引用关系可追踪性弱 | 审读快捷流程、规则回溯 | 快速创建规则时尽量回填 elementId（若存在） | `NewReviewPage.tsx`、`createMachineReviewRule.js` |
| P1 | `dimension` 同时承载元素风险维度与 finding 分类，语义混淆 | 元素管理、命中详情 | 文档与 UI 文案区分：`riskDimension`(元素) vs `findingCategory`(命中) | 元素页、finding 详情、DTO |
| P1 | COOCCUR 在元素侧存在，但命中主路径以 MATRIX 为主，用户认知错配 | 元素库、规则库 | 在 UI 增加“COOCCUR ≠ 规则生效”说明，链接规则库 MATRIX | `SensitiveCooccurrencePage.tsx`、`RuleList/Detail` |
| P2 | 审读后弹窗虽提示不立即生效，但发布步骤不是强引导 | 审读运营流程 | 在跳转规则库时附带 checklist（创建->READY->发布） | `NewReviewPage.tsx` |
| P2 | LIST 不参与元素引用，用户仍可能期待在元素页看到 list 关系 | 元素引用卡片 | 空态增加“LIST 请到清单管理”固定提示 | `ElementRuleReferencesCard.tsx` |
| P2 | decisionSummary 未持久化，历史审计依赖实时推导 | 审计一致性 | 审计接口返回 decision 推导版本号/算法版本 | `getMachineReviewFindingDetail.js`、`queryMachineReviewFindingsAudit.js` |
| P2 | Explain 中语言字段来源多级回退，不易定位真实来源 | 审读解释 | 显示 `languageSource`（hit/explain/evidence）只读提示 | `normalizationSchema.js`、`NewReviewPage.tsx` |

---

## 附：本次扫描覆盖的关键代码路径（索引）

- 规则聚合与状态：`application/use-cases/machineReview/listMachineReviewRules.js`
- 规则引用只读查询：`application/use-cases/machineReview/ruleReferences.js`
- 规则路由：`entrypoints/http/routes/machineReview.js`
- 命中归一化：`domain/machineReview/normalizationSchema.js`
- 命中规则证据：`domain/machineReview/findingRuleMeta.js`
- 扫描入库与 job/finding 哈希：`application/use-cases/machineReview/scanMachineReview.js`
- 发布 hash：`application/use-cases/machineReview/ruleDraftHelpers.js`、`publishMachineReviewRuleset.js`
- Finding 详情与 decisionSummary：`application/use-cases/machineReview/getMachineReviewFindingDetail.js`
- 审计 use-case：`application/use-cases/machineReview/queryMachineReviewFindingsAudit.js`
- 审读快速添加流程：`web/src/ui/pages/review-new/NewReviewPage.tsx`

