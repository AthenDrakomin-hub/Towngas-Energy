# RoundEngine / Ledger / Gamification 模块边界契约

> 参考样本：[gamezoo/lottery](https://github.com/gamezoo/lottery) — SpringBoot2 + Vue2 + Bootstrap4，★261，最后提交 2019-06-14（7 年未更新）
> 落地仓库：Carbon Nebula（Next 16 App Router + Drizzle + PostgreSQL）
> 本次交付：`sql/011_chase_agent_ledger.sql`、`src/lib/ledger.ts`（重写）、`src/lib/chase.ts`、`src/lib/agent.ts`、`src/lib/engine.ts`（接线 + 幂等修复）
> 结论先行：**gamezoo 值得抄的只有一件事——它把「谁能改余额」和「谁能改注单」拆进了两个包（order / fund），并把「追号」当成订单源而不是下注通道。** 这套切分 7 年后仍然成立，因为这类系统的复杂度 100% 来自「同一笔钱被两条代码路径改」。它的实现一行都不用抄。

---

## 一、事实核对（先分清"可参考"和"可抄"）

| 项 | 事实 | 对我们的含义 |
|---|---|---|
| 技术栈 | SpringBoot2 + Vue2 + Bootstrap4 | **三层全部 EOL**：Spring Boot 2.7 于 2023-11 停止开源支持，Vue 2 于 2023-12-31 EOL，Bootstrap 4 于 2023-01 停止维护。只读它的**分层思路**，不读它的依赖树 |
| 业务覆盖 | 购彩大厅、投注、追号、充值、提现、代理返点 | 与我们的「投资大厅 / 投注 / 资金 / 游戏化」一一对得上，缺的正好是「追号」和「代理返点」 |
| 工程化 | 无迁移工具、无测试、以网盘分发（[第三方仓库转载](https://github.com/BodhiChenChina/BlockChain/commit/b601e6d1ad465a5dc42f1a75fc7708843ddc9f29)可佐证其流传方式） | 只能当**产品结构参考**，不能当代码基线 |
| Star | 261（同类中文博彩整站里较高） | 说明"功能完整度"确实是选型的第一权重，但完整 ≠ 可维护 |

**四个具体技术债，直接影响我们怎么切边界：**

| # | gamezoo 的做法 | 后果 | 我们的对策（已落地） |
|---|---|---|---|
| 1 | 追号走内存 Scheduler | 进程重启 → 计划丢失，用户以为还在追 | DB 驱动的每 tick 反序列化调度（`chase_plans` + `chase_plan_items`） |
| 2 | 代理返点用 SQL 现算（`SUM(注单 × 费率)`） | 无流水，无法对账，改费率会篡改历史 | 只增不改的 `agent_rebates` + `idem_key` |
| 3 | 资金双写（订单表 + 余额字段），靠业务代码保证一致 | 中断即漂移，且没人能证明漂移了多少 | 单写者 `postLedger` + `v_ledger_reconcile` 对账视图 |
| 4 | 开奖号来自第三方但无快照留痕 | 结算争议无法自证 | 已有 `car_results` + `round_settlements` 双留痕（这块我们比它强，保持） |

---

## 二、四模块 → 三模块的映射

gamezoo 的四块业务，在 CarbonNebula 里不是四个模块，而是 **两个模块 + 两个"订单源/收益源"薄层**：

| gamezoo 业务 | 本质职责 | CarbonNebula 落点 | 本次之前 | 本次之后 |
|---|---|---|---|---|
| 购彩大厅 | 只读投影（把池子/倒计时/结算率算给人看） | `engine.roundSnapshot()` | 有，但和写逻辑同文件 | 不动，契约上定性为**只读投影**，禁止在里面写库 |
| 投注 | 唯一的"钱 → 注单"入口 | `engine.placeBet()` → `postLedger(type=bet)` | 有，但**无幂等键** | 加 `idemKey`，并修掉结算重放双赔 |
| **追号** | 订单源：按时序自动产生投注意图 | **`src/lib/chase.ts`（新增）** | 完全缺失 | `runChaseScheduler()` 回调 `placeBet`，自己不写 bets |
| 充值/提现/资金 | 唯一改余额的地方 | `src/lib/ledger.ts` | `applyLedger` 非原子、无幂等、`frozen` 是死字段 | `postLedger`（事务+幂等）、`holdFunds`/`releaseHold`/`captureHold` |
| **代理返点** | 收益分配：从服务费里再分一笔 | **`src/lib/agent.ts`（新增）** | 完全缺失 | `settleRoundRebates()`，预算封顶 + 幂等 |
| （我们独有）游戏化 | 成就/任务/榜单 | `src/lib/gamification.ts` | 有，但越界读得太多 | 明确只读契约 |

**关键判断：追号和返点都不该成为"第四个模块"。**
追号一旦自己插 `bets`、自己扣余额，就等于凭空长出第二条下注通道——日限额、冷静期、影子封禁、池子累计全部要写两遍，两遍必然不同步。返点一旦自己建账本，`accounts` 就有了两个真相。所以它们只能是**薄层**：追号只产意图，返点只产分配，钱和注单永远经同一条路。

---

## 三、权责表（唯一真相）

### 3.1 写权限

| 表 | 唯一写者 | 说明 |
|---|---|---|
| `rounds` / `round_settlements` / `result_overrides` | RoundEngine | 周期状态机 `betting → locked → settled`，别人只读 |
| `bets` | RoundEngine（`placeBet` / `settleRound`） | chase 通过回调间接写，agent/gamification 绝不写 |
| `accounts` / `ledger_entries` / `fund_holds` | Ledger（`postLedger` / `holdFunds` / `releaseHold` / `captureHold`） | 禁止任何路由层 `db.insert(ledgerEntries)` |
| `agent_profiles` / `agent_rebates` | Agent 层 | 只增不改 |
| `chase_plans` / `chase_plan_items` | Chase 层 | 只增状态，不回删 |
| `achievements` / `user_achievements` / `user_tasks` / `signin_records` | Gamification | 奖励必须经 `postLedger` |

### 3.2 依赖方向（箭头只能是这个方向）

```
              ┌────────────────┐   只读聚合(rounds/bets)   ┌───────────────┐
              │ Gamification   │ ────────────────────────▶ │ RoundEngine   │
              └───────┬────────┘                           └───────┬───────┘
                      │ postLedger(grant/task/signin)             │ postLedger(bet/payout/refund/rake)
                      ▼                                           ▼
              ┌───────────────────────────────────────────────────────────┐
              │                          Ledger                           │
              └───────────────────────────────────────────────────────────┘
                    ▲                                       ▲
        postLedger(rebate)                    placeBet(回调注入)
              │                                       │
        ┌─────┴──────┐                        ┌───────┴────────┐
        │   Agent    │                        │     Chase      │
        └────────────┘                        └────────────────┘
```

**禁止的 import：**
- `ledger` 不得 import `engine` / `gamification` / `agent`
- `gamification` 不得 import `ledger` 之外的同层模块，且不得被 `ledger` import
- `chase` 不得 import `engine`（用 `deps.placeBet` 注入，避免循环依赖，见 `chase.ts` 的 `ChasePlacer`）
- 任何 `app/api/**` 只能调 lib 的导出函数，不得直接写业务表

---

## 四、本次实测发现的 5 个越界（有 2 个是真金白银的 bug）

| # | 位置 | 问题 | 状态 |
|---|---|---|---|
| 1 | `engine.settleRound` | 赔付流水 `refId` 无幂等键、`bets` 更新无状态守卫。`settleOverdueRounds` 每 tick 重试，若中途抛错（如账本写失败），`rounds.status` 仍未置 `settled` → **下一 tick 整轮重算，已赔付的注单再赔一次** | ✅ 已修：`settle:{roundId}:payout:{betId}` + `WHERE status='open'` |
| 2 | `applyLedger`（原实现） | `update accounts` 之后才 `insert ledger_entries`，两步无事务。中间崩溃 = 余额变了、没有凭据 | ✅ 已修：`postLedger` 单事务内「先插流水 → 改余额 → 回填 balanceAfter」 |
| 3 | `app/api/wallet/withdraw/route.ts:176` | 路由层**直接** `db.insert(ledgerEntries)`，且 `type="withdraw_freeze"` —— 这个值不在 `LedgerType` 白名单、不在 `LEDGER_LABEL`。同时 `accounts.frozen` 从未 +，**冻结是假的**：`getAvailable()` 看不到任何被提现占用的额度 | ⏳ P0 待改：走 `holdFunds(kind='withdraw')`，审核通过 `captureHold` / 驳回 `releaseHold`。本次只提供能力，不动现有提现链路（改它要连带动 3 个审核动作） |
| 4 | `gamification.leaderboard` | 日/周榜用 `having min(created_at) >= since` —— 过滤的是「用户**首次**注单时间」而不是「注单时间」，且发生在聚合之后 → 日榜基本恒空/错位 | ⏳ P1 待改：把 `since` 移进 `where`，改用注单时间过滤 |
| 5 | 追号（若照抄 gamezoo） | 内存调度 + 自写注单 → 与 `placeBet` 形成双路径 | ✅ 已规避：`deps.placeBet` 注入 + `(plan_id, seq)` 唯一约束 |

---

## 五、事务与幂等键规范（照这张表写代码）

| 业务事件 | 事务范围 | 幂等键 | 重复投递语义 |
|---|---|---|---|
| 普通投注 | `postLedger` 一事务（P1：与 `insert bets` 合并成一个事务） | 无（人工点击）或 `bet:{roundId}:{clientUuid}` | — |
| 追号第 N 期 | `chase_plan_items(plan_id, seq)` claim + `placeBet` | `chase:{planId}:{seq}` | `applied=false`，返回已存在的注单 |
| 结算赔付 | 单笔流水一事务 | `settle:{roundId}:payout:{betId}` | `applied=false`，不再改注单 |
| 平局退款 | 同上 | `settle:{roundId}:refund:{betId}` | 同上 |
| 服务费回收 | 同上 | `settle:{roundId}:rake` | 只入账一次 |
| 代理返点 | 同上 | `rebate:{roundId}:{betId}` | 只返一次 |
| 每日签到 | 同上 | `signin:{dateKey}` | 今日已签到（现有逻辑改成走幂等键即天然成立） |
| 提现冻结 | 冻结一事务 / 核销一事务 | `withdraw:{withdrawalId}` | 不重复冻结 |

实现要点（`postLedger` 的顺序不能改）：
1. 先 `insert ledger_entries ... onConflictDoNothing(target: idem_key)` —— 用唯一索引挡重复（并发下第二条阻塞至第一条提交，然后冲突返回空）
2. 空 = 重复事件，直接返回 `applied=false` + 当前余额
3. 非空才 `update accounts`，`balanceAfter` 用 `returning` 的真值回填——**杜绝「写死 0 / 猜余额」**（历史 `admin/wallet` 就写死过 0）

---

## 六、追号（Chase）：订单源，不是下注通道

**状态机**
```
active ──┬─▶ completed   期数跑完
         ├─▶ won_stop    中奖即停（stop_on_win）
         ├─▶ stopped     异常/手动停止
         ├─▶ failed      可用额度不足等业务性失败
         └─▶ paused      人工挂起（P1：管理端）
```

**倍投策略**（`chaseStakeAt`，纯函数，可单测）

| policy | 第 n 期份额 | 适用 |
|---|---|---|
| `flat` | `base` | 默认，最安全 |
| `martingale` | `base × 2^(n-1)` | 必须配 `maxBetPerRound` 封顶，否则第 10 期已翻 512 倍 |
| `fibonacci` | `base × F(n)` | 增长比 martingale 缓 |

**三道防重复**（任意一道失效都不会双扣款）：
1. `(plan_id, seq)` 唯一索引 —— 同一期物理上只可能被 claim 一次
2. `idemKey = chase:{planId}:{seq}` —— 即使 claim 后被并发执行，账本也只入一次
3. `plan.last_round_id` —— 同一周期内不重复推进

**失败语义**：不预扣、不回滚。每期落注时才校验 `getAvailable()`；不足则 `item.status='skipped'` + `plan.status='failed'`。比「先冻一大笔钱再逐期释放」简单，也不会因为中途停计划而长期占用户额度。
> P2 若要做「资金锁定型追号」（整包预算一次冻结），能力已在 `holdFunds(kind='chase')` 里备好，只差一个开关。

**尾盘保护**：距 `lock_time` 不足 `CHASE_TAIL_GUARD_MS = 20s` 不再落注，避免"下进去立刻锁定"以及和结算抢同一周期。

---

## 七、代理返点（Agent）：只从服务费里再分配

```
每周期：rake = totalPool × 5%
        返点池 = min(Σ(注单 × 费率), rake)      ← 预算封顶，按比例缩放
        单个代理返点 = floor(注单 × rate_bp / 10000)
```

- **不改变用户负期望**：返点从 `rakeAmount` 出，不是从其他用户的赔付里扣
- **只认直接上级**：`users.referred_by → agent_profiles`，不递归。`level` / `parent_user_id` 字段先留着，P1 再开二级——一上线就多层抽水，等于把 5% 服务费抽穿
- **费率快照**：`agent_rebates.rate_bp` 存结算时点费率，之后调档不改历史账
- **对账**：`v_rebate_reconcile` 保证 `rebate_paid <= rake_amount`，越界即为 bug
- **为什么不做「按日汇总返点」**：汇总没有凭据，用户投诉时你无法回答"这 37 块是哪几张注单来的"

---

## 八、Gamification 的边界

| 允许 | 禁止 |
|---|---|
| 读 `bets` / `rounds` 做聚合（`userStats` / `leaderboard`） | 写 `bets` / `rounds` / `accounts` |
| 写 `user_achievements` / `user_tasks` | 直接 `db.update(accounts)` |
| 通过 `postLedger({type:'grant'|'task'|'signin'})` 发奖 | 自己算余额、自己插流水 |

现存耦合及去向：`settleRound` 末尾同步调 `checkAchievements()`，走完全部用户的 `userStats` 聚合。用户量大时会拖慢结算。P1 改为写 `achievement_events` 表，由独立 worker 消费——那时 gamification 就彻底变成"只读业务投影 + 只写自己的表"，符合上图。

---

## 九、交付物清单

**本次已落地**

| 文件 | 内容 |
|---|---|
| `sql/011_chase_agent_ledger.sql` | 5 张新表（`chase_plans`/`chase_plan_items`/`agent_profiles`/`agent_rebates`/`fund_holds`）+ `users.referred_by` + `ledger_entries.idem_key` + 3 个对账视图 |
| `src/db/schema.ts` | 对应 Drizzle 表定义（表数 26 → 31） |
| `src/lib/ledger.ts` | `postLedger`（事务+幂等）、`getAvailable`、`holdFunds`/`releaseHold`/`captureHold`；`applyLedger` 保留为兼容包装 |
| `src/lib/chase.ts` | 追号调度器、`chaseStakeAt`/`chaseBudget`、`createChasePlan`/`stopChasePlan`、`advanceChaseAfterSettlement` |
| `src/lib/agent.ts` | `bindReferrer`/`ensureAgentProfile`、`settleRoundRebates`（预算封顶）、`getAgentOverview` |
| `src/lib/engine.ts` | tick 内接入追号调度；`settleRound` 接入返点与追号推进；结算赔付/退款/服务费幂等化 |
| `src/lib/__tests__/chase.test.ts`、`agent.test.ts` | 纯函数单测（倍投/预算/返点取整/费率封顶） |

**待办（按优先级）**

| 优先级 | 事项 |
|---|---|
| P0 | 提现改走 `holdFunds`/`captureHold`/`releaseHold`，让 `accounts.frozen` 变成真数据；同时把 `withdraw_freeze` 收敛进 `LedgerType` |
| P1 | `placeBet` 的「扣款 + 插注单」合并成一个事务；日/周榜口径修正；成就改事件表；`/api/chase/*`、`/api/agent/*` 路由与前端追号面板 |
| P2 | 二级分佣；资金锁定型追号；返点 T+1 解冻 |

---

## 十、验收命令

```bash
# 1) 建表（幂等，可重复执行）
psql -U cnx -d cnx_prod -f sql/011_chase_agent_ledger.sql

# 2) 对账三连（都应返回 0 行）
psql -U cnx -d cnx_prod -c "SELECT * FROM v_ledger_reconcile WHERE drift <> 0;"
psql -U cnx -d cnx_prod -c "SELECT * FROM v_hold_reconcile  WHERE drift <> 0;"
psql -U cnx -d cnx_prod -c "SELECT * FROM v_rebate_reconcile WHERE rebate_paid > rake_amount;"

# 3) 类型检查（本机 node_modules 无 tsc 软链，直接调）
node node_modules/typescript/bin/tsc --noEmit

# 4) 单测：本机 vitest 缺 @rolldown/binding-win32 原生包（npm 可选依赖 bug），
#    需在 CI 或重装依赖后执行
rm -rf node_modules package-lock.json && npm i
npm run test
```

**手工验证三个幂等场景**
1. **结算重放**：结算到一半 kill 进程 → 重启让 `settleOverdueRounds` 重跑 → `ledger_entries` 中 `settle:{roundId}:payout:*` 各只有 1 条，`bets.payout` 不变。
2. **追号并发**：同一 tick 并发调两次 `runChaseScheduler` → `chase_plan_items` 该期只有 1 行，余额只扣一次。
3. **返点预算**：把某代理 `rebate_rate_bp` 调到 500、周期池子做小 → `v_rebate_reconcile` 里 `rebate_paid` 仍 `<= rake_amount`（自动缩放），日志出现「受服务费预算封顶」。
