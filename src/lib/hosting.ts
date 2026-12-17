import { and, asc, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  hostingPeriods,
  hostingPayouts,
  hostingProducts,
  hostingSeedPlans,
  hostingSubscriptions,
  users,
} from "@/db/schema";
import { holdFunds, postLedger, releaseHold } from "./ledger";
import { assertDailyBudget } from "./budget";
import { getConfig } from "./config";
import { logTerminal } from "./logs";

/**
 * 托管跟投（投资模式 v2 的 L3 长周期层）
 *
 * 原型来自能源费用托管（合同能源管理 / EMC，国管节能〔2022〕287 号那套口径）：
 *   投资人认购园区节能改造项目的份额 → 项目按月度考核 → 节约电费按约定比例分成 →
 *   到期返还本金。它不是"固定利息理财"，收益只来自真实节约量，因此必须解决三件事：
 *
 *   1) 基准线怎么定、怎么修 —— 用 HDD/CDD 回归修正，否则暖冬/冷夏会让节能率虚高。
 *   2) 节约怎么算 —— saving = max(0, baselineCorr − actual)，单价取项目备案电价。
 *   3) KPI 不达标怎么分 —— 三档系数（达标 100%、接近 80%、严重不达标 50%），
 *      不做"保本保息"，避免变成资金池。
 *
 * 所有金额单位：账户额度（1 额度 = 1 分钱等值口径，与平台其余模块一致，取整向下）。
 * 所有写钱动作走 postLedger 并带幂等键：
 *   认购   hosting:subscribe:{subscriptionId}
 *   分红   hosting:yield:{periodId}:{subscriptionId}
 *   还本   hosting:principal:{subscriptionId}
 */

/** HDD/CDD 基准修正系数（ASHRAE Option C 的简化版，α/β 可由项目历史回归替换） */
export const DEFAULT_ALPHA = 0.55;
export const DEFAULT_BETA = 0.35;

/** KPI 三档：达标 ≥100%、接近 ≥80%、其余 50% */
export const KPI_TIERS = [
  { key: "met", minBp: 10_000, factorBp: 10_000, label: "达标" },
  { key: "near", minBp: 8_000, factorBp: 8_000, label: "接近达标" },
  { key: "miss", minBp: 0, factorBp: 5_000, label: "未达标" },
] as const;

/**
 * 基准修正：E_base_corr = E_base × [1 + α·(HDD_r−HDD_b)/HDD_b + β·(CDD_r−CDD_b)/CDD_b]
 * 分母为 0 时该项按 0 处理（无采暖/制冷负荷的项目不受该项影响）。
 */
export function correctedBaseline(input: {
  baselineKwh: number;
  hddRef: number;
  hddCur: number;
  cddRef: number;
  cddCur: number;
  alpha?: number;
  beta?: number;
}): number {
  const alpha = input.alpha ?? DEFAULT_ALPHA;
  const beta = input.beta ?? DEFAULT_BETA;
  const hddTerm = input.hddRef > 0 ? (alpha * (input.hddCur - input.hddRef)) / input.hddRef : 0;
  const cddTerm = input.cddRef > 0 ? (beta * (input.cddCur - input.cddRef)) / input.cddRef : 0;
  const factor = Math.max(0.5, Math.min(1.5, 1 + hddTerm + cddTerm));
  return Math.round(input.baselineKwh * factor);
}

/** KPI 系数（万分位）：节能率 ≥ 目标 → 100%，≥80% 目标 → 80%，否则 50% */
export function kpiFactorBp(actualRateBp: number, targetRateBp: number): { factorBp: number; tier: string; label: string } {
  if (targetRateBp <= 0) return { factorBp: 10_000, tier: "met", label: "无 KPI 约束" };
  const ratioBp = Math.floor((actualRateBp * 10_000) / targetRateBp);
  for (const tier of KPI_TIERS) {
    if (ratioBp >= tier.minBp) return { factorBp: tier.factorBp, tier: tier.key, label: tier.label };
  }
  return { factorBp: KPI_TIERS[KPI_TIERS.length - 1].factorBp, tier: "miss", label: "未达标" };
}

export type PeriodSplit = {
  baselineKwh: number;
  actualKwh: number;
  savingKwh: number;
  savingRateBp: number;
  unitPriceFen: number;
  savingAmount: number;
  kpiFactorBp: number;
  kpiTier: string;
  kpiLabel: string;
  investorPool: number;
  platformShare: number;
};

/**
 * 一期节约量拆分（纯函数）。
 * investorPool = 节约电费 × 投资分成比例 × KPI 系数；剩余归平台（改造方）。
 * savingAmount 的单位是「分」，平台内部 1 账户额度 = 1 分，所以直接当额度用。
 */
