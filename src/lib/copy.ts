/**
 * 平台统一话术（Single Source of Truth）
 *
 * 背景：这套系统早期是按「竞猜/彩票」的语言写的（投注、赔率、注单、追号、池子…），
 * 这套词放在港华智慧能源身上是站不住的 —— 能源公司的客户是园区能源管理者，
 * 他们做的事是「看指数、做研判、签节能托管」，不是「押大小」。
 *
 * 所以这里把业务动作重新命名，并且只允许从这里取词：
 *   - 一切用户可见文案、后端提示、日志、种子内容都走 COPY / LEDGER_COPY / PLAY_COPY
 *   - 禁止在页面里再写死「投注 / 赔率 / 注单 / 追号 / 池子 / 中奖」这类词
 *
 * 对应的业务事实没有变：同一份 EEI 指数、同一套周期、同一套资金链路，
 * 变的只是「这件事在能源行业里叫什么、为什么合理」。
 */

export const COPY = {
  /** 平台自我描述 */
  platform: {
    name: "港华智慧能源",
    product: "零碳园区能源运营平台",
    tagline: "把能源数据变成可验证的运营决策",
    /** 合规声明：不用「虚拟积分/仅供体验」这种赌场话术 */
    disclaimer:
      "平台内碳积分仅用于记录节能贡献与兑换能效权益，不可提现、不可转让、不具货币属性。",
  },

  /** 核心业务对象 */
  entity: {
    index: "综合能源指数",
    indexShort: "EEI",
    indexUnit: "点",
    period: "研判周期",
    periodShort: "周期",
    round: "本期",
    point: "碳积分",
    pointUnit: "积分",
    campus: "零碳园区",
    project: "节能改造项目",
  },

  /** 研判动作（原「下注/投注」） */
  action: {
    forecast: "提交研判",
    forecastShort: "研判",
    forecasted: "已提交研判",
    record: "研判记录",
    records: "研判记录",
    participation: "参与份额",
    commit: "确认提交",
    cutoff: "本期截止",
    windowOpen: "研判开放中",
    windowClosed: "本期研判已截止",
    quota: "研判额度",
    quotaDaily: "今日研判额度",
    stake: "份额",
    settle: "本期结算",
    hit: "研判命中",
    miss: "研判偏差",
    accuracy: "研判准确率",
    reward: "能效激励",
    rewardMultiple: "激励倍数",
    rewardPool: "激励池",
    payoutRatio: "激励发放比例",
    platformFee: "平台运营费",
  },

  /** 长周期：节能托管（EMC） */
  hosting: {
    name: "节能托管",
    subscribe: "认购节能收益权",
    subscribed: "已认购",
    share: "收益权份额",
    baseline: "能耗基准线",
    saving: "节约电量",
    savingAmount: "节约电费",
    split: "分成比例",
    kpi: "节能考核",
    kpiTier: "考核档位",
    dividend: "节能量分成",
    principal: "本金",
    maturity: "到期返还",
    term: "托管期限",
    quota: "募集额度",
    progress: "募集进度",
    cashflow: "预期现金流",
    cashflowHint: "按月到账，到期返还本金；切换考核情景可实时刷新曲线",
    scenario: "考核情景",
    scenarioMet: "100% 达标",
    scenarioNear: "≥80% 达标",
    scenarioMiss: "<80% 未达标",
    premiumCostHint: "溢价成本",
    premiumCostHintSub: "中签后溢价全额归项目募集（归改造方），不归投资人",
  },

  /** 连续研判（原「追号」）— RETIRED 2026-12-14：/api/chase 全通道 410，目标形态只有两种在线模式。
   *  保留文案块仅作历史参考，前端已无引用。 */
  plan: {
    name: "连续研判计划",
    create: "建立连续研判",
    periods: "连续期数",
    strategy: "份额策略",
    flat: "等额",
    martingale: "递增",
    fibonacci: "斐波那契",
    stopOnHit: "命中即停",
    budget: "计划总额",
  },

  /** 风控与账户 */
  risk: {
    dailyLimit: "每日参与上限",
    cooldown: "冷静期",
    kyc: "实名认证",
    held: "冻结",
    available: "可用",
    balance: "碳积分余额",
  },

  /** 角色 */
  role: {
    user: "园区能源管理者",
    ops: "运营",
    finance: "财务",
    admin: "平台管理员",
    bot: "能效调节节点",
  },
} as const;

