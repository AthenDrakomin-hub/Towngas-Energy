/**
 * 能源运营平台 — 前端契约类型
 *
 * 全部字段一一对应后端返回形状，不做「客户端臆造字段」：
 *   GET  /api/invest/products          → src/lib/invest.ts   productCatalog()
 *   POST /api/invest/bets              → src/lib/engine.ts   placePlay + roundSnapshot
 *   GET  /api/invest/overview          → src/lib/invest.ts   investorOverview / playStats
 *   GET  /api/hosting/products/[code]  → src/lib/hosting.ts  hostingProjectDetail()
 *   POST /api/hosting/subscribe        → src/lib/hosting.ts  subscribeHosting()
 *   GET  /api/rounds/current           → src/lib/engine.ts   currentRoundSnapshot + latestCar
 *   GET  /api/car/history              → src/db car_results
 *
 * 接口里没有的字段，前端就不显示 —— 想加字段先改契约。
 */

/** 研判维度键名，与 src/lib/plays.ts 的 PlayType 完全一致 */
export type PlayType = "trend" | "band" | "volatility" | "point" | "joint";

/** pari = 按贡献分配；fixed = 固定激励倍数 */
export type OddsMode = "pari" | "fixed";

export type Tone = "green" | "red" | "gold" | "blue" | "mute";

/* ---------- 产品目录 ---------- */

export type RiskProfile = {
  maxDailyStake: number;
  minBet: number;
  maxBetPerRound: number;
  rakeRate: number;
  settlementRule?: string;
  /** 后端历史文案，页面不再直接渲染（统一走 COPY.platform.disclaimer） */
  disclaimer: string;
};

export type CatalogPeriod = {
  key: string;
  label: string;
  short: string;
  windowSec: number;
  bettingSec: number;
  lockBufferSec: number;
  color: string;
  minBet: number;
  maxBetPerRound: number;
};

export type PlayOption = {
  key: string;
  label: string;
  odds: number;
};

export type CatalogPlay = {
  type: PlayType;
  label: string;
  short: string;
  mode: OddsMode;
  /** 固定激励倍数；pari 模式为参考值（仅展示） */
  odds: number;
  rakeRate: number;
  minBet: number;
  maxBet: number;
  options: PlayOption[];
  description: string;
};

/** 托管项目公共字段（/api/invest/products 与 /api/hosting/products 共有） */
export type HostingProduct = {
  /** fcfs = 先到先得；auction = 额度竞价 */
  allocationMode?: string;
  bidDeadline?: string | null;
  id: number;
  code: string;
  name: string;
  siteName: string;
  tagline: string;
  /** low | mid | high */
  riskLevel: string;
  /** funding | running | matured | terminated */
  status: string;
  targetRatePct: number;
  investorSharePct: number;
  termDays: number;
  minAmount: number;
  totalQuota: number;
  raised: number;
  remaining: number;
  progressBp: number;
};

/** 目录里的托管卡片：比公共字段多一个后端算好的预计年化 */
export type HostingCard = HostingProduct & {
  estimatedAnnualPct: number;
  baselineKwhMonth?: number;
  unitPriceFen?: number;
};

export type Catalog = {
  generatedAt: string;
  riskProfile: RiskProfile;
  periods: CatalogPeriod[];
  plays: CatalogPlay[];
  hosting: HostingCard[];
};

/* ---------- 提交研判 ---------- */

/** 周期快照里本页会读到的子集（后端返回的字段比这里多） */
export type RoundSnapshot = {
  id: number;
  code: string;
  status: string;
  phase: string;
  secondsToLock: number;
  secondsToSettle: number;
  totalPool: number;
  participants?: number;
  minBet?: number;
  maxBetPerRound?: number;
};

export type BetResult = {
  betId: number;
  shadow: boolean;
  idempotent: boolean;
  playType: string;
  playKey: string;
  odds: number;
  snapshot: RoundSnapshot | null;
  balance: number;
};

export type PlaceBetInput = {
  period: string;
  playType: PlayType;
  playKey: string;
  amount: number;
};

/* ---------- 能源指数 ---------- */

/** car_results 一行：car 是 10 个分项指数（1–10），末位为综合指数 */
export type CarRow = {
  id: number;
  onlinetime: string;
  car: number[];
  onlineCount: number | null;
  hashValue: string | null;
  source: string;
};

/** GET /api/rounds/current */
export type CurrentRoundResponse = {
  round: {
    id: number;
    code: string;
    status: string;
    phase: string;
    secondsToLock: number;
    secondsToSettle: number;
    participants?: number;
  } | null;
  car: CarRow | null;
  period: string;
};

/** GET /api/car/history?limit=N */
export type CarHistoryResponse = {
  rows: CarRow[];
  stats: { total: number; live: number; replay: number } | null;
};