export function splitPeriodSaving(input: {
  baselineKwh: number;
  actualKwh: number;
  unitPriceFen: number;
  investorShareBp: number;
  targetRateBp: number;
}): PeriodSplit {
  const savingKwh = Math.max(0, input.baselineKwh - input.actualKwh);
  const savingRateBp = input.baselineKwh > 0 ? Math.floor((savingKwh * 10_000) / input.baselineKwh) : 0;
  const savingAmount = Math.floor((savingKwh * input.unitPriceFen) / 1);
  const kpi = kpiFactorBp(savingRateBp, input.targetRateBp);
  const grossInvestor = Math.floor((savingAmount * Math.min(10_000, Math.max(0, input.investorShareBp))) / 10_000);
  const investorPool = Math.floor((grossInvestor * kpi.factorBp) / 10_000);
  return {
    baselineKwh: input.baselineKwh,
    actualKwh: input.actualKwh,
    savingKwh,
    savingRateBp,
    unitPriceFen: input.unitPriceFen,
    savingAmount,
    kpiFactorBp: kpi.factorBp,
    kpiTier: kpi.tier,
    kpiLabel: kpi.label,
    investorPool,
    platformShare: savingAmount - investorPool,
  };
}

/**
 * 按认购份额比例分配（纯函数，最大余数法）。
 * 不做浮点累加，避免 1 额度在几百个份额之间被四舍五入吃掉 —— 资金类分配必须可对账：
 *   Σ payout 必须 ≤ pool，且误差为 0。
 */
export function allocateByShare(
  pool: number,
  subscriptions: { id: number; userId: number; amount: number }[],
): { subscriptionId: number; userId: number; amount: number }[] {
  const total = subscriptions.reduce((a, s) => a + s.amount, 0);
  if (pool <= 0 || total <= 0 || !subscriptions.length) return [];
  const base = subscriptions.map((s) => {
    const exact = (pool * s.amount) / total;
    return { subscriptionId: s.id, userId: s.userId, amount: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let assigned = base.reduce((a, b) => a + b.amount, 0);
  let left = pool - assigned;
  // 余数从大到小补 1，直到分完（left < 订阅数）
  const order = [...base].sort((a, b) => b.remainder - a.remainder || a.subscriptionId - b.subscriptionId);
  for (const row of order) {
    if (left <= 0) break;
    row.amount += 1;
    left -= 1;
    assigned += 1;
  }
  return base.map((b) => ({ subscriptionId: b.subscriptionId, userId: b.userId, amount: b.amount }));
}

/** 由「实际用电」反推的派生接口：P1 接真实表计时把这里替换掉即可 */
export type MeterSource = {
  actualKwh?: number;
  hddCur?: number;
  cddCur?: number;
  source?: string;
};

/** 种子认购使用的平台账户 */
const HOSTING_SEED_USERNAME = "__hosting_seed__";
/** 默认 30 天从当前进度涨到满员，可用环境变量 HOSTING_SEED_DAYS 调整 */
function hostingSeedDays(): number {
  const n = Number(process.env.HOSTING_SEED_DAYS ?? 30);
  return Number.isFinite(n) && n >= 3 && n <= 180 ? Math.floor(n) : 30;
}

/** Asia/Shanghai 日期键 YYYY-MM-DD */
function shanghaiDateKey(date = new Date()): string {
  return new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

async function ensureHostingSeedUser(): Promise<number> {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, HOSTING_SEED_USERNAME))
    .limit(1);
  if (existing[0]) return existing[0].id;
  const created = await db
    .insert(users)
    .values({
      username: HOSTING_SEED_USERNAME,
      passwordHash: "system",
      nickname: "平台种子认购",
      role: "system",
      status: "active",
    })
    .onConflictDoNothing({ target: users.username })
    .returning({ id: users.id });
  if (created[0]) return created[0].id;
  const again = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, HOSTING_SEED_USERNAME))
    .limit(1);
  return again[0].id;
}

/**
 * 项目创建时一次性写好从当前进度到满员的每日进度计划。
 * 已有计划则直接返回；计划只在后台生成，不依赖请求时临时计算。
 */
