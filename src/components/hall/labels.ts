/**
 * hall（能源运营研判台）与相关页面共用的「能源运营口径」词表
 *
 * 机制没有变：多周期研判、激励倍数、激励池按贡献分配、平台运营费 5%、
 * 节能托管分成 —— 变的是这些动作在能源行业里叫什么。
 *
 * 园区能源管理者做的事是：看综合能源指数（EEI）→ 对不同周期提交研判 →
 * 研判命中拿能效激励 → 长期参与节能托管。这里只做展示层映射，
 * 平台级词表仍以 src/lib/copy.ts 为准。
 */

import { COPY } from "@/lib/copy";

/** 研判方向（上行 / 下行） */
export const SIDE_TEXT = { up: "上行", down: "下行" } as const;
export type SideKey = keyof typeof SIDE_TEXT;

export function sideText(side: string): string {
  return side === "up" ? SIDE_TEXT.up : side === "down" ? SIDE_TEXT.down : side;
}

/** 本期结果（原「开出 / 平局」） */
export const RESULT_TEXT: Record<string, string> = {
  up: "上行",
  down: "下行",
  draw: "持平",
  void: "数据缺口 · 份额退回",
};

export function resultText(result: string | null | undefined): string {
  if (!result) return "研判中";
  return RESULT_TEXT[result] ?? result;
}

/** 研判记录状态（原「下单状态」的说法已废弃） */
export const RECORD_STATUS_TEXT: Record<string, string> = {
  pending: "待本期结算",
  open: "进行中",
  settled: "已结算",
  won: COPY.action.hit,
  lost: COPY.action.miss,
  void: "本期无效 · 已退回",
  refunded: "份额已退回",
};

export function recordStatusText(status: string): string {
  return RECORD_STATUS_TEXT[status] ?? status;
}

/** 五因子因子名（后端键名 → 能源运营口径） */
export const FACTOR_TEXT: Record<string, string> = {
  momentum: "动量因子",
  volatility: "波动率因子",
  flow: "供需流因子",
  sentiment: "采集活跃因子",
  macro: "宏观因子",
};

export function factorText(factor: { key?: string; label: string }): string {
  if (factor.key && FACTOR_TEXT[factor.key]) return FACTOR_TEXT[factor.key];
  return factor.label;
}

/**
 * 后端研判模板文案的展示层归一化。
 * 模板由模型侧生成，这里只把其中的市场词汇换成能源运营说法，不改语义。
 */
export function energyText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/偏多/g, "研判上行")
    .replace(/偏空/g, "研判下行")
    .replace(/资金流向/g, "供需流向")
    .replace(/资金流/g, "供需流")
    .replace(/碳市场情绪/g, "采集活跃度")
    .replace(/情绪/g, "采集活跃度");
}

/** 激励倍数：数字只作为标注，不做大字展示 */
export function fmtMultiple(n: number | null | undefined, digits = 2): string {
  return `×${Number(n ?? 0).toFixed(digits)}`;
}

/** 页面通用的运营口径短句 */
export const HALL_NOTE = {
  /** 激励池口径 */
  poolTitle: `${COPY.action.rewardPool}（按贡献分配）`,
  poolNote: `按贡献分配：命中方向的份额按各自占比分享 95%，${COPY.action.platformFee} 5% 用于数据采集、指数校验与平台运维。`,
  feeNote: `${COPY.action.platformFee}按 5% 逐期计提，用于数据采集、指数校验与平台运维。`,
  /** 空状态 */
  emptyOpen: "本期研判尚未开始，稍后可提交",
  emptyRecord: "本期暂无研判记录",
  emptyLog: "日志通道建立中…",
  emptyTimeSeries: "等待 ES-77 时序数据…",
  /** 数据源与结算口径 */
  sourceLabel: "数据源 · ES-77 能源指数采集",
  caliberLabel: `口径 · ${COPY.entity.index}十维快照`,
  settleLabel: `分配 · 激励池按贡献分配 · ${COPY.action.platformFee} 5%`,
  /** 冷静期 */
  cooldown: "冷静期生效中，本期研判暂不可提交",
  /** 分值单位 */
  pointUnit: COPY.entity.point,
} as const;
