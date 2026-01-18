# Prisma + SQLite 注意事项

## 为什么 `skipDuplicates` 在 SQLite 报错？

`createMany({ skipDuplicates: true })` 依赖数据库对 `ON CONFLICT DO NOTHING` 的支持，而 Prisma 明确标注该选项仅在部分数据库提供。SQLite 目前不支持该功能，因此会抛出 `Unknown argument skipDuplicates` 的校验错误（发生在 Prisma Client 解析参数阶段）。参考：Prisma 官方文档 `createMany` 的 `skipDuplicates` 说明。  

官方文档：<https://www.prisma.io/docs/orm/reference/prisma-client-reference#createmany>

## 推荐做法

- 本地重置数据：使用 `seed.reset.js` 先 `deleteMany` 再 `createMany`（不使用 `skipDuplicates`）。
- 幂等初始化：对有唯一键的表（如 `DictItem`）用 `upsert` + `$transaction`。
