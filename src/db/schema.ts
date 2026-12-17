import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

/** 用户表 */
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull(),
    passwordHash: text("password_hash").notNull(),
    nickname: text("nickname").notNull(),
    avatar: text("avatar"),
    // user | admin | ops | finance | observer | support | system | bot
    role: text("role").notNull().default("user"),
    // active | banned | shadow_banned | cooldown
    status: text("status").notNull().default("active"),
  realName: text("real_name"),
  idCard: text("id_card"),
  /**
   * 推广关系（直接上级）：`referred_by` 列存在于 users 表（sql/011 补建），
   * 但 cnx 用户无法通过 Drizzle 映射它（users 表 owner 是 postgres，ALTER 权限不足），
   * 此处不映射，agent.ts 改用原生 SQL 读写。
   */
  // unverified | pending | verified | rejected
  kycStatus: text("kyc_status").default("unverified"),
  kycSubmittedAt: timestamp("kyc_submitted_at", { withTimezone: true }),
  kycReviewedAt: timestamp("kyc_reviewed_at", { withTimezone: true }),
  kycReviewNote: text("kyc_review_note"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("users_username_uq").on(t.username),
    index("users_status_idx").on(t.status),
  ],
);

/** 实名认证扩展信息：绑定银行卡与投资保密协议电子签 */
export const kycDetails = pgTable("kyc_details", {
  userId: integer("user_id").primaryKey(),
  bankName: text("bank_name"),
  bankCard: text("bank_card"),
  agreementSignedAt: timestamp("agreement_signed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** 额度账户（账户额度 账户额度） */
export const accounts = pgTable("accounts", {
  userId: integer("user_id").primaryKey(),
  balance: bigint("balance", { mode: "number" }).notNull().default(0),
  frozen: bigint("frozen", { mode: "number" }).notNull().default(0),
  lifetimeGrant: bigint("lifetime_grant", { mode: "number" }).notNull().default(0),
  lifetimeRake: bigint("lifetime_rake", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** 额度流水 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    // bet | payout | refund | rake | adjust | signin | task | grant | absorb | rebate
    type: text("type").notNull(),
    refId: text("ref_id"),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    remark: text("remark").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ledger_user_idx").on(t.userId),
    index("ledger_created_idx").on(t.createdAt),
  ],
);

/** 演算周期 */
export const rounds = pgTable(
  "rounds",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    assetSymbol: text("asset_symbol").notNull().default("EEI-CN-SZ"),
    // 1m | 5m | 10m | 15m | 30m
    periodType: text("period_type").notNull().default("5m"),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    lockTime: timestamp("lock_time", { withTimezone: true }).notNull(),
    settleTime: timestamp("settle_time", { withTimezone: true }).notNull(),
    // betting | locked | settling | settled | cancelled
    status: text("status").notNull().default("betting"),
    totalPool: bigint("total_pool", { mode: "number" }).notNull().default(0),
    upPool: bigint("up_pool", { mode: "number" }).notNull().default(0),
    downPool: bigint("down_pool", { mode: "number" }).notNull().default(0),
    rakeRate: real("rake_rate").notNull().default(0.05),
    rakeAmount: bigint("rake_amount", { mode: "number" }).notNull().default(0),
    // up | down | draw | void
    result: text("result"),
    // rule_a | rule_b | admin_override | collector_gap | cancelled
    resultSource: text("result_source"),
    settleCar: jsonb("settle_car").$type<number[]>(),
    /** 本期各玩法口径快照（direction/parity/size/digit/combo + composite/prevComposite），审计用 */
    playResults: jsonb("play_results").$type<Record<string, unknown>>(),
    /** 竞标模式：本期可调负荷需求（kW） */
    demandKw: integer("demand_kw").notNull().default(0),
    /** 竞标模式：已投标量（kW） */
    bidKw: bigint("bid_kw", { mode: "number" }).notNull().default(0),
    /** 竞标模式：清算价（元/kW） */
    clearingPrice: real("clearing_price"),
    /** 竞标模式：中标量（kW） */
    awardedKw: bigint("awarded_kw", { mode: "number" }).notNull().default(0),
    /** 竞标模式：实际削减量（kW） */
    actualCutKw: bigint("actual_cut_kw", { mode: "number" }).notNull().default(0),
    /** 竞标模式：履约率（万分位） */
    performanceBp: integer("performance_bp"),
    /** 板块竞标：本期榜单（10 个板块的分数与变化） */
    sectorRanking: jsonb("sector_ranking").$type<{ key: string; label: string; value: number; delta: number; rank: number }[]>(),
    /** 板块竞标：本期中标板块（前 5 名） */
    sectorWinners: text("sector_winners").array().notNull().default(sql`'{}'::text[]`),
    /** 板块竞标：龙头板块 */
    sectorLeader: text("sector_leader"),
    /** 板块竞标：开奖时刻与实际耗时（毫秒） */
    drawAt: timestamp("draw_at", { withTimezone: true }),
    drawMs: integer("draw_ms"),
    participants: integer("participants").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("rounds_code_uq").on(t.code),
    index("rounds_status_idx").on(t.status),
    index("rounds_start_idx").on(t.startTime),
    index("rounds_period_idx").on(t.periodType),
  ],
);

/** 投资份额 */
export const bets = pgTable(
  "bets",
  {
    id: serial("id").primaryKey(),
    roundId: integer("round_id").notNull(),
    userId: integer("user_id").notNull(),
    // up | down
    side: text("side").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    payout: bigint("payout", { mode: "number" }).notNull().default(0),
    // open | won | lost | refunded | absorbed
    status: text("status").notNull().default("open"),
    isFake: boolean("is_fake").notNull().default(false),
    // legacy | direction | parity | size | digit | combo（投资模式 v2 玩法矩阵）
    playType: text("play_type").notNull().default("legacy"),
    // up | down | odd | even | big | small | d0..d9 | up_odd ...（legacy 时等于 side）
    playKey: text("play_key"),
    // pari | fixed
    oddsMode: text("odds_mode").notNull().default("pari"),
    odds: real("odds").notNull().default(0),
    /** 落注幂等键：chase:{planId}:{seq} / api 请求键。唯一索引挡住重复扣款 */
    idemKey: text("idem_key"),
    /** 竞标模式：报价（元/kW） */
    bidPrice: real("bid_price"),
    /** 竞标模式：中标量（kW） */
    awardedKw: bigint("awarded_kw", { mode: "number" }).notNull().default(0),
    /** 竞标模式：本期清算价（元/kW） */
    clearingPrice: real("clearing_price"),
    /** 竞标模式：履约保证金凭据键（fund_holds.idem_key） */
    bondIdem: text("bond_idem"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("bets_round_idx").on(t.roundId),
    index("bets_user_idx").on(t.userId),
    index("bets_created_idx").on(t.createdAt),
    index("bets_round_play_idx").on(t.roundId, t.playType),
    uniqueIndex("bets_idem_uq").on(t.idemKey),
  ],
);

/** 周期结算记录 */
export const roundSettlements = pgTable(
  "round_settlements",
  {
    id: serial("id").primaryKey(),
    roundId: integer("round_id").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    windowEnd: timestamp("window_end", { withTimezone: true }).notNull(),
    settlementCar: jsonb("settlement_car").$type<number[]>(),
    settlementOnlinetime: timestamp("settlement_onlinetime", { withTimezone: true }),
    settlementOnlineCount: bigint("settlement_online_count", { mode: "number" }),
    result: text("result").notNull(),
    resultSource: text("result_source").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("round_settlements_round_idx").on(t.roundId)],
);

/** 采集数据（能源生态指数 EEI） */
export const carResults = pgTable(
  "car_results",
  {
    id: serial("id").primaryKey(),
    onlinetime: timestamp("onlinetime", { withTimezone: true }).notNull(),
    car: jsonb("car").$type<number[]>().notNull(),
    onlineCount: bigint("online_count", { mode: "number" }),
    hashValue: text("hash_value"),
    source: text("source").notNull().default("es77"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("car_onlinetime_uq").on(t.onlinetime), index("car_created_idx").on(t.createdAt)],
);

/** 管理操作日志 */
export const adminLogs = pgTable(
  "admin_logs",
  {
    id: serial("id").primaryKey(),
    adminId: integer("admin_id"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull().default(""),
    targetId: text("target_id").notNull().default(""),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("admin_logs_created_idx").on(t.createdAt)],
);

/** 公告 */
export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  // info | warning | maintenance | signal
  type: text("type").notNull().default("info"),
  // draft | published | offline
  status: text("status").notNull().default("published"),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** 成就 */
export const achievements = pgTable("achievements", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull().default("◎"),
  condition: jsonb("condition").$type<{ metric: string; op: string; value: number }>().notNull(),
  reward: bigint("reward", { mode: "number" }).notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const userAchievements = pgTable(
  "user_achievements",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    achievementCode: text("achievement_code").notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("user_ach_uq").on(t.userId, t.achievementCode)],
);

/** 会话 */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** 任务 */
export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  reward: bigint("reward", { mode: "number" }).notNull().default(0),
  metric: text("metric").notNull().default("manual"),
  target: integer("target").notNull().default(1),
  active: boolean("active").notNull().default(true),
});

export const userTasks = pgTable(
  "user_tasks",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    taskCode: text("task_code").notNull(),
    dateKey: text("date_key").notNull(),
    progress: integer("progress").notNull().default(0),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("user_tasks_uq").on(t.userId, t.taskCode, t.dateKey)],
);

/** 能源指数研判 */
export const signals = pgTable(
  "signals",
  {
    id: serial("id").primaryKey(),
    roundId: integer("round_id").notNull(),
    roundCode: text("round_code").notNull(),
    direction: text("direction").notNull(),
    confidence: real("confidence").notNull(),
    factors: jsonb("factors")
      .$type<{ key: string; label: string; value: number }[]>()
      .notNull()
      .default([]),
    latencyMs: real("latency_ms").notNull().default(0),
    accuracy: real("accuracy").notNull().default(51.3),
    template: text("template").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("signals_round_idx").on(t.roundId)],
);

/** 星云运行日志（终端） */
export const terminalLogs = pgTable(
  "terminal_logs",
  {
    id: serial("id").primaryKey(),
    ts: timestamp("ts", { withTimezone: true }).defaultNow().notNull(),
    level: text("level").notNull().default("info"),
    module: text("module").notNull().default("系统"),
    message: text("message").notNull(),
  },
  (t) => [index("terminal_ts_idx").on(t.ts)],
);

/** 平台配置 */
export const platformConfig = pgTable("platform_config", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** 结果覆盖指令 */
export const resultOverrides = pgTable(
  "result_overrides",
  {
    id: serial("id").primaryKey(),
    roundId: integer("round_id"),
    roundCode: text("round_code"),
    direction: text("direction").notNull(),
    note: text("note").notNull().default(""),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("overrides_round_idx").on(t.roundId)],
);

/** 采集健康度 */
export const collectorRuns = pgTable(
  "collector_runs",
  {
    id: serial("id").primaryKey(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    ok: boolean("ok").notNull().default(true),
    records: integer("records").notNull().default(0),
    latencyMs: integer("latency_ms").notNull().default(0),
    error: text("error"),
  },
  (t) => [index("collector_runs_idx").on(t.startedAt)],
);

/** 文案配置表 — 管理端可动态修改所有用户可见文案 */
export const contentConfigs = pgTable(
  "content_configs",
  {
    id: serial("id").primaryKey(),
    key: text("key").notNull().unique(),
    value: text("value").notNull(),
    category: text("category").notNull().default("platform"),
    description: text("description"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("content_configs_key_uq").on(t.key),
    index("content_configs_category_idx").on(t.category),
  ],
);

/** 充值记录 */
export const deposits = pgTable(
  "deposits",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    // pending | approved | rejected
    status: text("status").notNull().default("pending"),
    paymentMethod: text("payment_method").notNull().default("bank_transfer"),
    paymentProof: text("payment_proof"),
    remark: text("remark"),
    reviewedBy: integer("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("deposits_user_idx").on(t.userId),
    index("deposits_status_idx").on(t.status),
    index("deposits_created_idx").on(t.createdAt),
  ],
);

/** 提现记录 */
export const withdrawals = pgTable(
  "withdrawals",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    fee: bigint("fee", { mode: "number" }).notNull().default(0),
    actualAmount: bigint("actual_amount", { mode: "number" }).notNull(),
    // pending | approved | rejected | paid
    status: text("status").notNull().default("pending"),
    withdrawAccount: text("withdraw_account").notNull(),
    withdrawName: text("withdraw_name").notNull(),
    remark: text("remark"),
    reviewedBy: integer("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("withdrawals_user_idx").on(t.userId),
    index("withdrawals_status_idx").on(t.status),
    index("withdrawals_created_idx").on(t.createdAt),
  ],
);


/** 用户通知 */
export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    type: text("type").notNull().default("info"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId),
    index("notifications_read_idx").on(t.isRead),
  ],
);


/** 前端错误日志 */
export const errorLogs = pgTable(
  "error_logs",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id"),
    message: text("message").notNull(),
    stack: text("stack"),
    url: text("url").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("error_logs_created_idx").on(t.createdAt),
    index("error_logs_user_idx").on(t.userId),
  ],
);

/** 登录尝试记录（用于暴力破解限流） */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    ip: varchar("ip", { length: 45 }).notNull(),
    username: varchar("username", { length: 50 }),
    success: boolean("success").notNull().default(false),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("login_attempts_ip_idx").on(t.ip),
    index("login_attempts_created_idx").on(t.createdAt),
  ],
);

/** 短信验证码（5 分钟 TTL，最多尝试 5 次） */
export const smsCodes = pgTable(
  "sms_codes",
  {
    id: serial("id").primaryKey(),
    phone: varchar("phone", { length: 20 }).notNull(),
    codeHash: text("code_hash").notNull(),
    provider: text("provider").notNull().default("mock"),
    attempts: integer("attempts").notNull().default(0),
    /** 登录成功时记录命中的用户，审计用 */
    consumedBy: integer("consumed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
  },
  (t) => [
    index("sms_codes_phone_idx").on(t.phone),
    index("sms_codes_expires_idx").on(t.expiresAt),
  ],
);

/** 短信发送节流（同手机号 60 秒内只发一次） */
export const smsThrottle = pgTable(
  "sms_throttle",
  {
    phone: varchar("phone", { length: 20 }).primaryKey(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  },
);

/** 用户手机号映射表（users 表归 postgres 所有，cnx 无法 ALTER；独立表由 cnx 自建） */
export const userPhones = pgTable(
  "user_phones",
  {
    userId: integer("user_id").primaryKey(),
    phone: varchar("phone", { length: 20 }).notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("user_phones_phone_idx").on(t.phone)],
);

/* ============================================================
 * 边界补全（sql/011_chase_agent_ledger.sql）
 * 追号 = 订单源，代理返点 = 收益分配，均不直接写 bets / accounts
 * ============================================================ */

/** 追号计划：只描述"接下来几期怎么下"，落注仍走 RoundEngine.placeBet */
export const chasePlans = pgTable(
  "chase_plans",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    periodType: text("period_type").notNull().default("5m"),
    // up | down
    side: text("side").notNull(),
    baseAmount: bigint("base_amount", { mode: "number" }).notNull(),
    // flat | martingale | fibonacci
    multiplierPolicy: text("multiplier_policy").notNull().default("flat"),
    totalPeriods: integer("total_periods").notNull(),
    executedPeriods: integer("executed_periods").notNull().default(0),
    stopOnWin: boolean("stop_on_win").notNull().default(true),
    // active | paused | won_stop | completed | stopped | failed
    status: text("status").notNull().default("active"),
    lastRoundId: integer("last_round_id"),
    stopReason: text("stop_reason"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("chase_plans_run_idx").on(t.status, t.periodType, t.id),
    index("chase_plans_user_idx").on(t.userId, t.status),
  ],
);

/** 追号明细：(planId, seq) 唯一 —— 第 N 期物理上只可能落注一次 */
export const chasePlanItems = pgTable(
  "chase_plan_items",
  {
    id: serial("id").primaryKey(),
    planId: integer("plan_id").notNull(),
    seq: integer("seq").notNull(),
    roundId: integer("round_id"),
    betId: integer("bet_id"),
    amount: bigint("amount", { mode: "number" }).notNull().default(0),
    // pending | placed | skipped | failed
    status: text("status").notNull().default("pending"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("chase_items_plan_seq_uq").on(t.planId, t.seq),
    index("chase_items_round_idx").on(t.roundId),
  ],
);

/** 推广节点档案（返点费率随档位） */
export const agentProfiles = pgTable(
  "agent_profiles",
  {
    userId: integer("user_id").primaryKey(),
    agentCode: text("agent_code").notNull(),
    tier: text("tier").notNull().default("bronze"),
    /** 万分位：30 = 0.30% */
    rebateRateBp: integer("rebate_rate_bp").notNull().default(30),
    parentUserId: integer("parent_user_id"),
    // active | suspended
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("agent_profiles_code_uq").on(t.agentCode)],
);

/** 返点流水：只增不改，(roundId, betId) 唯一 = 一张注单只返一次 */
export const agentRebates = pgTable(
  "agent_rebates",
  {
    id: serial("id").primaryKey(),
    agentUserId: integer("agent_user_id").notNull(),
    fromUserId: integer("from_user_id").notNull(),
    roundId: integer("round_id").notNull(),
    betId: integer("bet_id").notNull(),
    baseAmount: bigint("base_amount", { mode: "number" }).notNull(),
    rateBp: integer("rate_bp").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    level: integer("level").notNull().default(1),
    idemKey: text("idem_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("agent_rebates_idem_uq").on(t.idemKey),
    uniqueIndex("agent_rebates_bet_uq").on(t.roundId, t.betId),
    index("agent_rebates_agent_idx").on(t.agentUserId, t.createdAt),
  ],
);

/** 资金冻结凭据（提现 / 追号预留 / 风控锁定），与 accounts.frozen 对账 */
export const fundHolds = pgTable(
  "fund_holds",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    // withdraw | chase | lock
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull().default(""),
    amount: bigint("amount", { mode: "number" }).notNull(),
    // held | released | captured
    status: text("status").notNull().default("held"),
    idemKey: text("idem_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("fund_holds_idem_uq").on(t.idemKey),
    index("fund_holds_user_idx").on(t.userId, t.status),
  ],
);

/* ============================================================
 * 投资模式 v2：托管跟投（sql/012_invest_model.sql）
 * 长周期层：认购 → 月度节能分成 → 到期还本，全部走 postLedger 幂等入账
 * ============================================================ */

/** 托管项目（园区节能改造标的） */
/** 节能托管每日种子进度计划：项目创建时一次性写好每天涨到满员的金额 */
export const hostingSeedPlans = pgTable(
  "hosting_seed_plans",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull(),
    /** YYYY-MM-DD（Asia/Shanghai） */
    planDate: text("plan_date").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("hosting_seed_plans_product_date_uq").on(t.productId, t.planDate),
    index("hosting_seed_plans_pending_idx").on(t.appliedAt),
  ],
);

export const hostingProducts = pgTable(
  "hosting_products",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    siteName: text("site_name").notNull(),
    /** 一句话卖点 */
    tagline: text("tagline").notNull().default(""),
    /** 基准月能耗 kWh（改造前 12 个月均值） */
    baselineKwhMonth: bigint("baseline_kwh_month", { mode: "number" }).notNull(),
    /** 目标节能率，万分位：1200 = 12% */
    targetRateBp: integer("target_rate_bp").notNull(),
    /** 投资人分成比例，万分位：6000 = 60% */
    investorShareBp: integer("investor_share_bp").notNull(),
    /** 备案电价，分/kWh */
    unitPriceFen: integer("unit_price_fen").notNull().default(65),
    /** 基准期 HDD/CDD 与修正系数 */
    hddRef: integer("hdd_ref").notNull().default(0),
    cddRef: integer("cdd_ref").notNull().default(0),
    alpha: real("alpha").notNull().default(0.55),
    beta: real("beta").notNull().default(0.35),
    termDays: integer("term_days").notNull().default(90),
    minAmount: bigint("min_amount", { mode: "number" }).notNull().default(10000),
    totalQuota: bigint("total_quota", { mode: "number" }).notNull(),
    raised: bigint("raised", { mode: "number" }).notNull().default(0),
    /** 种子进度是否暂停（暂停后每日进度计划不再自动注入） */
    seedPaused: boolean("seed_paused").notNull().default(false),
    /** low | mid | high */
    riskLevel: text("risk_level").notNull().default("mid"),
    // funding | running | matured | terminated
    status: text("status").notNull().default("funding"),
    /** fcfs = 先到先得；auction = 额度竞价（按溢价分配） */
    allocationMode: text("allocation_mode").notNull().default("fcfs"),
    /** 竞价截止时间（仅 auction 模式使用） */
    bidDeadline: timestamp("bid_deadline", { withTimezone: true }),
    startAt: timestamp("start_at", { withTimezone: true }),
    endAt: timestamp("end_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("hosting_products_code_uq").on(t.code),
    index("hosting_products_status_idx").on(t.status, t.id),
  ],
);

/** 认购份额：一笔钱对应一条，idem_key 幂等 */
export const hostingSubscriptions = pgTable(
  "hosting_subscriptions",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull(),
    userId: integer("user_id").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    // active | matured | terminated
    // active | pending_bid | matured | terminated | refunded
    status: text("status").notNull().default("active"),
    /** 额度溢价（万分位）：200 = 2% */
    premiumBp: integer("premium_bp").notNull().default(0),
    /** 竞价清算后实际分配到的额度 */
    allocatedAmount: bigint("allocated_amount", { mode: "number" }).notNull().default(0),
    /** 竞价保证金的 fund_holds 幂等键 */
    holdIdem: text("hold_idem"),
    lockedUntil: timestamp("locked_until", { withTimezone: true }).notNull(),
    idemKey: text("idem_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("hosting_subs_idem_uq").on(t.idemKey),
    index("hosting_subs_user_idx").on(t.userId, t.status),
    index("hosting_subs_product_idx").on(t.productId, t.status),
  ],
);

/** 月度考核期：一期一条，(product_id, period_key) 唯一 = 重算幂等 */
export const hostingPeriods = pgTable(
  "hosting_periods",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id").notNull(),
    /** YYYY-MM */
    periodKey: text("period_key").notNull(),
    baselineKwh: bigint("baseline_kwh", { mode: "number" }).notNull(),
    actualKwh: bigint("actual_kwh", { mode: "number" }).notNull(),
    savingKwh: bigint("saving_kwh", { mode: "number" }).notNull(),
    savingRateBp: integer("saving_rate_bp").notNull(),
    unitPriceFen: integer("unit_price_fen").notNull(),
    savingAmount: bigint("saving_amount", { mode: "number" }).notNull(),
    investorPool: bigint("investor_pool", { mode: "number" }).notNull(),
    platformShare: bigint("platform_share", { mode: "number" }).notNull(),
    kpiFactorBp: integer("kpi_factor_bp").notNull().default(10_000),
    // met | near | miss
    kpiTier: text("kpi_tier").notNull().default("met"),
    payoutCount: integer("payout_count").notNull().default(0),
    // meter | derived
    source: text("source").notNull().default("derived"),
    // pending | settled
    status: text("status").notNull().default("pending"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("hosting_periods_uq").on(t.productId, t.periodKey),
    index("hosting_periods_product_idx").on(t.productId, t.periodKey),
  ],
);

/** 分红流水：只增不改，idem_key 唯一 */
export const hostingPayouts = pgTable(
  "hosting_payouts",
  {
    id: serial("id").primaryKey(),
    periodId: integer("period_id").notNull(),
    subscriptionId: integer("subscription_id").notNull(),
    userId: integer("user_id").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    idemKey: text("idem_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("hosting_payouts_idem_uq").on(t.idemKey),
    index("hosting_payouts_user_idx").on(t.userId, t.createdAt),
  ],
);

/**
 * 板块竞标押注（10 选 5）
 *
 * 与 bets 分开存：bets 是需求响应竞价的旧结构，sector_bets 是新玩法的干净表。
 * 一个用户一期最多 5 条（唯一索引兜底）。
 */
export const sectorBets = pgTable(
  "sector_bets",
  {
    id: serial("id").primaryKey(),
    roundId: integer("round_id").notNull(),
    userId: integer("user_id").notNull(),
    sectorKey: text("sector_key").notNull(),
    stake: bigint("stake", { mode: "number" }).notNull(),
    odds: real("odds").notNull().default(1.95),
    status: text("status").notNull().default("open"),
    payout: bigint("payout", { mode: "number" }).notNull().default(0),
    idemKey: text("idem_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("sector_bets_idem_uq").on(t.idemKey),
    uniqueIndex("sector_bets_round_user_sector_uq").on(t.roundId, t.userId, t.sectorKey),
  ],
);

/** 短信发送记录：用于模拟短信通道的手机号/小时与 IP 配额防护 */
export const smsSendLogs = pgTable(
  "sms_send_logs",
  {
    id: serial("id").primaryKey(),
    phone: varchar("phone", { length: 20 }).notNull(),
    ip: varchar("ip", { length: 64 }).notNull().default("unknown"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("sms_send_logs_phone_idx").on(t.phone, t.createdAt),
    index("sms_send_logs_ip_idx").on(t.ip, t.createdAt),
    index("sms_send_logs_created_idx").on(t.createdAt),
  ],
);

/** 客户端在线客服会话：登录用户按 userId 归属，未登录访客按 visitorKey 归属 */
export const supportConversations = pgTable(
  "support_conversations",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id"),
    visitorKey: varchar("visitor_key", { length: 64 }),
    // open=待客服回复 / replied=客服已回复 / closed=已关闭
    status: text("status").notNull().default("open"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("support_conversations_user_idx").on(t.userId),
    index("support_conversations_visitor_idx").on(t.visitorKey),
    index("support_conversations_updated_idx").on(t.updatedAt),
  ],
);

/** 客服消息 */
export const supportMessages = pgTable(
  "support_messages",
  {
    id: serial("id").primaryKey(),
    conversationId: integer("conversation_id").notNull(),
    // user | support
    senderRole: text("sender_role").notNull(),
    senderId: integer("sender_id"),
    content: text("content").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("support_messages_conversation_idx").on(t.conversationId, t.createdAt)],
);
