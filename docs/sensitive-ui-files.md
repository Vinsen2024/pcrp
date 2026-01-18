# 敏感元素管理相关文件快照（双域）

> 改动前快照清单：涉及前后端入口、旧版敏感词、机审使用路径与 Prisma。

## 前端（apps/web）
- `apps/web/src/ui/pages/RiskFactorsPage.tsx`（用户侧/平台侧双入口页面与 5 个 Tab）
- `apps/web/src/router.tsx`（`/sensitive-elements` & `/ops/risk-factors` 路由入口）
- `apps/web/src/ui/AppLayout.tsx`（侧边栏菜单入口）
- `apps/web/src/ui/pages/AdminSensitiveTermsPage.tsx`（旧版敏感词管理页，调用 `/api/sensitive-terms`）

## 后端（apps/server）
- `apps/server/src/routes/index.js`（API 路由聚合，挂载 `/sensitive-terms` 等）
- `apps/server/src/routes/sensitiveTerms.js`（旧版敏感词 API）
- `apps/server/src/routes/machineReview.js`（机审逻辑，读取 `SensitiveTerm`）
- `apps/server/src/services/prisma.js`（Prisma Client）
- `apps/server/prisma/schema.prisma`（`SensitiveTerm` 模型）
