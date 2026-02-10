# Prisma 7 全量升级评估（audit-core/server）

## 结论（TL;DR）
可以升级到 Prisma 7，但必须按“依赖版本统一 + Docker 构建链路统一 + CLI 参数统一 + 运行时适配统一”四步执行。

当前项目的失败根因不是单点 bug，而是**同一镜像内混用了 Prisma 5 与 Prisma 7 两套约定**：
- 代码/脚本曾使用 Prisma 7 风格参数（`--config` + `prisma.config.ts`）。
- 安装和运行链路中仍固定安装 Prisma 5（Dockerfile 里显式 `prisma@5.22.0`）。
- 结果是运行时/CLI 出现内部函数不匹配（例如 `ensureBinariesExist is not a function`）或参数不识别。

---

## 当前状态与主要阻塞点

### 1) 版本锚点仍在 Prisma 5
- `services/audit-core/server/package.json` 目前固定在 `@prisma/client` + `prisma` 5.22。 
- 根工作区和 server 子目录 lock 文件也都是 Prisma 5.22 解析结果。

### 2) Docker runner 阶段强制安装 Prisma 5
- `deploy/Dockerfile` runner 阶段有 `npm install express prisma@5.22.0`，会把镜像内 CLI 直接钉死到 5.22。
- 即使源码改到 Prisma 7，这一行仍会把运行时拉回 Prisma 5，导致再次出现版本漂移。

### 3) 参数体系不能混搭
- Prisma 7 推荐使用 `prisma.config.ts` + `--config`。
- Prisma 5 对 `db push --config` 等参数并不兼容。
- 因此升级时必须一次性统一脚本与镜像环境，不要出现“代码 7 / 镜像 5”。

---

## Prisma 7 升级实施方案（建议分两阶段）

## 阶段 A：依赖与构建链路统一（必须一次完成）

1. **Server 依赖升到 7.x 并锁定同一主版本**
   - `services/audit-core/server/package.json`:
     - `@prisma/client` -> `^7.x`
     - `prisma` -> `^7.x`
   - 如果使用 driver adapter：
     - `@prisma/adapter-pg` -> `^7.x`
     - `pg` 保持兼容版本。

2. **统一 lockfile 策略**
   - 使用工作区根执行一次安装，确保 root lock 和 workspace 解析一致。
   - 禁止“只改 package.json 不更新 lock”或“子包 lock 与根 lock 版本不一致”。

3. **修 Dockerfile 的 Prisma 强制回退点**
   - 删除/替换 `deploy/Dockerfile` 第 67 行的 `prisma@5.22.0` 强钉版本。
   - runner 安装应仅依赖 `package-lock.json` 的解析结果，不再额外覆盖 Prisma 主版本。

## 阶段 B：代码与脚本切换到 Prisma 7 约定

1. **CLI 统一改为 config 模式**
   - `package.json` 脚本：`generate/migrate/deploy/db:push` 统一采用 `--config ./prisma.config.ts`（可选保留 `--schema`，但以 config 为中心）。
   - `scripts/dev_seed_assessment.js` 中 `db push` / `generate` 同步改为 Prisma 7 参数。
   - `prisma/init-db.sh` 中 `migrate reset/deploy` 同步改为 Prisma 7 参数。

2. **运行时客户端策略二选一（不要混用）**
   - 方案 1：标准 `new PrismaClient()`（由 schema/config 提供 datasource）。
   - 方案 2：adapter 模式 `new PrismaClient({ adapter: new PrismaPg(...) })`。
   - 如采用 adapter，确保 `@prisma/adapter-pg` 与 `@prisma/client` 主版本一致。

3. **schema / config 保持一致性**
   - `prisma/schema.prisma` 与 `prisma.config.ts` 对 datasource 来源保持一致（推荐统一 env + config）。
   - 避免“schema 无 url 且 config 未注入”的空配置状态。

---

## 验证清单（升级完成后的必跑项）

在 `services/audit-core/server` 目录：

1. `npm run prisma:generate`
2. `npm run db:push`（连接测试库）
3. `npm run prisma:deploy`
4. `npm run seed`
5. `npm run seed:assessment`
6. 容器启动路径验证：`./prisma/init-db.sh && node src/index.js`

验收标准：
- 不再出现 `ensureBinariesExist is not a function`。
- 不再出现 `unknown or unexpected option: --config`。
- 迁移/seed 在同一镜像内使用同一 Prisma 主版本。

---

## 风险与回滚

### 风险
- CI/CD 镜像缓存导致旧 Prisma 二进制残留。
- workspace lock 未同步，导致本地和容器解析版本不同。
- adapter 版本与 client 版本不一致。

### 回滚策略
- 预留一个回滚 tag（当前稳定 Prisma 5 镜像）。
- 升级上线前先在预发库跑完整 migrate + seed + assessment seed。
- 若失败，直接回滚镜像，不回滚数据库结构（除非做了破坏性迁移）。

---

## 推荐执行顺序（最小停机）
1. 提交一：只改依赖 + lock + Dockerfile（不改业务逻辑）。
2. 提交二：统一脚本参数到 Prisma 7。 
3. 提交三：如果需要，再切换到 adapter 运行时。 
4. 预发全链路验证后再生产发布。
