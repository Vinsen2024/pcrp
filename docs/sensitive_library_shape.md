# 敏感元素库（敏感词/主体/主题/清单）存储与字段

> 仅基于当前仓库代码，不做推测。

## TERM（敏感词）

### 存储位置（表/模型/文件）
- 租户库：`SensitiveLibraryTerm`（Prisma model）
- 平台库：`PlatformSensitiveLibraryTerm`（Prisma model）
- 旧版/演示词库：`SensitiveTerm`（Prisma model）

**关键片段**
```prisma
// services/audit-core/server/prisma/schema.prisma:L172-L195
model SensitiveTerm {
  id        Int      @id @default(autoincrement())
  term      String
  category  String
  version   String?
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

// services/audit-core/server/prisma/schema.prisma:L185-L195
model SensitiveLibraryTerm {
  id        Int      @id @default(autoincrement())
  tenantId  Int
  term      String
  language  String?  @default("EN")
  category  String
  level     String
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

// services/audit-core/server/prisma/schema.prisma:L239-L247
model PlatformSensitiveLibraryTerm {
  id        Int      @id @default(autoincrement())
  term      String
  language  String?  @default("EN")
  category  String
  level     String
  enabled   Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
```

### 字段清单（至少：元素值/分类/level/id/版本）
- `SensitiveLibraryTerm`：`id`, `tenantId`, `term`, `category`, `level`, `language`, `enabled`, `createdAt`, `updatedAt`
- `PlatformSensitiveLibraryTerm`：`id`, `term`, `category`, `level`, `language`, `enabled`, `createdAt`, `updatedAt`
- `SensitiveTerm`：`id`, `term`, `category`, `version`, `enabled`, `createdAt`, `updatedAt`

### 写入入口（API + handler）
- 租户库（admin）：
  - `POST /api/admin/sensitive/terms` → `services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveTermsLibraryPage.tsx`（前端调用）
  - 后端路由：`POST /api/admin/sensitive/terms` → `services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js`
- 平台库（ops）：
  - `POST /api/ops/risk-factors/terms` → `services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js`
- 旧版词库：
  - `POST /api/sensitive-terms` → `services/audit-core/src/entrypoints/http/routes/sensitiveTerms.js`

**后端路由片段**
```js
// services/audit-core/src/entrypoints/http/routes/sensitiveTerms.js:L1-L21
router.post("/", async (req, res) => {
  const deps = req.deps;
  const payload = await createSensitiveTerm({ deps, req });
  if (payload?.error) return res.status(payload.status).json({ error: payload.error });
  return res.json(payload);
});
```

### 前端入口（页面/组件）
- 租户库页面：`services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveTermsLibraryPage.tsx`
  - 调用 `/api/admin/sensitive/terms` 进行新增/编辑。

**前端调用片段**
```ts
// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveTermsLibraryPage.tsx:L54-L65
const resp = await apiGet<TermsResponse>(`/api/admin/sensitive/terms?${params.toString()}`)

// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveTermsLibraryPage.tsx:L112-L119
const payload = { term: form.term.trim(), language: form.language, category: form.category, level: form.level, enabled: form.enabled }
```

---

## ENTITY（敏感主体）

### 存储位置（表/模型/文件）
- 租户库：`SensitiveEntity`
- 平台库：`PlatformSensitiveEntity`

**关键片段**
```prisma
// services/audit-core/server/prisma/schema.prisma:L289-L301
model PlatformSensitiveEntity {
  id         Int      @id @default(autoincrement())
  type       String   // CONTRIBUTOR | PUBLISHER
  name       String
  aliasesJson String? // JSON array string for SQLite
  level      String   // HIGH | MEDIUM | LOW
  enabled    Boolean  @default(true)
  createdBy  Int?
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
}

// services/audit-core/server/prisma/schema.prisma:L350-L359
model SensitiveEntity {
  id         Int      @id @default(autoincrement())
  tenantId   Int
  type       String   // CONTRIBUTOR | PUBLISHER
  name       String
  aliasesJson String? // JSON array string for SQLite
  level      String   // HIGH | MEDIUM | LOW
  enabled    Boolean  @default(true)
  createdBy  Int?
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
}
```

### 字段清单
- `SensitiveEntity`：`id`, `tenantId`, `type`, `name`, `aliasesJson`, `level`, `enabled`, `createdBy`, `createdAt`, `updatedAt`
- `PlatformSensitiveEntity`：`id`, `type`, `name`, `aliasesJson`, `level`, `enabled`, `createdBy`, `createdAt`, `updatedAt`

