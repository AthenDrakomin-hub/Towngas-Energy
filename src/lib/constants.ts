export const PLATFORM = {
  name: "港华能源",
  fullName: "港华能源·零碳智慧园区能源运营平台",
  version: "2.0",
  node: "CN-SZ-07",
  asset: "EEI-CN-SZ",
  dataStream: "综合能源指数（EEI）数据源",
  disclaimer: "平台内积分仅用于记录园区节能贡献与兑换能效权益，不可提现、不可转让、不具货币属性",
} as const;

export const WINDOW_MS = 5 * 60 * 1000;
export const BETTING_SEC = 240;
export const LOCK_BUFFER_SEC = 30;

/** 多周期配置：5 种研判周期，结算时刻错开 */
export const PERIODS = {
  // ⚠️ 已下线（2026-12-13）：仅保留配置供历史周期解析，不再对外提供
  "1m": {
    key: "1m",
    label: "1 分钟周期",
    short: "1 分钟",
    windowMs: 60 * 1000,
    bettingSec: 30,
    lockBufferSec: 15,
    settleOffsetSec: 0, // 每分钟整点结算
    minBet: 100,
    maxBetPerRound: 5000,
    color: "#ff4d4f",
  },
  "5m": {
    key: "5m",
    label: "5 分钟周期",
    short: "5 分钟",
    windowMs: 5 * 60 * 1000,
    bettingSec: 240,
    lockBufferSec: 30,
    settleOffsetSec: 0, // :00 :05 :10...
    minBet: 500,
    maxBetPerRound: 20000,
    color: "#fa8c16",
  },
  "10m": {
    key: "10m",
    label: "10 分钟周期",
    short: "10 分钟",
    windowMs: 10 * 60 * 1000,
    bettingSec: 480,
    lockBufferSec: 60,
    settleOffsetSec: 3 * 60, // :03 :13 :23...
    minBet: 1000,
    maxBetPerRound: 50000,
    color: "#1890ff",
  },
  "15m": {
    key: "15m",
    label: "15 分钟周期",
    short: "15 分钟",
    windowMs: 15 * 60 * 1000,
    bettingSec: 720,
    lockBufferSec: 90,
    settleOffsetSec: 7 * 60, // :07 :22 :37 :52
    minBet: 2000,
    maxBetPerRound: 100000,
    color: "#00a650",
  },
  "30m": {
    key: "30m",
    label: "30 分钟周期",
    short: "30 分钟",
    windowMs: 30 * 60 * 1000,
    bettingSec: 1500,
    lockBufferSec: 150,
    settleOffsetSec: 11 * 60, // :11 :41
    minBet: 5000,
    maxBetPerRound: 200000,
    color: "#722ed1",
  },
} as const;

export type PeriodKey = keyof typeof PERIODS;

/**
 * 当前对外开放的周期
 *
 * 2026-12-13：先只跑通 5 分钟一个周期。1 分钟周期已下线（噪声大、开窗只有 30 秒，
 * 演示和联调都难对齐），10/15/30 分钟先留着配置不启用，等 5 分钟这条链路稳定后再逐个打开。
 * 所有「按周期遍历 / 按周期校验」的地方都读 PERIOD_KEYS，改这里即可，不用翻代码。
 */
export const ACTIVE_PERIOD_KEYS: PeriodKey[] = ["5m"];
export const PERIOD_KEYS: PeriodKey[] = ACTIVE_PERIOD_KEYS;

/** 仅用于读取历史周期的配置（已下线周期的旧记录仍要能解析） */
export const ALL_PERIOD_KEYS = Object.keys(PERIODS) as PeriodKey[];

export const EEI_DIMS = [
  { index: 0, key: "pv", label: "分布式光伏出力指数", short: "光伏" },
  { index: 1, key: "ess", label: "新型储能充放指数", short: "储能" },
  { index: 2, key: "load", label: "充换电与柔性负荷指数", short: "充换电" },
  { index: 3, key: "green", label: "绿电交易指数", short: "绿电" },
  { index: 4, key: "carbon", label: "碳资产管理指数", short: "碳资产" },
  { index: 5, key: "vpp", label: "虚拟电厂调度指数", short: "虚拟电厂" },
  { index: 6, key: "eff", label: "能效管理指数", short: "能效" },
  { index: 7, key: "multi", label: "多能联供指数", short: "多能联供" },
  { index: 8, key: "heat", label: "区域供热指数", short: "供热" },
  { index: 9, key: "composite", label: "零碳园区综合指数", short: "综合" },
] as const;