export async function ensureHostingSeedPlan(
  product: {
    id: number;
    status: string;
    raised: number;
    totalQuota: number;
  },
  options?: { days?: number; reset?: boolean },
): Promise<void> {
  if (product.status === "matured" || product.status === "terminated") return;
  if (product.raised >= product.totalQuota) return;
  let planStart = new Date();
  if (options?.reset) {
    await db
      .delete(hostingSeedPlans)
      .where(and(eq(hostingSeedPlans.productId, product.id), isNull(hostingSeedPlans.appliedAt)));
    // 重置剩余计划时从「已执行的最大日期之后」开始，避免与已执行行日期冲突丢失额度
    const [lastApplied] = await db
      .select({ maxDate: sql<string | null>`max(${hostingSeedPlans.planDate})` })
      .from(hostingSeedPlans)
      .where(eq(hostingSeedPlans.productId, product.id));
    const todayKey = shanghaiDateKey(planStart);
    if (lastApplied?.maxDate && lastApplied.maxDate >= todayKey) {
      planStart = new Date(new Date(`${lastApplied.maxDate}T00:00:00+08:00`).getTime() + 86_400_000);
    }
  } else {
    const hasPlan = await db
      .select({ id: hostingSeedPlans.id })
      .from(hostingSeedPlans)
      .where(eq(hostingSeedPlans.productId, product.id))
      .limit(1);
    if (hasPlan.length) return;
  }

  const remaining = Math.max(0, product.totalQuota - product.raised);
  if (remaining <= 0) return;
  const requested = Number(options?.days ?? hostingSeedDays());
  const days = Number.isFinite(requested) && requested >= 3 && requested <= 180 ? Math.floor(requested) : hostingSeedDays();
  // 预写每日权重：前低后高并带少量随机，保证每天都有增量，最后一天刚好补齐到满额
  const weights = Array.from(
    { length: days },
    (_, i) => 0.7 + (i / Math.max(1, days - 1)) * 0.9 + Math.random() * 0.35,
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let allocated = 0;
  const rows = weights.map((weight, i) => {
    const isLast = i === days - 1;
    const amount = isLast ? remaining - allocated : Math.max(1, Math.floor((remaining * weight) / totalWeight));
    allocated += amount;
    return {
      productId: product.id,
      planDate: shanghaiDateKey(new Date(planStart.getTime() + i * 86_400_000)),
      amount,
    };
  });
  await db.insert(hostingSeedPlans).values(rows).onConflictDoNothing();
}

/** 应用单日种子计划行（幂等：种子认购 idemKey 唯一） */
async function applySeedPlanRow(
  productId: number,
  row: typeof hostingSeedPlans.$inferSelect,
  now: Date,
  seedUserId: number,
): Promise<{ added: number; full: boolean }> {
  const [fresh] = await db
    .select({
      raised: hostingProducts.raised,
      totalQuota: hostingProducts.totalQuota,
      status: hostingProducts.status,
      termDays: hostingProducts.termDays,
      endAt: hostingProducts.endAt,
    })
    .from(hostingProducts)
    .where(eq(hostingProducts.id, productId))
    .limit(1);
  if (!fresh || fresh.status !== "funding") return { added: 0, full: false };

  const remaining = Math.max(0, fresh.totalQuota - fresh.raised);
  const amount = Math.min(row.amount, remaining);
  let added = 0;
  if (amount > 0) {
    const lockedUntil = fresh.endAt ?? new Date(now.getTime() + fresh.termDays * 86_400_000);
    const inserted = await db
      .insert(hostingSubscriptions)
      .values({
        productId,
        userId: seedUserId,
        amount,
        status: "active",
        lockedUntil,
        idemKey: `hosting:seed:${productId}:${row.planDate}`,
      })
      .onConflictDoNothing({ target: hostingSubscriptions.idemKey })
      .returning({ id: hostingSubscriptions.id });
    if (inserted.length) {
      await db
        .update(hostingProducts)
        .set({ raised: sql`${hostingProducts.raised} + ${amount}` })
        .where(eq(hostingProducts.id, productId));
      added = amount;
    }
  }
  const full = fresh.raised + amount >= fresh.totalQuota;
  if (full) {
    await db.update(hostingProducts).set({ status: "running" }).where(eq(hostingProducts.id, productId));
  }
  await db.update(hostingSeedPlans).set({ appliedAt: now }).where(eq(hostingSeedPlans.id, row.id));
  return { added, full };
}

/**
 * 按每日计划注入种子认购，把项目募资进度向满员推进。
 * 每天只推进到当天计划日期；真实用户认购照常叠加，达到总额度后状态自动切到 running。
 */
export async function applyHostingSeedProgress(now = new Date()): Promise<number> {
  const products = await db
    .select({
      id: hostingProducts.id,
      status: hostingProducts.status,
      raised: hostingProducts.raised,
      totalQuota: hostingProducts.totalQuota,
      seedPaused: hostingProducts.seedPaused,
    })
    .from(hostingProducts)
    .where(eq(hostingProducts.status, "funding"));
  if (!products.length) return 0;

  const today = shanghaiDateKey(now);
  let seedUserId: number | null = null;
  let totalAdded = 0;

  for (const product of products) {
    if (product.raised >= product.totalQuota || product.seedPaused) continue;
    await ensureHostingSeedPlan(product);
    const dueRows = await db
      .select()
      .from(hostingSeedPlans)
      .where(
        and(
          eq(hostingSeedPlans.productId, product.id),
          isNull(hostingSeedPlans.appliedAt),
          lte(hostingSeedPlans.planDate, today),
        ),
      )
      .orderBy(asc(hostingSeedPlans.planDate));
    if (!dueRows.length) continue;
    if (seedUserId === null) seedUserId = await ensureHostingSeedUser();

    for (const row of dueRows) {
      const { added, full } = await applySeedPlanRow(product.id, row, now, seedUserId);
      totalAdded += added;
      if (full) break;
    }
  }
  return totalAdded;
}

/** 手动强制推进一天（用于演示/验收：不等真实日期，立即应用下一日计划） */
export async function advanceHostingSeedOneDay(productId: number, now = new Date()): Promise<{ planDate: string; added: number; full: boolean } | null> {
  const [product] = await db.select().from(hostingProducts).where(eq(hostingProducts.id, productId)).limit(1);
  if (!product || product.status !== "funding") return null;
  await ensureHostingSeedPlan(product);
  const [row] = await db
    .select()
    .from(hostingSeedPlans)
    .where(and(eq(hostingSeedPlans.productId, productId), isNull(hostingSeedPlans.appliedAt)))
    .orderBy(asc(hostingSeedPlans.planDate))
    .limit(1);
  if (!row) return null;
  const seedUserId = await ensureHostingSeedUser();
  const { added, full } = await applySeedPlanRow(productId, row, now, seedUserId);
  return { planDate: row.planDate, added, full };
}

/** 重建未执行部分的每日计划（从今天起按指定天数推进到满员） */
export async function rebuildHostingSeedPlan(productId: number, days: number): Promise<{ days: number; remaining: number } | null> {
  const [product] = await db.select().from(hostingProducts).where(eq(hostingProducts.id, productId)).limit(1);
  if (!product) return null;
  if (product.raised >= product.totalQuota) return { days: 0, remaining: 0 };
  await ensureHostingSeedPlan(product, { days, reset: true });
  return { days, remaining: Math.max(0, product.totalQuota - product.raised) };
}

/** 暂停 / 恢复种子进度 */
export async function setHostingSeedPaused(productId: number, paused: boolean): Promise<boolean> {
  const updated = await db
    .update(hostingProducts)
    .set({ seedPaused: paused })
    .where(eq(hostingProducts.id, productId))
    .returning({ id: hostingProducts.id });
  return updated.length > 0;
}

export async function listHostingProducts(status?: string) {
  // 每次查询前按天补齐种子进度（幂等；异常不影响列表读取）
  try {
    await applyHostingSeedProgress();
  } catch {
    /* 迁移尚未执行或数据库只读时跳过种子推进 */
  }
  const rows = status
    ? await db.select().from(hostingProducts).where(eq(hostingProducts.status, status)).orderBy(desc(hostingProducts.id))
    : await db.select().from(hostingProducts).orderBy(desc(hostingProducts.id));
  return rows.map(withProgress);
}

/**
 * 托管预估年化：单月「目标节能率 × 投资人分成」× 12，按 90 天标准期限折算。
 * 这是「按目标节能率满额达成」的理论上限，不含 KPI 折扣，也不承诺达成 ——
 * 调用方必须同时展示「未达标按 80% / 50% 计提」。
 */
export function estimateAnnualPct(targetRateBp: number, investorShareBp: number, termDays: number): number {
  const monthly = (targetRateBp / 10_000) * (investorShareBp / 10_000);
  const annual = monthly * 12 * (90 / Math.max(30, termDays));
  return Math.round(annual * 10_000) / 100;
}

function withProgress<
  T extends {
    totalQuota: number;
    raised: number;
    minAmount: number;
    investorShareBp: number;
    targetRateBp: number;
    termDays: number;
  },
>(row: T) {
  const progressBp = row.totalQuota > 0 ? Math.floor((row.raised * 10_000) / row.totalQuota) : 0;
  return {
    ...row,
    progressBp,
    remaining: Math.max(0, row.totalQuota - row.raised),
    investorSharePct: row.investorShareBp / 100,
    targetRatePct: row.targetRateBp / 100,
    estimatedAnnualPct: estimateAnnualPct(row.targetRateBp, row.investorShareBp, row.termDays),
  };
}

export async function getHostingProduct(idOrCode: number | string) {
  const rows =
    typeof idOrCode === "number"
      ? await db.select().from(hostingProducts).where(eq(hostingProducts.id, idOrCode)).limit(1)
      : await db.select().from(hostingProducts).where(eq(hostingProducts.code, idOrCode)).limit(1);
  return rows[0] ?? null;
}

/**
 * 认购：一笔钱只能进一个项目，额度、起投、期限、KPI 全部在写库前校验。
 * 事务内「先插订阅（唯一幂等键）→ 再扣款 → 再涨额度」，任一步失败整体回滚，
 * 不会出现「扣了钱没份额」或「份额涨了没扣钱」。
 */
export async function subscribeHosting(input: {
  userId: number;
  productId: number;
  amount: number;
  /** 额度溢价（万分位）：200 = 2%，仅 auction 模式生效 */
  premiumBp?: number;
  idemKey?: string;
}) {
  const amount = Math.floor(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("认购份额无效");
  const product = await getHostingProduct(input.productId);
  if (!product) throw new Error("托管项目不存在");
  if (product.status !== "funding") throw new Error(`项目当前状态为 ${product.status}，不可认购`);
  if (amount < product.minAmount) throw new Error(`起投 ${product.minAmount.toLocaleString("en-US")} 账户额度`);
  if (product.raised + amount > product.totalQuota) throw new Error("剩余额度不足");
  // 托管认购与日常研判共用每日预算，否则两条出钱通道叠加会把日敞口翻倍
  const cfg = await getConfig();
  await assertDailyBudget(input.userId, amount, cfg.maxDailyStake);

  const premiumBp = Math.max(0, Math.min(1000, Math.floor(input.premiumBp ?? 0)));
  const auctionMode = product.allocationMode === "auction" && product.bidDeadline !== null && product.bidDeadline.getTime() > Date.now();
  const idemKey = input.idemKey ?? `hosting:subscribe:${input.userId}:${input.productId}:${Date.now()}`;

  // 竞价模式：只冻结「份额 + 溢价」，等截止清算后再扣款；先到先得模式保持原逻辑
  if (auctionMode) {
    const total = amount + Math.floor((amount * premiumBp) / 10_000);
    const insertedBid = await db
      .insert(hostingSubscriptions)
      .values({
        productId: product.id,
        userId: input.userId,
        amount: total,
        premiumBp,
        status: "pending_bid",
        lockedUntil: new Date(Date.now() + product.termDays * 86_400_000),
        idemKey,
      })
      .onConflictDoNothing({ target: hostingSubscriptions.idemKey })
      .returning({ id: hostingSubscriptions.id });
    if (!insertedBid.length) throw new Error("该笔竞价认购已受理，请勿重复提交");
    const bidId = insertedBid[0].id;
    const holdIdem = `hosting:bid:${bidId}`;
    const hold = await holdFunds({
      userId: input.userId,
      amount: total,
      kind: "lock",
      refId: `hosting:${product.id}`,
      idemKey: holdIdem,
      remark: `「${product.name}」额度竞价保证金（溢价 ${(premiumBp / 100).toFixed(1)}%）`,
    });
    if (!hold.applied) {
      throw new Error("额度竞价保证金冻结失败（可用额度不足）");
    }
    await db.update(hostingSubscriptions).set({ holdIdem }).where(eq(hostingSubscriptions.id, bidId));
    await logTerminal(
      "info",
      "托管",
      `账号 #${input.userId} 竞价认购「${product.name}」${amount.toLocaleString("en-US")} 账户额度 + 溢价 ${(premiumBp / 100).toFixed(1)}% | 待清算`,
    );
    return {
      subscriptionId: bidId,
      raised: product.raised,
      lockedUntil: new Date(Date.now() + product.termDays * 86_400_000),
      mode: "auction" as const,
      premiumBp,
      held: total,
    };
  }

  const result = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(hostingSubscriptions)
      .values({
        productId: product.id,
        userId: input.userId,
        amount,
        lockedUntil: new Date(Date.now() + product.termDays * 86_400_000),
        status: "active",
        idemKey,
      })
      .onConflictDoNothing({ target: hostingSubscriptions.idemKey })
      .returning({ id: hostingSubscriptions.id });
    if (!inserted.length) throw new Error("该笔认购已受理，请勿重复提交");
    const subId = inserted[0].id;

    const updated = await tx
      .update(hostingProducts)
      .set({ raised: sql`${hostingProducts.raised} + ${amount}` })
      .where(and(eq(hostingProducts.id, product.id), sql`${hostingProducts.raised} + ${amount} <= ${hostingProducts.totalQuota}`))
      .returning({ raised: hostingProducts.raised });
    if (!updated.length) throw new Error("剩余额度不足");

    await postLedger({
      userId: input.userId,
      amount: -amount,
      type: "hosting_subscribe",
      refId: `hosting:${product.id}`,
      idemKey: `hosting:subscribe:${subId}`,
      remark: `认购「${product.name}」 ${amount.toLocaleString("en-US")} 账户额度`,
    });

    // 满额自动转入运行期
    if (updated[0].raised >= product.totalQuota) {
      await tx.update(hostingProducts).set({ status: "running" }).where(eq(hostingProducts.id, product.id));
    }
    return { subscriptionId: subId, raised: updated[0].raised };
  });

  await logTerminal("info", "托管", `节点 #${input.userId} 认购「${product.name}」 ${amount.toLocaleString("en-US")} 账户额度`);
  return { ...result, lockedUntil: new Date(Date.now() + product.termDays * 86_400_000) };
}

