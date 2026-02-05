# Local/Test 评估数据脚本运行指引（db push 方案）

## 目标
- 统一使用 `db push` 初始化/对齐本地 SQLite schema。
- 避免本地/测试环境使用 `migrate deploy` 触发历史库的 `P3005`。
- `seed:assessment` 脚本会在写入前自动执行 `prisma db push`。

## Docker local 正确跑法
1. 启动服务：
   ```bash
   docker compose -p pcrp7 -f deploy/docker-compose.local.yml up -d
   ```
2. 在容器内执行 assessment seed（脚本内部会先自动 `db push`）：
   ```bash
   docker compose -p pcrp7 -f deploy/docker-compose.local.yml exec app sh -lc 'cd /app/services/audit-core/server && npm run seed:assessment'
   ```

## 说明
- `seed:assessment` **不会**调用 `prisma migrate deploy` / `prisma migrate reset`。
- 脚本在 `NODE_ENV=production` 下会直接拒绝执行。

## 本地 SQLite 异常时的重置（仅本地）
如历史遗留数据库导致异常，可删除 sqlite 文件后重跑（仅本地/测试环境）：

```bash
rm -f services/audit-core/server/prisma/dev.db
npm run seed:assessment -w services/audit-core/server
```

> 若在 docker 中使用，按容器内数据库文件实际路径删除后再执行 `seed:assessment`。
