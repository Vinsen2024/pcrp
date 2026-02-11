# Prisma ORM 7.3.x Upgrade Assessment

## 结论（摘要）
- **建议结论：需要改动后升级**。
- 当前仓库从 Prisma 5.22.0 升级到 Prisma ORM 7.3.x 的主要阻塞点不在业务查询代码，而在**运行脚本与启动链路**（尤其是 `init-db.sh` 仍假定 SQLite 路径、脚本锁定 `prisma@5.22.0`、以及未显式定义 Node 版本基线）。
- 未发现 `prisma.$use(...)`，因此 Prisma 7 移除中间件 API 的直接破坏面较小。
- 未发现 MongoDB 使用，规避了 Prisma 7 对 MongoDB 不支持的硬阻塞风险。

---

## 1) 当前版本与环境

### Prisma 版本
- `services/audit-core/server/package.json`：
  - `@prisma/client: ^5.22.0`
  - `prisma: ^5.22.0`
  - 且脚本中多处显式固定 `npx prisma@5.22.0 ...`（`postinstall`、`prisma:generate`、`prisma:migrate`、`prisma:deploy`、`db:push`）。

### Node 版本要求
- 根 `package.json`、server `package.json` 均**未声明 `engines.node`**。
- 仓库根目录不存在 `.nvmrc`。
- 未见 `volta` 配置。
- README 未给出明确 Node 版本下限。
- 这会让 Prisma 7 升级时的 Node 版本兼容边界不清晰（升级时建议先补齐版本基线）。

### ESM / TS 形态
- 根 `package.json` 与 `services/audit-core/server/package.json` 都设置了 `"type": "module"`（ESM）。
- 服务端目录下未见 `tsconfig.json`（server 为 JS 运行）。
- `services/audit-core/web/tsconfig.json` 存在，但 Prisma 主要运行在 server 侧。

---

## 2) Prisma 7 关键兼容性检查

### 2.1 `prisma.$use(...)` 检查
- 全仓库（排除 `node_modules`）未检出 `prisma.$use(`。
- 影响判断：Prisma 7 移除中间件 API 的直接迁移成本较低（无需批量改写中间件注册点）。

### 2.2 PrismaClient 初始化方式
- 发现初始化方式包括：
  - `new PrismaClient()`（server 主路径与 seed 脚本）
  - `new PrismaClient({ datasources: { db: { url } } })`（`assert_lists_snapshot.mjs`）
- 影响判断：
  - 主服务路径以环境变量驱动，升级风险低。
  - 带 `datasources.db.url` 的脚本建议在升级时回归验证（Prisma 7 下该调用模式需确认仍符合官方建议）。

### 2.3 dotenv / 环境变量加载方式
- 代码中未普遍采用 `import 'dotenv/config'` 或 `node -r dotenv/config`。
- 当前依赖点主要是：
  - Prisma CLI 在 `services/audit-core/server` 目录运行时自动读取 `.env`；
  - Docker Compose 通过 `environment:` 直接注入 `DATABASE_URL`。
- 影响判断：
  - 若未来把 Prisma 命令运行目录、容器入口或 CI 工作目录改动，可能出现 `.env` 解析行为差异导致迁移失败。
  - Prisma 7 升级时建议把“环境变量来源”显式化（脚本或启动命令）。

### 2.4 `prisma.config.ts` 检查
- 未发现 `prisma.config.ts` / `prisma.config.js`。
- 影响判断：非阻塞；但升级后若希望统一 schema 路径、迁移目录与环境加载策略，可考虑引入。

### 2.5 MongoDB 检查
- 未发现 `mongodb` / `mongo` 相关 provider 或连接串。
- 影响判断：不触发 Prisma 7 的 MongoDB 不支持限制。

---

## 3) 迁移/运行方式（docker-compose.local.yml）检查

### 3.1 app 容器里 Prisma 命令是否显式加载环境变量
- `deploy/docker-compose.local.yml` 中 `app` 通过 `environment:` 注入 `DATABASE_URL`，命令为：
  - `ALLOW_ASSESSMENT_SEED_IN_PROD=1 npm run seed:assessment && npm run start`