/**
 * 额度竞价清算（auction 模式）
 *
 * 规则：溢价从高到低分配，同档按认购时间先后；剩余额度不足时按剩余额度截断，
 * 未中签的认购全额退回（解冻），中签的按「份额 + 溢价」实扣。
 * 溢价计入项目募集额（归项目，不进平台），因此 raised 会同步增加。
 *
 * 幂等：每笔认购只能从 pending_bid 走到 active/refunded 一次；扣款走 postLedger 幂等键。
 */
export async function settleHostingBids(productId: number): Promise<{ awarded: number; refunded: number; raised: number }> {
  const product = await getHostingProduct(productId);
  if (!product) throw new Error("托管项目不存在");

  const pending = await db
    .select()
    .from(hostingSubscriptions)
    .where(and(eq(hostingSubscriptions.productId, productId), eq(hostingSubscriptions.status, "pending_bid")))
    .orderBy(desc(hostingSubscriptions.premiumBp), asc(hostingSubscriptions.createdAt));

  let remain = Math.max(0, product.totalQuota - product.raised);
  let awarded = 0;
  let refunded = 0;
  let added = 0;

  for (const sub of pending) {
    const take = Math.min(remain, sub.amount);
    const holdIdem = sub.holdIdem ?? `hosting:bid:${sub.id}`;

    if (take <= 0) {
      await releaseHold({ idemKey: holdIdem });
      await db
        .update(hostingSubscriptions)
        .set({ status: "refunded", allocatedAmount: 0 })
        .where(and(eq(hostingSubscriptions.id, sub.id), eq(hostingSubscriptions.status, "pending_bid")));
      refunded += 1;
      continue;
    }

    // 中签：解冻后按「份额 + 溢价」实扣，写一条 hosting_subscribe 流水
    await releaseHold({ idemKey: holdIdem });
    await postLedger({
      userId: sub.userId,
      amount: -take,
      type: "hosting_subscribe",
      refId: `hosting:${product.id}`,
      idemKey: `hosting:allocate:${sub.id}`,
      remark: `「${product.name}」额度竞价中签 ${take.toLocaleString("en-US")} 账户额度（溢价 ${(sub.premiumBp / 100).toFixed(1)}%）`,
    });
    await db
      .update(hostingSubscriptions)
      .set({ status: "active", allocatedAmount: take })
      .where(and(eq(hostingSubscriptions.id, sub.id), eq(hostingSubscriptions.status, "pending_bid")));

    remain -= take;
    added += take;
    awarded += 1;
    if (take < sub.amount) {
      // 部分中签：差额（sub.amount − take）随解冻回到可用额度，补一条独立流水便于对账
      const diff = sub.amount - take;
      await postLedger({
        userId: sub.userId,
        amount: diff,
        type: "hosting_refund",
        refId: `hosting:${product.id}`,
        idemKey: `hosting:partial-refund:${sub.id}`,
        remark: `「${product.name}」额度竞价部分中签，差额 ${diff.toLocaleString("en-US")} 账户额度退回`,
      });
      await logTerminal("warn", "托管", `认购 #${sub.id} 部分中签：申报 ${sub.amount}，实配 ${take}，差额 ${diff} 退回`);
    }
  }

  if (added > 0) {
    await db.update(hostingProducts).set({ raised: sql`${hostingProducts.raised} + ${added}` }).where(eq(hostingProducts.id, product.id));
  }
  await logTerminal(
    "info",
    "托管",
    `「${product.name}」额度竞价清算 | 中签 ${awarded} 笔 / 未中签 ${refunded} 笔 | 新增募集 ${added.toLocaleString("en-US")} 账户额度`,
  );

  return { awarded, refunded, raised: product.raised + added };
}