/** 港华能源七星服务计划：七个专业能力品牌，覆盖「光储售碳综」核心赛道 */
export const FOUR_PLATFORMS = [
  { key: "green", name: "港华绿电", desc: "绿电交易、绿证交易与电力交易服务", state: "运行中" },
  { key: "carbon", name: "港华碳资产", desc: "碳盘查、碳信用交易及开发、碳中和认证", state: "运行中" },
  { key: "digital", name: "港华数能", desc: "零碳科技与数智化能源管理", state: "运行中" },
  { key: "storage", name: "港华储能", desc: "新型储能投资、建设与 AI 运营", state: "运行中" },
  { key: "vpp", name: "港华综能", desc: "虚拟电厂与综合能源服务", state: "运行中" },
  { key: "build", name: "港华建能", desc: "工程管理与零碳智慧园区建设", state: "运行中" },
  { key: "service", name: "港华能科", desc: "智慧运维与能效服务", state: "运行中" },
] as const;

export const SIGNAL_MODEL = {
  name: "五因子综合评分",
  params: "五因子模型",
  framework: "基于真实能源指数时序数据计算",
  trainingCorpus: "指数时序归档",
  accuracy: 51.3,
  features: ["动量因子", "波动率因子", "资金流因子", "情绪因子", "宏观因子"],
} as const;

/** 命名映射：底层语义 → 官方话术 */
export const NAMING = {
  bet: "提交研判份额",
  bets: "研判份额",
  pool: "本期激励池",
  settle: "周期结算",
  rake: "平台运营费",
  points: "平台积分",
  leaderboard: "园区能效榜",
  odds: "激励倍数",
  win: "激励获得",
  lose: "未命中",
  round: "研判周期",
} as const;

export const ROLES = {
  super: { key: "super", name: "管理员", scope: ["*"] },
  admin: { key: "admin", name: "管理员", scope: ["*"] },
  ops: {
    key: "ops",
    name: "运营管理员",
    scope: ["dashboard", "rounds", "hosting", "users", "support", "points", "content", "logs"],
  },
  finance: { key: "finance", name: "财务管理员", scope: ["dashboard", "finance", "points", "logs"] },
  observer: { key: "observer", name: "观察员", scope: ["dashboard", "logs", "users"] },
  support: { key: "support", name: "客服", scope: ["dashboard", "support", "users", "logs"] },
  user: { key: "user", name: "普通用户", scope: [] },
  bot: { key: "bot", name: "机器人", scope: [] },
  system: { key: "system", name: "系统账户", scope: [] },
} as const;

export type RoleKey = keyof typeof ROLES;

export function hasScope(role: string, scope: string): boolean {
  const entry = (ROLES as Record<string, { scope: readonly string[] }>)[role];
  if (!entry) return false;
  return entry.scope.includes("*") || entry.scope.includes(scope);
}

export const FAQ = [
  {
    q: "这个平台是做什么的？",
    a: "港华能源·零碳智慧园区能源运营平台面向零碳智慧工业园区与低碳工厂的能源管理者：以综合能源指数（EEI）为标的做运营研判，并把节能改造项目做成可认购的收益权。研判用于表达对下一周期能源形势的判断，节能托管则对接真实的合同能源管理（EMC）与能源费用托管业务。",
  },
  {
    q: "综合能源指数（EEI）是什么？",
    a: "由分布式光伏出力、新型储能充放、充换电与柔性负荷、绿电交易、碳资产管理、虚拟电厂调度、能效管理、多能联供、区域供热、零碳园区综合指数十个维度合成的指数（1–10 点），数据来自公开能源数据源 ES-77，每分钟采集一次。",
  },
  {
    q: "五个研判维度分别判断什么？",
    a: "走向：本期指数相对上一期上行还是下行；区间：落在高位（≥6）还是低位（≤5）；波动：相对上一期变动是否≥2 点；点位：精确判断 1–10 的具体点位；联合：走向与区间的四项组合。维度越难，激励倍数越高。",
  },
  {
    q: "激励倍数是怎么定的？",
    a: "按维度的历史命中概率设定：走向与固定二选一维度为 1.90 倍，联合维度 3.80 倍，精确点位 9.50 倍；走向维度采用按贡献分配——本期激励池按命中方向的份额比例发放。倍数已内含 5% 平台运营费。",
  },
  {
    q: "平台运营费是什么？",
    a: "每个研判周期按 5% 计提，用于覆盖指数采集、数据校验与系统运维成本，是平台唯一的运营收入来源，不额外向用户收取任何费用。",
  },
  {
    q: "节能托管怎么分成？",
    a: "按合同能源管理（EMC）方式：以改造前的月度能耗为基准线，按采暖度日（HDD）与制冷度日（CDD）修正后与实际用量比对，节约电费按约定比例分成，并按节能考核（KPI）分档计提；认购本金在托管期满后返还。",
  },
  {
    q: "碳积分能提现吗？",
    a: "不能。碳积分是平台内用于记录节能贡献与兑换能效权益的记账单位，不可提现、不可转让、不与任何法币或加密资产锚定。",
  },
  {
    q: "数据是真实的吗？采集失败怎么办？",
    a: "综合能源指数来自公开数据源 ES-77 的实时采集，每分钟一条。若某周期无有效采集记录，该周期的相关研判判为无效，参与份额原路退回，不产生任何损失。",
  },
] as const;
