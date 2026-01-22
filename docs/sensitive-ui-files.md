# 敏感元素维护相关文件快照

> 用于记录当前敏感元素维护页（5 个 Tab）以及相关路由/菜单/接口文件路径，作为改动前的快照清单。

## 前端（services/audit-core/apps/web）
- `services/audit-core/apps/web/src/ui/pages/RiskFactorsPage.tsx`（敏感元素维护页面与 5 个 Tab）
- `services/audit-core/apps/web/src/router.tsx`（`/sensitive-elements` 路由入口）
- `services/audit-core/apps/web/src/ui/AppLayout.tsx`（侧边栏菜单入口）

## 后端（services/audit-core/apps/server）
- `services/audit-core/apps/server/src/routes/index.js`（API 路由聚合，挂载 `/sensitive-terms`）
- `services/audit-core/apps/server/src/routes/sensitiveTerms.js`（敏感词 API）
- `services/audit-core/apps/server/src/services/prisma.js`（Prisma Client）
- `services/audit-core/apps/server/prisma/schema.prisma`（SensitiveTerm 模型）
