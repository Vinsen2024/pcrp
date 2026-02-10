# 进口图书订单/实物审读系统（可运行 Demo）

## 功能覆盖（与原型一致）
- 订单图书审读：RBS待审 / ERP待审 / 已审读
- 实物图书审读：操作（输入书号）/ 记录
- 审读浮层：审读结果、敏感原因、敏感词、处理方式（涂改/撕页）、备注
- 图片证据：PC 本地上传 + **手机微信扫码上传**（H5 /m/upload）
- WebSocket：手机上传后 PC 浮层实时更新图片缩略图
- MySQL + Prisma：包含迁移与测试数据 seed
- 机审模块（MVP）需求说明：详见 [docs/machine-review-mvp.md](docs/machine-review-mvp.md)

> 说明：不配置 COS_* 时，上传文件默认落到容器内 `/tmp/import-review-uploads`，通过 `/api/files/:name` 访问；配置 COS_* 后会上传到 COS。

---

## 一键启动（推荐：Docker Compose）
```bash
cd deploy
docker compose -f docker-compose.local.yml up --build --remove-orphans
```

若看到 `Found orphan containers` 提示，可在启动命令加 `--remove-orphans`。

启动后访问：
- Web： http://localhost:3000
- Health： http://localhost:3000/healthz

---

## 常见问题
### 1) 浏览器提示 “localhost 拒绝了我们的连接请求”
请先确认服务是否正常启动：
```bash
cd deploy
docker compose -f docker-compose.local.yml ps
docker compose -f docker-compose.local.yml logs -f app
```
正常情况下，`app` 服务日志会包含 `listening on 3000`，且 `Health` 可访问：`http://localhost:3000/healthz`。

如果 `app` 容器退出或反复重启，请检查是否有数据库连接失败或 Prisma 初始化报错。

> 若看到 `Found orphan containers` 的提示，说明本机曾经运行过已移除的服务（如旧的 `mysql`），可以在启动时加上 `--remove-orphans` 清理残留容器。

## 回归验证脚本（Entitlements/FeatureGate/计量）
执行以下脚本可验证 tenantId 返回与 AI entitlement 开关逻辑未被破坏：
```bash
ADMIN_TOKEN=... TENANT_TOKEN=... BASE_URL=http://localhost:3000 \\
AI_CHECK_PATH=/api/ai/config ./scripts/verify_regression.sh
```
参数说明：
- `ADMIN_TOKEN`：平台管理员（ADMIN）token
- `TENANT_TOKEN`：租户管理员/成员 token
- `BASE_URL`：默认 `http://localhost:3000`
- `AI_CHECK_PATH`：默认 `/api/ai/config`，可按实际 AI 接口替换

## 本地开发（前后端分开）
### 1) 启动 PostgreSQL（本地或 Docker）
例如用 Docker：
```bash
docker run --name irs-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=audit_core -p 5432:5432 -d postgres:16
```

### 2) 配置环境变量
在 `services/audit-core/server` 下创建 `.env`：
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/audit_core?schema=public"
PUBLIC_BASE_URL="http://localhost:3000"
```

### 3) 安装依赖 & 迁移 & seed
```bash
npm install
cd services/audit-core/server
npx prisma generate
npx prisma migrate dev
node prisma/seed.js
```

### 4) 启动
- 后端（含静态托管 web build）
```bash
npm run dev -w services/audit-core/server
```
- 前端（Vite dev + 代理 /api 和 /ws）
```bash
npm run dev -w services/audit-core/web
```

---

## Demo 用户（简化鉴权）
后端使用请求头 `X-User` 识别操作人；不填默认为 `demo_user`。
- 你可以在浏览器 DevTools 里用插件/代理添加 header
- 或者后续接入真实登录/SSO

### 测试账号（seed）
- 平台管理员：platadmin / platadmin123
- 测试租户：Tenant
- 租户管理员：useradmin / useradmin123
- 租户成员：member / member123

---

## 目录结构
- `services/audit-core/server`：Express API + WebSocket + Prisma(MySQL/SQLite) + 上传会话
- `services/audit-core/web`：React(Vite) Web + 手机上传页 `/m/upload`
- `deploy`：Dockerfile 与本地 docker-compose