export async function listSubscriptions(userId: number) {
  return db
    .select({
      id: hostingSubscriptions.id,
      productId: hostingSubscriptions.productId,
      amount: hostingSubscriptions.amount,
      allocatedAmount: hostingSubscriptions.allocatedAmount,
      premiumBp: hostingSubscriptions.premiumBp,
      status: hostingSubscriptions.status,
      lockedUntil: hostingSubscriptions.lockedUntil,
      createdAt: hostingSubscriptions.createdAt,
      productName: hostingProducts.name,
      siteName: hostingProducts.siteName,
      investorShareBp: hostingProducts.investorShareBp,
      targetRateBp: hostingProducts.targetRateBp,
      termDays: hostingProducts.termDays,
    })
    .from(hostingSubscriptions)
    .innerJoin(hostingProducts, eq(hostingProducts.id, hostingSubscriptions.productId))
    .where(eq(hostingSubscriptions.userId, userId))
    .orderBy(desc(hostingSubscriptions.id));
}

/**
 * 月度结算（幂等）：(product_id, period_key) 唯一。
 * 重复调用直接返回已有的 period，不会重复分红；分红本身还有 postLedger 幂等键做第二道闸。
 */
export async function settleHostingPeriod(input: {
  productId: number;
  periodKey: string;
  meter: MeterSource;
}): Promise<{ periodId: number; created: boolean; investorPool: number; payoutCount: number }> {
  const product = await getHostingProduct(input.productId);
  if (!product) throw new Error("托管项目不存在");
  if (product.status === "terminated") throw new Error("项目已终止，不再结算");

  const existing = await db
    .select()
    .from(hostingPeriods)
    .where(and(eq(hostingPeriods.productId, product.id), eq(hostingPeriods.periodKey, input.periodKey)))
    .limit(1);
  if (existing[0]) {
    return { periodId: existing[0].id, created: false, investorPool: existing[0].investorPool, payoutCount: existing[0].payoutCount };
  }

  const baselineKwh = correctedBaseline({
    baselineKwh: product.baselineKwhMonth,
    hddRef: product.hddRef,
    hddCur: input.meter.hddCur ?? product.hddRef,
    cddRef: product.cddRef,
    cddCur: input.meter.cddCur ?? product.cddRef,
    alpha: product.alpha,
    beta: product.beta,
  });
  // 没有真实表计时用「基准 × (1−目标节能率)」派生，保证 demo 可跑；P1 换成表计读数
  const actualKwh = Math.floor(input.meter.actualKwh ?? baselineKwh * (1 - product.targetRateBp / 10_000));
  const split = splitPeriodSaving({
    baselineKwh,
    actualKwh,
    unitPriceFen: product.unitPriceFen,
    investorShareBp: product.investorShareBp,
    targetRateBp: product.targetRateBp,
  });

  const subs = await db
    .select({ id: hostingSubscriptions.id, userId: hostingSubscriptions.userId, amount: hostingSubscriptions.amount })
    .from(hostingSubscriptions)
    .where(and(eq(hostingSubscriptions.productId, product.id), inArray(hostingSubscriptions.status, ["active", "matured"])));
  const allocations = allocateByShare(split.investorPool, subs);

  const inserted = await db
    .insert(hostingPeriods)
    .values({
      productId: product.id,
      periodKey: input.periodKey,
      baselineKwh,
      actualKwh,
      savingKwh: split.savingKwh,
      savingRateBp: split.savingRateBp,
      unitPriceFen: product.unitPriceFen,
      savingAmount: split.savingAmount,
      investorPool: split.investorPool,
      platformShare: split.platformShare,
      kpiFactorBp: split.kpiFactorBp,
      kpiTier: split.kpiTier,
      payoutCount: allocations.length,
      source: input.meter.source ?? "derived",
      status: "settled",
      settledAt: new Date(),
    })
    .onConflictDoNothing({ target: [hostingPeriods.productId, hostingPeriods.periodKey] })
    .returning({ id: hostingPeriods.id });

  if (!inserted.length) {
    const again = await db
      .select()
      .from(hostingPeriods)
      .where(and(eq(hostingPeriods.productId, product.id), eq(hostingPeriods.periodKey, input.periodKey)))
      .limit(1);
    return { periodId: again[0]?.id ?? 0, created: false, investorPool: again[0]?.investorPool ?? 0, payoutCount: again[0]?.payoutCount ?? 0 };
  }
  const periodId = inserted[0].id;

  for (const alloc of allocations) {
    if (alloc.amount <= 0) continue;
    const idemKey = `hosting:yield:${periodId}:${alloc.subscriptionId}`;
    await postLedger({
      userId: alloc.userId,
      amount: alloc.amount,
      type: "hosting_yield",
      refId: `hosting:${product.id}:${input.periodKey}`,
      idemKey,
      remark: `「${product.name}」${input.periodKey} 节能分成（${split.kpiLabel}）`,
    });
    await db
      .insert(hostingPayouts)
      .values({ periodId, subscriptionId: alloc.subscriptionId, userId: alloc.userId, amount: alloc.amount, idemKey })
      .onConflictDoNothing({ target: hostingPayouts.idemKey });
  }

  await logTerminal(
    "info",
    "托管",
    `「${product.name}」${input.periodKey} 结算 | 基线 ${baselineKwh} 实际 ${actualKwh} 节能率 ${(split.savingRateBp / 100).toFixed(2)}% | 投资人池 ${split.investorPool.toLocaleString("en-US")} 账户额度（${split.kpiLabel}）`,
  );

  return { periodId, created: true, investorPool: split.investorPool, payoutCount: allocations.length };
}

