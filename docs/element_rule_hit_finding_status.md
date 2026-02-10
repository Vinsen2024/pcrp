# element / rule / hit / finding 现状扫描与最小改动方案

> 范围说明：本文件是“现状扫描 + 共识映射 + 最小改动方案”，仅做概念与边界收敛，不改现有匹配逻辑。

---

## 1) 现状地图（Where）

### 1.1 Element（敏感元素库）

| 元素类别 | 主要来源模块 | 现有结构（概念） | alias/variant/lang/multi 现状 | 代码位置（文件 + 函数） |
|---|---|---|---|---|
| TERM | 敏感库快照 + 词法扫描 | `term`, `language`, `dimension`, `reasonCode`, `level` | `lang`: 有（`language`）；`variant`: 通过匹配器支持（非元素字段）；`alias`: 无显式字段；`multi`: 词/短语均可（字符串） | `sensitiveLibrarySnapshot.js / normalizeTerm, resolveSensitiveLibrarySnapshot`；`rules.js / buildVariantRegex` |
| COOCCUR 元素对 | 敏感库快照 | `anchor`, `companions[]`, `slop`, `level` | `multi`: 有（anchor+companions 组合）；`alias/variant/lang`: 无专门字段 | `sensitiveLibrarySnapshot.js / normalizeCooccurrence, resolveSensitiveLibrarySnapshot` |
| LIST | 敏感库快照 + 元数据检测 | `groups[]`, `items[]`（groupId/itemId/listType/matchValue） | `multi`: 通过 group+item 组织；`alias/variant/lang`: 无专门字段 | `sensitiveLibrarySnapshot.js / resolveSensitiveLibrarySnapshot`；`detectListByIsbn.js / detectListByIsbn` |
| ENTITY | 敏感库快照 + 元数据检测 | `id`, `type`, `name`, `aliases[]`, `dimension`, `reasonCode` | `alias`: 有（`aliases`）；`lang/variant`: 无专门字段；`multi`: 名称可为短语 | `sensitiveLibrarySnapshot.js / normalizeEntity`；`detectEntitiesFromMetadata.js / buildAliasIndex, detectEntitiesFromMetadata` |
| THEME | 敏感库快照 + 元数据检测 | `id`, `code`, `name`, `dimension`, `reasonCode` | `alias`: 无专门字段；`lang/variant`: 无专门字段；`multi`: 名称可为短语 | `sensitiveLibrarySnapshot.js / normalizeTheme`；`detectThemesFromMetadata.js / detectThemesFromMetadata` |
| MATRIX 规则输入元素 | 用户/平台矩阵组 | `anchors[]`, `contexts[]`, `rule(slop, enabled)` | `multi`: 天然多元素；`alias/variant/lang`: 无专门字段 | `helpers.js / resolveMatrixRules`；`rules.js / buildMatrixPatterns` |

补充：数据模型层（DB）对应元素对象主要为 `SensitiveLibraryTerm/SensitiveLibraryCooccurrence/SensitiveEntity/SensitiveTheme/SensitiveListGroup/SensitiveListItem`。代码位置：`server/prisma/schema.prisma` 对应 model 定义。

### 1.2 Rule（过滤规则）

| ruleType | 来自哪里 | 当前承载方式 | 代码位置（文件 + 函数） |
|---|---|---|---|
| TERM | 词法命中（单元素） | `scanCore` 产生 `SCAN_HIT_TYPE.SINGLE`，后续 `deriveRuleMetaFromHit` 映射为 `TERM` | `scanCore.js / scanSingleTerms`；`findingRuleMeta.js / deriveRuleMetaFromHit` |
| LIST | 名单命中（ISBN） | `detectListByIsbn` -> `buildListSignalHits` 构造成 `LIST_SIGNAL` + `explain.ruleType="LIST"`，后续映射为 `LIST` | `scanMachineReview.js / buildListSignalHits`；`scanPlatformMachineReview.js / buildListSignalHits`；`findingRuleMeta.js / deriveRuleMetaFromHit` |
| MATRIX | 矩阵组（anchors+contexts+slop） | `scanCore` 在矩阵模式命中 `COMPOSITE`，`explain.ruleId=groupId` | `scanCore.js / scanMatrixPatterns, scanPlatformMatrix`；`helpers.js / resolveMatrixRules` |
| ENTITY | 元数据实体检测 | detector 直接输出 `type="ENTITY"` + explain | `detectEntitiesFromMetadata.js / detectEntitiesFromMetadata` |
| THEME | 元数据主题检测 | detector 直接输出 `type="THEME"` + explain | `detectThemesFromMetadata.js / detectThemesFromMetadata` |

