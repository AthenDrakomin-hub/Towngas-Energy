# Vultr 测试环境部署记录（207.148.89.235）

> 部署时间：2026-12-12　部署人：lead（AI）　用途：投资模式 v2 联调测试

## 一、服务器条件评估

| 项 | 实测 | 结论 |
|---|---|---|
| 系统 | Ubuntu 24.04.5 LTS / kernel 6.8 | ✅ 满足（Node 22 与 PG 16 官方支持） |
| CPU | 2 vCPU | ✅ 够（构建慢一些，运行无压力） |
| 内存 | 3.8 GiB，已用 1.5 GiB，可用 2.3 GiB + 8 GiB swap | ⚠️ 偏紧但可用；`NODE_OPTIONS=--max-old-space-size` 已限到 1792 构建 / 640 运行 |
| 磁盘 | 94 GB，已用 42 GB，剩 48 GB | ✅ 充足（镜像 331 MB + 卷 ~50 MB） |
| Docker | 29.9.3 + compose v5.7.1 | ✅ 已装 |
| Node / PostgreSQL（宿主） | 均未安装 | ➜ 全部容器化，不污染宿主 |
| 80 / 443 | 被既有 `voucher-h5-web` 占用 | ❌ 不能直接绑定；本项目用 3000 |
| 出网 → 77tj.org | 200（0.10 s） | ✅ 采集器可用 |
| 出网 → api.okpay.com | 520 | ⚠️ 支付通道不可用（测试不涉及充值） |
| 云防火墙 | 仅 22/80/443 对外，**3000 未放行** | ❌ 需在 Vultr 控制台放行，或改走 80/443 |

**结论：资源与系统层面完全够用；唯二的阻碍是「3000 被云防火墙拦住」和「80/443 已被另一个线上项目占用」。**

## 二、实际部署形态

```
/opt/cnx
├── app/                    # 源码（tar 上传，未走 git，因为本地改动未提交）
├── docker-compose.yml      # 项目名 cnx，独立网络 cnx_default，独立卷 cnx_pgdata
├── .env                    # POSTGRES_PASSWORD（600 权限）
├── build.log / migrate.sh / verify.sh / status.sh
```

容器：

| 容器 | 镜像 | 端口 | 说明 |
|---|---|---|---|
| `cnx-app` | cnx-app:latest（331 MB，standalone） | `0.0.0.0:3000->3000` | Next 16.2.6 生产模式 |
| `cnx-db` | postgres:16-alpine | 仅内网 5432 | 健康检查 pg_isready |

内存上限：app 1 GiB / db 512 MiB。实测占用 app 59 MB、db 35 MB。

## 三、数据库

按顺序应用（幂等）：

```bash
cd /opt/cnx
docker compose exec -T db psql -U cnx -d cnx_prod < app/sql/001_init.sql
docker compose exec -T db psql -U cnx -d cnx_prod < app/sql/011_chase_agent_ledger.sql
docker compose exec -T db psql -U cnx -d cnx_prod < app/sql/012_invest_model.sql
```

结果：34 张表 + 5 个视图（缺省未执行 `010_energy_domain.sql`，那是能源托管域 DDL，与本期功能无关）。

首次访问 `/api/invest/products` 触发 `ensureBootstrap`（约 17.5 s）：建 29 个账号（admin/ops/finance/demo + 24 bot + 平台账户）、采集 ES-77 实时行情、回放 360 分钟归档、生成 80 个周期与 954 笔注单。

## 四、运行事实（2026-12-12 21:20 采样）

```
users=29  rounds=80  bets=954  car_results=372  ledger=373  hosting_products=3
两次采样 rounds 80→81、settled 75→77  → 引擎在跑（由请求/SSE 驱动）
```

## 五、常用运维命令

```bash
cd /opt/cnx
docker compose ps                       # 状态
docker compose logs -f --tail 100 app   # 日志
docker compose restart app              # 重启应用
docker compose down                     # 停（保留数据卷）
docker compose up -d --build app        # 改代码后重建
docker compose exec db psql -U cnx -d cnx_prod   # 进库
```

## 六、从本机访问（SSH 隧道）

`powershell
# 仓库根目录，断线自动重连，关窗口即断开
powershell -ExecutionPolicy Bypass -File scripts\tunnel-vultr.ps1
# 然后打开 http://127.0.0.1:3300
`

隧道只借用已放行的 22 端口，不改云防火墙、不碰 voucher-h5。

## 七、遗留问题

1. **公网访问未打通**：3000 未在 Vultr 云防火墙放行。二选一：控制台放行 TCP 3000，或在既有 80/443 反代上加一条路由（后者要动另一个线上项目，需批准）。
2. **无 HTTPS / 无域名**：当前只能 IP+端口访问；SSE 在 http 下可用，主流浏览器对 http 的 EventSource 无限制。
3. **okpay 出网 520**：充值链路不可用；其它功能不受影响（`assertOkpayConfig` 只在充值入口抛错）。
4. **引擎依赖访问量**：无人访问时 tick 暂停（设计如此），测试时保持页面开着即可持续推进周期。
