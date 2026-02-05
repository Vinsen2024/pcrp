# 机审命中与 evidence 组装链路

## 1) term/entity/theme 命中使用的 repo 查询函数（函数名、文件路径、调用处）

### A. 扫描运行时读取（命中直接使用的快照）

- `sensitiveLibraryRepo.findActivePublishedRelease({ tenantId })`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/sensitiveLibraryRepo.prisma.js:514-522`
  - 调用处：`services/audit-core/src/application/use-cases/machineReview/sensitiveLibrarySnapshot.js:60-63`
  - 说明：读取 `SensitiveLibraryRelease` 当前生效发布版本（其中包含 `terms/entities/themes` 的 JSON 快照）。

- `platformSensitiveLibraryRepo.findActivePublishedRelease()`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveLibraryRepo.prisma.js:444-451`
  - 调用处：`services/audit-core/src/application/use-cases/platformMachineReview/platformSensitiveLibrarySnapshot.js:60-63`
  - 说明：平台侧同理，从 `PlatformSensitiveLibraryRelease` 读取发布快照。

> 结论：**扫描阶段并不直接查 `SensitiveLibraryTerm/SensitiveEntity/SensitiveTheme` 表来命中**，而是查 release 表并反序列化快照。

### B. 快照生成时（把库表写入 release）

- `sensitiveLibraryRepo.getEnabledTermsSnapshot({ tenantId })`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/sensitiveLibraryRepo.prisma.js:819-825`
  - 调用：`services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:81-89`
- `sensitiveEntityRepo.getEnabledSnapshot({ tenantId })`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/sensitiveEntityRepo.prisma.js:181-195`
  - 调用：`services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:81-89`
- `sensitiveThemeRepo.getEnabledSnapshot({ tenantId })`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/sensitiveThemeRepo.prisma.js:133-146`
  - 调用：`services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:81-89`

- `platformSensitiveLibraryRepo.getEnabledTermsSnapshot()`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveLibraryRepo.prisma.js:741-744`
  - 调用：`services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js:72-80`
- `platformSensitiveEntityRepo.getEnabledSnapshot()`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveEntityRepo.prisma.js:180-194`
  - 调用：`services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js:72-80`
- `platformSensitiveThemeRepo.getEnabledSnapshot()`
  - 文件：`services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveThemeRepo.prisma.js:132-145`
  - 调用：`services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js:72-80`

---

## 2) hit.explain.evidence 的构造位置（文件路径+行号+<=60行代码片段）

### 2.1 term 命中 evidence 构造（scanCore）

文件：`services/audit-core/src/domain/machineReview/scanCore.js:118-151`

```js
compiledTerms.forEach((item) => {
  item.regex.lastIndex = 0;
  let match = item.regex.exec(text);
  while (match) {
    const matchText = match[0];
    const snippet = buildContext(text, match.index, matchText.length);
    const explain = {
      evidence: {
        kind: "VARIANT_REGEX",
        category: item.category,
        matchedText: matchText,
      },
      segmentIndex: segment.segmentIndex,
    };
    const hit = createBaseHit({
      type: SCAN_HIT_TYPE.SINGLE,
      termMain: item.term,
      span: { start: match.index, end: match.index + matchText.length },
      snippet,
      explain,
      location: {
        source: segment.source,
        field: segment.field,
        chapter: segment.chapter,
        page: segment.page,
        paragraph: segment.paragraph,
      },
    });
    hit.level = item.level;
    if (matchText.toLowerCase() !== String(item.term).toLowerCase()) {
      hit.termCompanions = [matchText];
    }
    pushHit(result, hit);
    match = item.regex.exec(text);
  }
});
```

### 2.2 entity/theme 命中 explain 构造（metadata detector）

entity 文件：`services/audit-core/src/domain/machineReview/detectors/detectEntitiesFromMetadata.js:32-60`

```js
function createExplain({ entity, matchedBy, configVersion }) {
  return {
    source: "METADATA",
    matchedBy,
    ruleId: `ENTITY_${entity.id}`,
    ruleType: "ENTITY",
    entityType: entity.type,
    configVersion: configVersion ?? null,
  };
}