### 1.3 Hit（证据/命中）
- 当前**有显式 Hit 对象**，由 `scanCore` 写入 `scanResult.hits[]`，并在 metadata/list detector 中拼装同形态对象。
- 当前承担 Hit 职责的关键字段：
  - 基础命中：`type`, `termMain`, `termCompanions`, `level`
  - 定位证据：`span`, `snippet`, `location(source/field/chapter/page/paragraph/segmentIndex/value)`
  - 解释证据：`explain(ruleId/ruleName/ruleType/evidence/highlights/slop/matchedBy...)`
  - 标准化证据：`normalizationJson`（在 finding 侧由 `buildNormalizationJsonFromHit` 生成，含 `matchSource/matchedText/canonical/rule/...`）
- 代码位置：
  - `scanCore.js / createBaseHit, scanSingleTerms, scanCooccurrences, scanMatrixPatterns, scanPlatformMatrix`
  - `detectEntitiesFromMetadata.js / createHit`
  - `detectThemesFromMetadata.js / createHit`
  - `scanMachineReview.js / buildListSignalHits`
  - `normalizationSchema.js / buildNormalizationJsonFromHit`

### 1.4 Finding（判定结果）

四条链路（创建与落库）：
1. 本地 run：`runMachineReview.js / runMachineReview -> toFindingFromHit -> machineReviewFindingWriteRepo.createManyFindings`
2. 本地 scan：`scanMachineReview.js / scanMachineReview -> toFindingFromHit -> machineReviewFindingWriteRepo.createManyFindings`
3. 平台 run：`runPlatformMachineReview.js / runPlatformMachineReview -> toFindingFromPlatformHit -> machineReviewFindingRepo.createMany`
4. 平台 scan：`scanPlatformMachineReview.js / scanPlatformMachineReview -> toFindingFromPlatformHit -> machineReviewFindingRepo.createMany`

字段归属（当前）：
- 判定层（Finding）：`ruleId`, `ruleType`, `rulesetHash`, `jobId`, `taskId`, `dimension`
- 证据层混入 Finding（历史形成）：`context`, `chapter/page/paragraph`, `offsetStart/offsetEnd`, `normalizationJson`, `term/variant`
- Job 追溯锚点：`effectiveAt`, `rulesetHash`（`MachineReviewJob`）
- 代码位置：
  - `runMachineReview.js / toFindingFromHit`
  - `scanMachineReview.js / toFindingFromHit`
  - `runPlatformMachineReview.js / toFindingFromPlatformHit`
  - `scanPlatformMachineReview.js / toFindingFromPlatformHit`
  - `getMachineReviewFindingDetail.js / getMachineReviewFindingDetail`

---

## 2) 共识对照（Diff）

| 共识项 | 结论 | 说明 | 代码位置（文件 + 函数） |
|---|---|---|---|
| Element 管 alias/variant/同义/多语；词条可为单词或短语 | **部分符合** | ENTITY 有 alias；TERM 有 `language`；VARIANT 主要在匹配层（regex/companions）而非元素层；同义未见统一元素字段；词条可自然承载词/短语 | `sensitiveLibrarySnapshot.js / normalizeTerm, normalizeEntity`；`rules.js / buildVariantRegex`；`normalizationSchema.js / normalizeMatchSource` |
| 规则只依赖“元素是否命中”，不依赖命中细节（细节留 Hit） | **部分符合** | 规则判定主要由 hit 存在触发；但当前 Finding 仍承载较多证据字段（offset/context/normalizationJson） | 判定：`runMachineReview.js / runMachineReview`、`scanMachineReview.js / scanMachineReview`；证据混入：`toFindingFromHit`, `toFindingFromPlatformHit` |
| LIST 不应被视为规则逻辑，更像 Element Group/元素来源 | **不符合（按当前实现）** | LIST 目前被映射为 `ruleType="LIST"` 且产出 `ruleId=list:*`，在判定层被当作规则类型 | `scanMachineReview.js / buildListSignalHits`；`scanPlatformMachineReview.js / buildListSignalHits`；`findingRuleMeta.js / deriveRuleMetaFromHit` |
| MATRIX 是多元素规则实例；共现是关系，距离/顺序是条件（可组合） | **部分符合** | 已有 anchors+contexts+slop，体现“关系+距离条件”；但结构上未显式分层为 relation/conditions，顺序条件未单独建模 | `helpers.js / resolveMatrixRules`；`rules.js / buildMatrixPatterns`；`scanCore.js / scanMatrixPatterns, scanCooccurrences` |
| 同一 job 下 finding.rulesetHash 必须等于 job.rulesetHash（已有一致性保障） | **符合** | 写入前有一致性断言；job 有 hash 时，finding 不一致会报错拒绝写入；历史空值允许 | `assertRulesetHashConsistency.js / assertFindingsRulesetHashConsistency`；四链路调用见 `runMachineReview.js`, `scanMachineReview.js`, `runPlatformMachineReview.js`, `scanPlatformMachineReview.js` |