/** 账本类型的中文说明（写进流水 remark，用户会在「我的-记录」里看到） */
export const LEDGER_COPY: Record<string, string> = {
  bet: "提交研判份额",
  payout: "研判激励发放",
  refund: "本期无效，份额退回",
  rake: "平台运营费",
  adjust: "运营调整",
  signin: "每日签到",
  task: "运营任务",
  grant: "碳积分发放",
  absorb: "流动性调节回收",
  rebate: "合作机构激励",
  hold: "额度冻结",
  withdraw_freeze: "提现冻结",
  withdraw_release: "提现解冻",
  hosting_subscribe: "认购节能收益权",
  hosting_yield: "节能量分成",
  hosting_principal: "托管到期返还本金",
  hosting_refund: "托管退款",
};

/** 系统提示语（后端 throw / 接口返回）——统一从这里取，避免各处自造赌场用语 */
export const MSG = {
  needAuth: "请先接入平台账号",
  banned: "账号已被冻结",
  needScope: "当前角色无该控制台权限",
  roundLocked: "本期研判已截止，请等待下一周期",
  windowClosed: "本期研判窗口已关闭",
  roundMissing: "研判周期不存在",
  userMissing: "账号不存在",
  botForbidden: "能效调节节点不参与人工研判",
  amountInvalid: "参与份额无效",
  belowMin: (n: number) => `该维度最小份额 ${n} 碳积分`,
  aboveMax: (n: number) => `该维度单期上限 ${n} 碳积分`,
  dailyLimit: (n: string, left: string) => `已达每日参与上限 ${n} 碳积分，今日剩余 ${left}`,
  insufficient: "碳积分不足",
  playInvalid: (label: string, keys: string) => `${label}的可选值为：${keys}`,
  hostingNotFunding: (s: string) => `项目当前状态为 ${s}，暂不可认购`,
  hostingQuota: "剩余募集额度不足",
  hostingMin: (n: string) => `起投 ${n} 碳积分`,
  hostingDup: "该笔认购已受理，请勿重复提交",
  hostingMissing: "托管项目不存在",
} as const;

/** 研判维度（原「玩法」）——键名与后端 playType 对齐 */
export const PLAY_COPY: Record<
  string,
  { label: string; short: string; description: string; options: Record<string, string> }
> = {
  trend: {
    label: "指数走向研判",
    short: "走向",
    description:
      "判断本期综合能源指数相对上一期的方向：高于上一期为「上行」，低于为「下行」，持平则视为本期无效、份额原路退回。",
    options: { up: "上行", down: "下行" },
  },
  band: {
    label: "负荷区间研判",
    short: "区间",
    description:
      "判断本期综合指数落在高位还是低位（≥6 为高位，≤5 为低位），对应园区负荷的高峰与平段。",
    options: { high: "高位", low: "低位" },
  },
  volatility: {
    label: "波动幅度研判",
    short: "波动",
    description:
      "判断本期指数相对上一期的变化幅度：变动 ≥2 点为「剧烈」，≤1 点为「平缓」。",
    options: { sharp: "剧烈", calm: "平缓" },
  },
  point: {
    label: "精确点位研判",
    short: "点位",
    description: "精确判断本期综合指数的点位（1–10）。难度最高，对应激励倍数也最高。",
    options: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`p${i + 1}`, String(i + 1)])),
  },
  joint: {
    label: "联合研判",
    short: "联合",
    description: "同时判断走向与区间（四项组合），用于表达更细的运营预期。",
    options: {
      up_high: "上行·高位",
      up_low: "上行·低位",
      down_high: "下行·高位",
      down_low: "下行·低位",
    },
  },
};
