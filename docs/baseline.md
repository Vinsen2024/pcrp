# Baseline: 启动入口与最小回归脚本说明

## 服务入口与端口

| 位置 | 启动方式/命令 | 端口/路径 | 备注 |
| --- | --- | --- | --- |
| README 一键启动 | `cd deploy && docker compose -f docker-compose.local.yml up --build --remove-orphans` | Web: `http://localhost:3000`；Health: `http://localhost:3000/healthz` | Docker Compose 统一启动（含清理孤儿容器）。 |
| README 本地开发（后端） | `npm run dev -w services/audit-core/apps/server` | 默认 `PORT=3000`（`.env` 示例） | Express + WebSocket + Prisma（根目录 `apps/server` 软链接可用）。 |
| README 本地开发（前端） | `npm run dev -w services/audit-core/apps/web` | Vite dev（代理 `/api` `/ws`） | 前后端分离开发（根目录 `apps/web` 软链接可用）。 |
| deploy/docker-compose.local.yml | `app` 服务 `command` | `PORT=3000` | 启动时执行 Prisma generate/db push/seed。 |
| deploy/Dockerfile | `CMD ["node", "src/index.js"]` + `EXPOSE 3000` | `3000` | 生产镜像入口。 |
| 根目录 package.json | `dev:server`, `dev:web` | 参见 README | 工作区脚本入口。 |

## 关键接口与认证方式（用于 smoke）

- 认证：`POST /api/auth/login` -> `{ token, user }`
  - Header：`Authorization: Bearer <token>`
- 健康检查：`GET /healthz`
- 词库维护：`POST /api/sensitive-terms`
- 机审：`POST /api/machine-review/run`
- 导入任务：`POST /api/import/tasks?taskType=ORDER&source=RBS`（multipart file，需 ADMIN）
- 查询任务：`GET /api/tasks`

## 最小回归脚本

- 位置：`scripts/smoke.sh`
- 运行：
  ```bash
  API_BASE=http://localhost:3000 scripts/smoke.sh
  ```
- 可选环境变量：
  - `API_BASE`：后端地址（默认 `http://localhost:3000`）
  - `ADMIN_USER` / `ADMIN_PASS`：登录账号（默认 `admin/admin123`）

### 覆盖链路

A. 维护词库 -> 生效 -> 命中
- 新增敏感词条
- 取一个待审任务，调用机审接口验证命中

B. 导入一本书/文本 -> 跑完机审 -> 生成结果
- 生成临时 Excel 导入任务
- 查询导入任务，调用机审接口验证命中

> 若部署/接口路径变更，请同步更新 `scripts/smoke.sh`。