---

## 3) 字段归属表（Table）

| 现有字段/对象 | 当前归属（Element/Rule/Hit/Finding/Other） | 建议归属（按新共识） | 是否需要改动（Y/N） |
|---|---|---|---|
| `scanResult.hits[]`（含 `type/termMain/span/snippet/location/explain`） | Hit | Hit | N |
| `explain` | Hit（解释证据） | Hit（解释证据，建议结构分层） | Y |
| `normalizationJson` | Finding（存储于 finding） | Hit 证据补充（Finding 仅引用/透传） | Y |
| `ruleId` / `ruleType` | Finding（判定） | Finding（判定） | N |
| `rulesetHash`（job） | Finding 上下文锚点（Job） | Finding 上下文锚点（Job） | N |
| `rulesetHash`（finding） | Finding（冗余锚点） | Finding（冗余锚点） | N |
| `effectiveAt`（job） | Finding 上下文锚点（Job） | Finding 上下文锚点（Job） | N |
| `context`（finding） | Finding（实为证据容器） | Hit 证据（Finding 仅保留引用） | Y |
| `offsetStart/offsetEnd/chapter/page/paragraph` | Finding（实为证据定位） | Hit（定位证据） | Y |
| LIST 的 `groupId/itemId/listType` 语义 | Rule + Hit 混用 | Element Group / Element Source（优先放证据解释层） | Y |

---

## 4) 最小改动方案（Plan，不改匹配逻辑）

### 4.1 LIST 职责收敛：从“ruleType”向“元素组/元素来源”收敛
> 不改 DB、不改命中算法，先做概念和承载收敛。

最小改动建议：
1. 概念层：在文档与注释中把 LIST 定义为“元素组来源命中（element source hit）”。
2. 字段层：保持 `ruleType=LIST` 兼容，但在 `explain`/`normalizationJson` 增加稳定子结构（如 `elementSource: { kind: "LIST", groupId, itemId, listType }`）作为主解释入口。
3. 接口层：详情接口维持现有字段，增加（或统一）解释字段优先读取路径，不改列表 payload。

对应代码接触点（仅注释/结构承载）：
- `scanMachineReview.js / buildListSignalHits`
- `scanPlatformMachineReview.js / buildListSignalHits`
- `findingRuleMeta.js / deriveRuleMetaFromHit`
- `normalizationSchema.js / buildNormalizationJsonFromHit`

### 4.2 MATRIX 分层标注（elements / relation / conditions）
> 仍可共存于同一个 JSON，不改匹配逻辑。

建议在 `explain.evidence`（或 `normalizationJson.rule/evidence`）形成统一结构：
- `elements`: `{ anchors: [...], contexts: [...] }`
- `relation`: `{ type: "CO_OCCURRENCE" }`
- `conditions`: `{ slop, order: "ANY", window: sourceScope }`

说明：
- 当前 `scanMatrixPatterns` / `scanCooccurrences` 已有 anchor/context/slop/gap 事实，可直接映射，不改变算法。

对应代码接触点：
- `scanCore.js / scanMatrixPatterns, scanCooccurrences, scanPlatformMatrix`
- `scanMachineReview.js / toFindingFromHit`
- `scanPlatformMachineReview.js / toFindingFromPlatformHit`

### 4.3 Hit 与 Finding 边界收敛