### 写入入口（API + handler）
- 租户库（admin）：
  - `POST /api/admin/sensitive/entities` → `services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js`
  - `PUT /api/admin/sensitive/entities/:id` → 同上
- 平台库（ops）：
  - `POST /api/ops/risk-factors/entities` → `services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js`
  - `PUT /api/ops/risk-factors/entities/:id` → 同上

**后端路由片段**
```js
// services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:L298-L321
router.post("/entities", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const type = normalizeEntityType(req.body?.type);
  const name = String(req.body?.name || "").trim();
  const level = normalizeLevel(req.body?.level);
  if (!type || !name || !level) {
    return res.status(400).json({ ok: false, message: "type/name/level are required" });
  }
  const created = await deps.sensitiveEntityRepo.createEntity({
    tenantId,
    createdBy: req.user?.id ?? null,
    data: { type, name, aliases: parseAliasesText(req.body?.aliasesText), level, enabled: req.body?.enabled !== false },
  });
  return res.json({ ok: true, item: created });
});
```

### 前端入口（页面/组件）
- 租户库页面：`services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveEntitiesPage.tsx`
  - 调用 `/api/admin/sensitive/entities` 新增/编辑。

**前端调用片段**
```ts
// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveEntitiesPage.tsx:L75-L85
const resp = await apiGet<EntitiesResponse>(`/api/admin/sensitive/entities?${params.toString()}`)

// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveEntitiesPage.tsx:L137-L159
const payload = { type: editingId ? form.type : activeType, name, aliasesText: joinAliases(splitAliases(form.aliasesText)), level: form.level, enabled: form.enabled }
await apiPost('/api/admin/sensitive/entities', payload)
```

---

## THEME（敏感主题）

### 存储位置（表/模型/文件）
- 租户库：`SensitiveTheme`
- 平台库：`PlatformSensitiveTheme`

**关键片段**
```prisma
// services/audit-core/server/prisma/schema.prisma:L304-L314
model PlatformSensitiveTheme {
  id          Int      @id @default(autoincrement())
  code        String
  name        String
  description String?
  level       String   // HIGH | MEDIUM | LOW
  enabled     Boolean  @default(true)
  createdBy   Int?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

// services/audit-core/server/prisma/schema.prisma:L366-L376
model SensitiveTheme {
  id          Int      @id @default(autoincrement())
  tenantId    Int
  code        String
  name        String
  description String?
  level       String   // HIGH | MEDIUM | LOW
  enabled     Boolean  @default(true)
  createdBy   Int?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

### 字段清单
- `SensitiveTheme`：`id`, `tenantId`, `code`, `name`, `description`, `level`, `enabled`, `createdBy`, `createdAt`, `updatedAt`
- `PlatformSensitiveTheme`：`id`, `code`, `name`, `description`, `level`, `enabled`, `createdBy`, `createdAt`, `updatedAt`

### 写入入口（API + handler）
- 租户库（admin）：
  - `POST /api/admin/sensitive/themes` → `services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js`
  - `PUT /api/admin/sensitive/themes/:id` → 同上
- 平台库（ops）：
  - `POST /api/ops/risk-factors/themes` → `services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js`
  - `PUT /api/ops/risk-factors/themes/:id` → 同上

**后端路由片段**
```js
// services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:L391-L414
router.post("/themes", async (req, res) => {
  const deps = req.deps;
  const tenantId = requireTenantId(req, res);
  if (tenantId == null) return null;
  const code = String(req.body?.code || "").trim();
  const name = String(req.body?.name || "").trim();
  const level = normalizeLevel(req.body?.level);
  if (!code || !name || !level) {
    return res.status(400).json({ ok: false, message: "code/name/level are required" });
  }
  const created = await deps.sensitiveThemeRepo.createTheme({
    tenantId,
    createdBy: req.user?.id ?? null,
    data: { code, name, description: req.body?.description ?? null, level, enabled: req.body?.enabled !== false },
  });
  return res.json({ ok: true, item: created });
});
```

### 前端入口（页面/组件）
- 租户库页面：`services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveThemesPage.tsx`
  - 调用 `/api/admin/sensitive/themes` 新增/编辑。

**前端调用片段**
```ts
// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveThemesPage.tsx:L58-L66
const resp = await apiGet<ThemesResponse>(`/api/admin/sensitive/themes?${params.toString()}`)

// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveThemesPage.tsx:L112-L133
const payload = { code: form.code.trim(), name: form.name.trim(), description: form.description.trim(), level: form.level, enabled: form.enabled }
await apiPost('/api/admin/sensitive/themes', payload)
```

---

## LIST（清单 / 黑白名单）

### 存储位置（表/模型/文件）
- 租户库：`SensitiveListGroup` / `SensitiveListItem`
- 平台库：`PlatformSensitiveListGroup` / `PlatformSensitiveListItem`
- 发布快照：`SensitiveLibraryRelease.listsJson` / `PlatformSensitiveLibraryRelease.listsJson`

**关键片段**
```prisma
// services/audit-core/server/prisma/schema.prisma:L382-L405
model SensitiveListGroup {
  id        Int      @id @default(autoincrement())
  tenantId  Int
  name      String
  listType  String
  enabled   Boolean  @default(true)
  createdBy Int
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model SensitiveListItem {
  id         Int      @id @default(autoincrement())
  tenantId   Int
  groupId    Int
  matchType  String   @default("ISBN")
  matchValue String
  reason     String?
  enabled    Boolean  @default(true)
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
}
```

### 字段清单
- `SensitiveListGroup`：`id`, `tenantId`, `name`, `listType`, `enabled`, `createdBy`, `createdAt`, `updatedAt`
- `SensitiveListItem`：`id`, `tenantId`, `groupId`, `matchType`, `matchValue`, `reason`, `enabled`, `createdAt`, `updatedAt`
- `PlatformSensitiveListGroup`：`id`, `name`, `listType`, `enabled`, `createdBy`, `createdAt`, `updatedAt`
- `PlatformSensitiveListItem`：`id`, `groupId`, `matchType`, `matchValue`, `reason`, `enabled`, `createdAt`, `updatedAt`

### 写入入口（API + handler）
- 租户库（admin）：
  - `POST /api/admin/sensitive/lists/groups` → `services/audit-core/src/entrypoints/http/routes/adminSensitiveLists.js`
  - `POST /api/admin/sensitive/lists/items` → `services/audit-core/src/entrypoints/http/routes/adminSensitiveLists.js`
  - `POST /api/admin/sensitive/lists/items/batch` → 同上
- 平台库（ops）：
  - `POST /api/ops/risk-factors/lists/groups` → `services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js`
  - `POST /api/ops/risk-factors/lists/items` → 同上
  - `POST /api/ops/risk-factors/lists/items/batch` → 同上

**后端路由片段**
```js
// services/audit-core/src/entrypoints/http/routes/adminSensitiveLists.js:L62-L103
router.post("/groups", async (req, res) => {
  const tenantId = ensureTenantOrRespond(req, res);
  if (tenantId == null) return;
  const deps = req.deps;
  const name = String(req.body?.name || "").trim();
  const listType = normalizeListType(req.body?.listType);
  if (!name || !listType) {
    return res.status(400).json({ ok: false, message: "name and listType are required" });
  }
  const created = await deps.sensitiveListRepo.createGroup({
    tenantId,
    data: { name, listType, enabled: req.body?.enabled !== false, createdBy: req.user.id },
  });
  return res.json({ ok: true, item: created });
});
```

### 前端入口（页面/组件）
- 租户库页面：
  - 分组：`services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveListGroupsPage.tsx`
  - 条目：`services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveListItemsPage.tsx`
- 平台库页面（ops）：
  - 分组：`services/audit-core/web/src/ui/pages/ops-risk-factors/OpsRiskListGroupsPage.tsx`
  - 条目：`services/audit-core/web/src/ui/pages/ops-risk-factors/OpsRiskListItemsPage.tsx`

**前端调用片段（租户分组）**
```ts
// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveListGroupsPage.tsx:L41-L53
const resp = await apiGet<GroupsResponse>(`/api/admin/sensitive/lists/groups?${params.toString()}`)

// services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveListGroupsPage.tsx:L86-L106
await apiPost('/api/admin/sensitive/lists/groups', { name: form.name.trim(), listType: form.listType, enabled: form.enabled })
```

---

## 未找到 / 最接近命中
- 词库的 SQL/YAML 文件路径：未找到（已搜索关键词：dictionary/vocab/lexicon）。