- `npm run start` 会执行 `./prisma/init-db.sh && node src/index.js`。
- 未显式使用 `dotenv/config`，但容器环境变量已满足主链路运行。

### 3.2 migrate/seed 顺序与 v7 兼容性
- `init-db.sh` 当前逻辑：`prisma migrate deploy` 成功后再 `npm run seed`。
- 这个顺序在 Prisma 7 下原则上仍可行。
- **但当前脚本残留 SQLite 假设**：
  - `DB_PATH="./prisma/data/dev.db"`
  - `mkdir -p "$DB_DIR"`
  - 以及针对 P3005 的提示命令写死 `npx prisma@5.22.0 ...`
- 影响判断：
  - 在 PostgreSQL 场景下，`DB_PATH` 相关逻辑语义已过时，可能误导排障与运维操作。
  - 脚本中显式 `prisma@5.22.0` 会与 Prisma 7 升级目标冲突（直接阻断）。

---

## 4) 风险与建议（分条）

### 高风险（升级前必须处理）
1. **脚本锁定 Prisma 5.22.0**
   - 风险：升级依赖后仍执行旧版 CLI，导致命令行为与 Client 版本错配。
   - 建议：去掉 `@5.22.0` 固定版本，统一使用 workspace 安装版本。

2. **`init-db.sh` 中 SQLite 路径/文案残留**
   - 风险：Postgres 运行下出现误导性逻辑（`DB_PATH` 备份/重置、提示文案偏 SQLite）。
   - 建议：改为数据库无关的 reset/deploy 流程；移除 `prisma/data/dev.db` 路径依赖。

### 中风险（建议同批处理）
3. **Node 版本基线未声明**
   - 风险：本地/CI Node 版本漂移，升级后出现不可预测报错。
   - 建议：在根或 server `package.json` 增加 `engines.node`，并补 `.nvmrc`（或 Volta）。

4. **环境变量加载依赖“运行目录约定”**
   - 风险：工作目录变化导致 `.env` 未加载，迁移命令失败。
   - 建议：在命令或文档中显式声明 env 来源（容器 env / dotenv）。

### 低风险（按需优化）
5. **缺少集中 Prisma 配置文件**
   - 风险：多脚本下 schema 路径与运行参数散落。
   - 建议：按需引入 `prisma.config.ts` 做统一配置管理。

---

## 5) 最小改动清单（按文件）

1. `services/audit-core/server/package.json`
   - 将 `prisma`、`@prisma/client` 升级到 7.3.x。
   - 所有 `npx prisma@5.22.0 ...` 改为 `prisma ...`（使用本地依赖版本）。
   - 可选：增加 `engines.node`。

2. `services/audit-core/server/prisma/init-db.sh`
   - 移除/重构 `DB_PATH=./prisma/data/dev.db` 与 SQLite 专属 reset 逻辑。
   - 保留并强化 `migrate deploy -> seed` 主流程。
   - 将错误提示中的 `npx prisma@5.22.0` 改为通用 `npx prisma` 或 `npm run prisma:deploy`。

3. `README.md`（或运维文档）
   - 补充 Prisma 7 对应的 Node 版本要求与本地/容器执行建议。
   - 明确迁移命令执行目录与环境变量来源。

4. （可选）新增 `services/audit-core/server/prisma.config.ts`
   - 统一 schema 路径与环境策略，降低后续维护成本。

---

## 最终判定
- **判定：需要改动后升级（非“可直接升级”）**。
- 主要原因：当前启动与迁移脚本存在明显的版本锁定与 SQLite 历史残留；这些问题在升级到 Prisma 7.3.x 时具有实际阻断或高误导风险。

---

## 附录：本次评估所用命令（可复现）
- `rg -n "prisma@5\.22\.0|@prisma/client|\"prisma\"" services/audit-core/server/package.json`
- `rg -n "\$use\(|new PrismaClient\(|datasources:\s*\{\s*db" services/audit-core/server`
- `rg -n "dotenv/config|DATABASE_URL|prisma" deploy/docker-compose.local.yml services/audit-core/server/prisma/init-db.sh`
- `find . -name '.nvmrc' -o -name 'prisma.config.ts'`

以上命令用于核对版本锁定、API 兼容点、环境变量加载方式与迁移脚本风险点，便于后续升级复查。