建议边界：
- Hit（证据层）应承载：`span/snippet/location/explain/normalization/matchedBy/matchSource`
- Finding（判定层）应承载：`ruleId/ruleType/rulesetHash/effectiveAt/jobId/taskId/decision-dimension`

在现有数据中的承载（最小改动）：
- 保持当前 finding 字段不删；
- 在 `normalizationJson`（或 `context`）下增加 `hit` 概念子对象作为标准化证据承载入口，逐步把证据解释读取统一到该对象；
- `Finding` 继续只作为判定+追溯锚点，证据字段视为“兼容层”。

“Hit 结构（概念 JSON）”建议：
```json
{
  "element": { "id": "...", "kind": "TERM|ENTITY|THEME|LIST_ITEM|..." },
  "locator": { "sourceScope": "SENTENCE|PARAGRAPH|WINDOW", "span": {"start": 0, "end": 0}, "snippet": "..." },
  "match": { "surfaceKind": "WORD|PHRASE", "matchKind": "EXACT|NORMALIZED|ALIAS|VARIANT|SYNONYM" },
  "ruleContext": { "ruleId": "...", "ruleType": "...", "evidence": {} }
}
```

对应代码接触点：
- `normalizationSchema.js / buildNormalizationJsonFromHit`
- `runMachineReview.js / toFindingFromHit`
- `scanMachineReview.js / toFindingFromHit`
- `runPlatformMachineReview.js / toFindingFromPlatformHit`
- `scanPlatformMachineReview.js / toFindingFromPlatformHit`

### 4.4 兼容未来升级（仅占位，不实现向量/LLM）

在 Hit 概念子结构预留：
- `evidenceKind`: `LEXICAL | VECTOR | LLM`
- `locatorLevel`: `SPAN | SENTENCE | PARAGRAPH | SECTION`

边界声明：
- 现有规则仍只依赖“命中事件是否存在”；
- 分数/阈值能力属于未来新规则能力，单独建模，不改现有语义。

对应代码接触点：
- 文档层：`docs/hit_finding_concept_model.md`
- 证据结构入口：`normalizationSchema.js / buildNormalizationJsonFromHit`

---

## 5) 验收 checklist（No deploy）

### 5.1 代码评审检查点（文件/函数）
1. 敏感元素与快照来源
   - `machineReview/sensitiveLibrarySnapshot.js / resolveSensitiveLibrarySnapshot`
   - `machineReview/helpers.js / resolveMatrixRules`
2. Hit 生成与证据字段
   - `domain/machineReview/scanCore.js / createBaseHit, scanSingleTerms, scanCooccurrences, scanMatrixPatterns, scanPlatformMatrix`
   - `detectors/detectEntitiesFromMetadata.js / createHit`
   - `detectors/detectThemesFromMetadata.js / createHit`
   - `use-cases/*/buildListSignalHits`
3. Finding 组装边界
   - `runMachineReview.js / toFindingFromHit`
   - `scanMachineReview.js / toFindingFromHit`
   - `runPlatformMachineReview.js / toFindingFromPlatformHit`
   - `scanPlatformMachineReview.js / toFindingFromPlatformHit`
4. 追溯锚点与一致性
   - `domain/machineReview/rulesetHash.js / computeRulesetHash`
   - `domain/machineReview/assertRulesetHashConsistency.js / assertFindingsRulesetHashConsistency`
   - 四条链路中的一致性调用点（createMany 前）
5. 详情接口承载
   - `getMachineReviewFindingDetail.js / getMachineReviewFindingDetail`

### 5.2 单测要补/要保持（边界与归属）
保持现有：
- `rulesetHash.test.js`：同规则同 hash、规则变化 hash 变化。
- `findingRuleMeta.test.js`：TERM/LIST/MATRIX 的 `ruleId/ruleType` 基本映射。
- `machineReviewRulesetTraceability.test.js`：job 与 finding 的 rulesetHash 一致性、详情字段返回。

建议补充（不做端到端）：
1. Hit/Finding 边界回归
   - `buildNormalizationJsonFromHit` 中新增（或约定）Hit 子结构后，断言仅证据字段进入该子结构，不影响判定字段。
2. LIST 语义收敛回归
   - 断言 LIST 命中在解释层含 `elementSource`（group/item/listType），并保持 `ruleType=LIST` 兼容。
3. MATRIX 结构化解释回归
   - 断言 explain/normalization 中存在 `elements/relation/conditions` 三段式结构（不改变命中结果）。