export type IndexDim = {
  key: string;
  label: string;
  short: string;
  value: number;
  /** 相对上一期该分项的变化；无上一期时为 null */
  delta: number | null;
};

/** 页面用的指数视图（energy.ts 由原始数据算出，不落库） */
export type EnergyIndex = {
  point: number;
  prevPoint: number | null;
  delta: number | null;
  dims: IndexDim[];
  /** 最近若干期的综合值，按时间正序 */
  series: number[];
  observedAt: string | null;
  source: string;
};

/* ---------- 账户视图 ---------- */

export type FastStats = {
  stake: number;
  payout: number;
  profit: number;
  bets: number;
  winRate: number;
};

export type HostingSubscription = {
  id: number;
  premiumBp?: number;
  allocatedAmount?: number;
  productId: number;
  amount: number;
  /** active | matured | terminated */
  status: string;
  lockedUntil: string;
  createdAt: string;
  productName: string;
  siteName: string;
  investorShareBp: number;
  targetRateBp: number;
  termDays: number;
};

export type HostingPortfolio = {
  principalLocked: number;
  totalYield: number;
  activeCount: number;
  subscriptions: HostingSubscription[];
};

export type BudgetSnapshot = {
  limit: number;
  used: number;
  remaining: number;
  staked: number;
  subscribed: number;
};

/** budget.ts dailyBudgetOf()：认购接口回带的预检结果 */
export type BudgetCheck = BudgetSnapshot & {
  enough: boolean;
  afterRemaining: number;
};

/**
 * 研判记录：后端 investorOverview() 的 recentBets。
 * 同时带回 bets.status 与 rounds.status（roundStatus），页面按记录状态呈现。
 * playType 为字符串：后端可能回带已下线的历史玩法码（如 'auction'），页面按 playType 过滤/展示。
 */
export type RecentBet = {
  id: number;
  roundId: number;
  playType: string;
  playKey: string;
  amount: number;
  odds: number;
  payout?: number;
  code: string;
  settleTime: string;
  status: string;
  roundStatus?: string;
};

export type CurrentRound = {
  id: number;
  code: string;
  status: string;
  phase: string;
  secondsToLock: number;
} | null;

export type PlayStat = {
  playType: PlayType;
  label: string;
  stake: number;
  count: number;
  players: number;
};

/** DR 需求响应竞价（playType='auction'）已于 2026-12-14 下线，Overview 不再携带该口径。
 *  存量注单由引擎按「已下线玩法」分支原路退回，不再产生新记录。 */

export type SectorStats = {
  bets: number;
  /** 已结算（won/lost）注单数，历史命中率的分母 */
  settledBets: number;
  hits: number;
  hitRate: number;
  staked: number;
  payout: number;
  net: number;
};

export type Overview = {
  sector: SectorStats;
  fast: FastStats;
  hosting: HostingPortfolio;
  budget: BudgetSnapshot;
  recentBets: RecentBet[];
  period: string;
  currentRound: CurrentRound;
  playStats: PlayStat[];
};

/* ---------- 托管详情 ---------- */

export type HostingDetailProduct = HostingProduct & {
  estimatedAnnualPct: number;
  baselineKwhMonth: number;
  unitPriceFen: number;
  targetRateBp: number;
  investorShareBp: number;
  hddRef: number;
  cddRef: number;
  alpha: number;
  beta: number;
  startAt: string | null;
  endAt: string | null;
  createdAt: string;
};

export type HostingPeriod = {
  id: number;
  productId: number;
  /** YYYY-MM */
  periodKey: string;
  baselineKwh: number;
  actualKwh: number;
  savingKwh: number;
  savingRateBp: number;
  unitPriceFen: number;
  savingAmount: number;
  investorPool: number;
  platformShare: number;
  kpiFactorBp: number;
  /** met | near | miss */
  kpiTier: string;
  payoutCount: number;
  /** meter | derived */
  source: string;
  /** pending | settled */
  status: string;
  settledAt: string | null;
  createdAt: string;
};

export type HostingDetail = {
  product: HostingDetailProduct;
  periods: HostingPeriod[];
  totalYield: number;
  subscriberCount: number;
  /** auction 模式竞价实时数据；fcfs 模式为 null */
  auction: {
    /** 当前最高溢价（万分位）；无竞价时为 null */
    maxPremiumBp: number | null;
    pendingBidCount: number;
    pendingBidAmount: number;
  } | null;
};

export type SubscribeResult = {
  subscriptionId: number;
  raised: number;
  lockedUntil: string;
  budget: BudgetCheck;
  /** auction 模式下有值：premiumBp=溢价（万分位），held=冻结的份额+溢价 */
  mode?: "auction";
  premiumBp?: number;
  held?: number;
};