function createHit({ entity, field, matchedBy, matchedValue, configVersion }) {
  return {
    type: "ENTITY",
    field,
    level: entity.level,
    category: entity.type,
    termMain: entity.name,
    termCompanions: [],
    location: { source: "METADATA", field, chapter: null, page: null, paragraph: null, value: matchedValue },
    explain: createExplain({ entity, matchedBy, configVersion }),
  };
}
```

theme 文件：`services/audit-core/src/domain/machineReview/detectors/detectThemesFromMetadata.js:19-36`

```js
function createHit({ theme, field, matchedBy, matchedValue, configVersion }) {
  return {
    type: "THEME",
    field,
    level: theme.level,
    category: "THEME",
    termMain: theme.name,
    termCompanions: [],
    location: {
      source: "METADATA",
      field,
      chapter: null,
      page: null,
      paragraph: null,
      value: matchedValue,
    },
    explain: createExplain({ theme, matchedBy, configVersion }),
  };
}
```

### 2.3 finding 写库时读取 explain.evidence.category

文件：`services/audit-core/src/application/use-cases/machineReview/scanMachineReview.js:97-133`

```js
function toFindingFromHit({ hit, jobId, taskId, useMatrix }) {
  // ...
  const categoryFromExplain = useMatrix
    ? hit?.explain?.ruleName
    : hit?.explain?.evidence?.category;

  return {
    jobId,
    taskId,
    source,
    field,
    category: String(categoryFromExplain || "SENSITIVE"),
    term: String(hit?.termMain || ""),
    variant,
    context,
    chapter,
    page,
    paragraph,
    offsetStart: spanStart,
    offsetEnd: spanEnd,
  };
}
```

---

## 3) evidence.category 目前取自哪里

- **term（单一词）命中**：`scanCore.scanSingleTerms` 中 `item.category`，即规则快照里的 term.category（其源头是敏感词库表字段 `category` 经发布快照进入扫描）。
  - 代码：`scanCore.js:107-110, 125-129`
- **matrix 模式**：`toFindingFromHit` 不读 `evidence.category`，而用 `hit.explain.ruleName` 作为 finding.category。
  - 代码：`scanMachineReview.js:123-125`
- **entity/theme metadata 命中**：detector 生成的 hit 并没有 `explain.evidence`，`toFindingFromHit` 取不到 `hit.explain.evidence.category`，最终回落到默认值 `"SENSITIVE"`（尽管 hit 自身有 `hit.category` 字段）。
  - 代码：`scanMachineReview.js:123-133` + detector 的 `createHit`。

---

## 最短调用链（scan -> match -> buildHit -> explain/evidence）

### term
1. `scanMachineReview()` 调 `scanCore(...)`：`services/audit-core/src/application/use-cases/machineReview/scanMachineReview.js:511-517`
2. `scanCore()` -> `scanSingleTerms(...)`：`services/audit-core/src/domain/machineReview/scanCore.js:105-155`
3. `scanSingleTerms` 内组装 `hit.explain.evidence`（含 `category`）：`scanCore.js:124-131`
4. `toFindingFromHit()` 读取 `hit.explain.evidence.category`：`scanMachineReview.js:123-133`

### entity/theme
1. `scanMachineReview()` -> `buildMetadataHits(...)`：`scanMachineReview.js:358-361, 488-490`
2. `detectEntitiesFromMetadata` / `detectThemesFromMetadata` 执行匹配并 `createHit`：
   - entity：`detectEntitiesFromMetadata.js:63-90`
   - theme：`detectThemesFromMetadata.js:51-72`
3. `createHit` 仅赋 `explain`（无 `explain.evidence.category`）：
   - entity：`detectEntitiesFromMetadata.js:32-60`
   - theme：`detectThemesFromMetadata.js:19-36`
4. `toFindingFromHit()` 因拿不到 `explain.evidence.category`，回落 `category = "SENSITIVE"`：`scanMachineReview.js:123-133`
