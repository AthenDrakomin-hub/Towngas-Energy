# legacy-checks · 一次性运维脚本（已归档）

这些脚本原先散落在仓库根目录，2026-12-14 起统一归档到本目录，
避免与 `scripts/`（品牌自检 / 路由冒烟 / 图片优化等长期工具）混在一起。

**性质**：一次性数据库运维脚本，针对 `cnx_prod` 库，不是 CI 流程的一部分。
多数已被 `apply_migrations.js`（执行 `sql/` 下全部 DDL）覆盖，保留是为了
在数据库出现 schema 漂移时能逐张核对。

| 脚本 | 用途 |
|---|---|
| `apply_migrations.js` | 依次执行 `sql/*.sql`（幂等判断），数据库 schema 一键对齐 |
| `check_db_cols.js` | 核对 26+ 张表的列是否齐全（缺列报错） |
| `check_indexes.js` | 核对关键索引（`idem_key` 唯一、`bets` 复合索引等） |
| `check_owners.js` | 列出各表的属主与 `cnx` 角色授权情况 |
| `check_priv.js` | 核对 `cnx` 用户对 `cnx_prod` 的权限 |
| `check_rounds.js` | 抽查 `rounds` 表的状态分布（betting/locked/settled） |
| `fix_schema.js` | 修补历史 schema 缺漏（早期一次性使用，保留备份） |
| `verify_pages.js` | 页面路由冒烟（早期版本，已被 `scripts/route-smoke.mjs` 取代） |
| `verify_schema.js` | schema 完整性校验（`fix_schema.js` 的校验版） |
| `reown.sh` | 重建库属主（数据库迁移后一次性使用） |

**使用约定**：
- 这些脚本通过 `DATABASE_URL`（`.env`）连接本地 `127.0.0.1:5432/cnx_prod`，
  生产环境需先改 `DATABASE_URL` 再执行；
- 带 `fix` / `reown` 字样的脚本会改库结构或属主，**执行前先 `psql -l` 备份**；
- 仅读不写的检查脚本可放心跑，输出直接看 stdout。