/**
 * 到期还本：锁定日到期且项目仍在运行/已完成的认购，退回本金（不是收益）。
 * 幂等键 hosting:principal:{subId} —— 重跑不会二次退钱。
 */
export async function matureHostingSubscriptions(now = new Date()): Promise<{ matured: number; principal: number }> {
  const due = await db
    .select({
      id: hostingSubscriptions.id,
      userId: hostingSubscriptions.userId,
      amount: hostingSubscriptions.amount,
      productName: hostingProducts.name,
    })
    .from(hostingSubscriptions)
    .innerJoin(hostingProducts, eq(hostingProducts.id, hostingSubscriptions.productId))
    .where(and(eq(hostingSubscriptions.status, "active"), sql`${hostingSubscriptions.lockedUntil} <= ${now}`))
    .limit(200);

  let matured = 0;
  let principal = 0;
  for (const sub of due) {
    const res = await postLedger({
      userId: sub.userId,
      amount: sub.amount,
      type: "hosting_principal",
      refId: `hosting:sub:${sub.id}`,
      idemKey: `hosting:principal:${sub.id}`,
      remark: `「${sub.productName}」到期返还本金`,
    });
    if (res.applied) {
      await db.update(hostingSubscriptions).set({ status: "matured" }).where(eq(hostingSubscriptions.id, sub.id));
      matured += 1;
      principal += sub.amount;
    }
  }
  if (matured > 0) await logTerminal("info", "托管", `到期还本 ${matured} 笔 | 合计 ${principal.toLocaleString("en-US")} 账户额度`);
  return { matured, principal };
}

