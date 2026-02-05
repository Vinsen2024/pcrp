# dimension/reasonCode 改造汇总

## 修改文件列表
- `services/audit-core/server/prisma/schema.prisma`
- `services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js`
- `services/audit-core/src/entrypoints/http/routes/opsRiskFactorsLibrary.js`
- `services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveEntityRepo.prisma.js`
- `services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveLibraryRepo.prisma.js`
- `services/audit-core/src/infrastructure/persistence/prisma/platformSensitiveThemeRepo.prisma.js`
- `services/audit-core/src/infrastructure/persistence/prisma/sensitiveEntityRepo.prisma.js`
- `services/audit-core/src/infrastructure/persistence/prisma/sensitiveLibraryRepo.prisma.js`
- `services/audit-core/src/infrastructure/persistence/prisma/sensitiveThemeRepo.prisma.js`
- `services/audit-core/web/src/types/dto.ts`
- `services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveEntitiesPage.tsx`
- `services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveTermsLibraryPage.tsx`
- `services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveThemesPage.tsx`
- `services/audit-core/web/src/ui/pages/admin-sensitive/riskDimensions.ts`
- `services/audit-core/web/src/ui/pages/ops-risk-factors/OpsRiskEntitiesPage.tsx`
- `services/audit-core/web/src/ui/pages/ops-risk-factors/OpsRiskTermsLibraryPage.tsx`
- `services/audit-core/web/src/ui/pages/ops-risk-factors/OpsRiskThemesPage.tsx`

## Prisma migration（生成步骤）
1. 进入仓库根目录。
2. 执行：
   ```bash
   npx prisma migrate dev --name add_dimension_reason --schema=services/audit-core/server/prisma/schema.prisma
   npx prisma migrate dev --name remove_dimension_default --schema=services/audit-core/server/prisma/schema.prisma
   ```
3. 如需部署到生产环境，使用：
   ```bash
   npx prisma migrate deploy --schema=services/audit-core/server/prisma/schema.prisma
   ```

## 关键 diff（每段 ≤40 行，含路径+行号）

### 1) Prisma 模型字段（TERM / ENTITY / THEME，dimension 改为必填无默认）
路径：`services/audit-core/server/prisma/schema.prisma:185-193, 358-366, 376-384`
```prisma
model SensitiveLibraryTerm {
  id        Int      @id @default(autoincrement())
  tenantId  Int
  term      String
  language  String?  @default("EN")
  category  String
  dimension String
  reasonCode String?
  level     String
}

model SensitiveEntity {
  id         Int      @id @default(autoincrement())
  tenantId   Int
  type       String
  name       String
  aliasesJson String?
  dimension String
  reasonCode String?
  level      String
}
```

### 2) 后端维度与解释码校验逻辑（Admin）
路径：`services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:43-90`
```js
const DIMENSION_OPTIONS = [
  "领导人", "主权", "政治", "历史", "宗教", "暴恐", "色情", "低俗", "性别",
];

const REASON_CODE_OPTIONS = {
  领导人: ["提及", "评价", "影射"],
  主权: ["独立分裂", "领土归属", "地图边界", "主权叙事"],
  政治: ["政体制度", "意识形态", "政治立场", "政治组织"],
  历史: ["重大事件", "叙事方式", "因果关系", "评价定性"],
};

function validateDimensionReason(dimension, reasonCode) {
  const normalizedDimension = String(dimension || "").trim();
  if (!normalizedDimension || !DIMENSION_OPTIONS.includes(normalizedDimension)) {
    return { ok: false, message: `dimension must be one of: ${DIMENSION_OPTIONS.join(" / ")}` };
  }
  const normalizedReason = reasonCode == null ? "" : String(reasonCode).trim();
  if (!normalizedReason) return { ok: true, dimension: normalizedDimension, reasonCode: null };
  if (normalizedReason === "通用") return { ok: true, dimension: normalizedDimension, reasonCode: "通用" };
  const allowed = REASON_CODE_OPTIONS[normalizedDimension] || [];
  if (!allowed.includes(normalizedReason)) {
    return { ok: false, message: `reasonCode must be one of: ${["通用", ...allowed].join(" / ")}` };
  }
  return { ok: true, dimension: normalizedDimension, reasonCode: normalizedReason };
}
```

### 3) 创建敏感词时写入新字段（Admin）
路径：`services/audit-core/src/entrypoints/http/routes/adminSensitiveLibrary.js:168-191`
```js
router.post("/terms", async (req, res) => {
  const term = String(req.body?.term || "").trim();
  const category = String(req.body?.category || "").trim();
  const level = normalizeLevel(req.body?.level);
  const dimensionCheck = validateDimensionReason(req.body?.dimension, req.body?.reasonCode);
  if (!term || !category || !level) {
    return res.status(400).json({ ok: false, message: "term/category/level are required" });
  }
  if (!dimensionCheck.ok) {
    return res.status(400).json({ ok: false, message: dimensionCheck.message });
  }
  const created = await deps.sensitiveLibraryRepo.createTerm({
    tenantId,
    data: {
      term,
      language: normalizeLanguage(req.body?.language),
      category,
      dimension: dimensionCheck.dimension,
      reasonCode: dimensionCheck.reasonCode,
      level,
    },
  });
});
```

### 4) 前端下拉选项与联动（Admin 词库页面）
路径：`services/audit-core/web/src/ui/pages/admin-sensitive/SensitiveTermsLibraryPage.tsx:245-263`
```tsx
<select
  value={form.dimension}
  onChange={(e) => setForm((prev) => ({ ...prev, dimension: e.target.value, reasonCode: '' }))}
>
  <option value="">请选择风险维度</option>
  {DIMENSION_OPTIONS.map((dimension) => (
    <option key={dimension} value={dimension}>{dimension}</option>
  ))}
</select>
<select
  value={form.reasonCode}
  onChange={(e) => setForm((prev) => ({ ...prev, reasonCode: e.target.value }))}
  disabled={!form.dimension}
>
  <option value="">解释维度（可选）</option>
  {getReasonOptions(form.dimension).map((reason) => (
    <option key={reason} value={reason}>{reason}</option>
  ))}
</select>
```

## 手动验证步骤
1) 新增敏感词：`dimension=主权`，`reason_code=独立分裂`。
2) 新增主体：`dimension=领导人`，`reason_code=提及`。
3) 新增主题：`dimension=历史`，`reason_code=叙事方式`。
4) 提交非法 `reason_code` 时，后端返回 `400`，并提示合法选项（含“通用”与当前维度可选值）。