export async function hostingPortfolio(userId: number) {
  const subs = await listSubscriptions(userId);
  const yields = await db
    .select({
      total: sql<number>`coalesce(sum(${hostingPayouts.amount}),0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(hostingPayouts)
    .where(eq(hostingPayouts.userId, userId));
  const principal = subs.filter((s) => s.status === "active").reduce((a, s) => a + (s.allocatedAmount || s.amount), 0);
  return {
    subscriptions: subs,
    totalYield: yields[0]?.total ?? 0,
    yieldCount: yields[0]?.count ?? 0,
    principalLocked: principal,
    activeCount: subs.filter((s) => s.status === "active").length,
  };
}

/** 项目详情：产品 + 最近若干期考核 + 累计分红 */
export async function hostingProjectDetail(idOrCode: number | string) {
  const product = await getHostingProduct(idOrCode);
  if (!product) return null;
  const periods = await db
    .select()
    .from(hostingPeriods)
    .where(eq(hostingPeriods.productId, product.id))
    .orderBy(desc(hostingPeriods.periodKey))
    .limit(12);
  const agg = await db
    .select({
      totalYield: sql<number>`coalesce(sum(${hostingPayouts.amount}),0)::int`,
      subs: sql<number>`count(distinct ${hostingPayouts.subscriptionId})::int`,
    })
    .from(hostingPayouts)
    .innerJoin(hostingPeriods, eq(hostingPeriods.id, hostingPayouts.periodId))
    .where(eq(hostingPeriods.productId, product.id));

  // auction 模式：返回当前 pending 竞单的最高溢价（bp）与金额，供竞价页实时提示
  let maxPremiumBp: number | null = null;
  let pendingBidCount = 0;
  let pendingBidAmount = 0;
  if (product.allocationMode === "auction") {
    const pending = await db
      .select({
        maxPb: sql<number>`coalesce(max(${hostingSubscriptions.premiumBp}), 0)::int`,
        cnt: sql<number>`count(*)::int`,
        amt: sql<number>`coalesce(sum(${hostingSubscriptions.amount}), 0)::int`,
      })
      .from(hostingSubscriptions)
      .where(and(eq(hostingSubscriptions.productId, product.id), eq(hostingSubscriptions.status, "pending_bid")));
    if (pending[0]) {
      const maxVal = Number(pending[0].maxPb ?? 0);
      maxPremiumBp = maxVal > 0 ? maxVal : null;
      pendingBidCount = Number(pending[0].cnt ?? 0);
      pendingBidAmount = Number(pending[0].amt ?? 0);
    }
  }

  return {
    product: withProgress(product),
    periods,
    totalYield: agg[0]?.totalYield ?? 0,
    subscriberCount: agg[0]?.subs ?? 0,
    /** auction 模式竞价实时数据；fcfs 模式为 null */
    auction: product.allocationMode === "auction"
      ? { maxPremiumBp, pendingBidCount, pendingBidAmount }
      : null,
  };
}
