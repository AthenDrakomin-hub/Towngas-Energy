import { COPY } from "@/lib/copy";
import type { CatalogPlay, Tone } from "./types";

/**
 * 能源运营平台 — 状态/枚举的中文标签
 *
 * 后端返回的是机器码（won / met / funding ...），文案只在这一处翻译，
 * 避免每个组件各写一套导致同一状态出现两种说法。
 * 所有词都从 COPY 出发：记录叫「研判记录」，倍数叫「激励倍数」，截止叫「本期截止」。
 */

/** bets.status */
export const BET_STATUS_LABEL: Record<string, string> = {
  open: "待结算",
  pending: "待结算",
  won: COPY.action.hit,
  lost: COPY.action.miss,
  refunded: "本期无效 · 份额退回",
  absorbed: "流动性调节",
};

/** rounds.status */
export const ROUND_STATUS_LABEL: Record<string, string> = {
  betting: "研判开放中",
  locked: COPY.action.cutoff,
  settled: "已结算",
  cancelled: "本期无效",
};

/** roundSnapshot.phase */
export const PHASE_LABEL: Record<string, string> = {
  betting: COPY.action.windowOpen,
  settling: "本期截止 · 结算中",
  settled: "本期已结算",
  cancelled: "本期无效",
};

/** hosting_products.status */
export const HOSTING_STATUS_LABEL: Record<string, string> = {
  funding: "募集中",
  running: "运行中",
  matured: "已到期",
  terminated: "已终止",
};

/** hosting_products.risk_level —— 用「节能考核波动」的说法，不用金融风险语汇 */
export const RISK_LABEL: Record<string, string> = {
  low: "节能波动低",
  mid: "节能波动中",
  high: "节能波动高",
};

/** hosting_subscriptions.status */
export const SUB_STATUS_LABEL: Record<string, string> = {
  active: "锁定期内",
  matured: "本金已返还",
  terminated: "已终止",
};

/** hosting_periods.kpi_tier */
export const KPI_LABEL: Record<string, string> = {
  met: "达标 · 100% 计提",
  near: "接近达标 · 80% 计提",
  miss: "未达标 · 50% 计提",
};

/** KPI 三档计提系数（万分位），与 src/lib/hosting.ts 的 KPI_TIERS 完全一致。
 *  前端现金流计算器 / 阶梯图直接复用，保证与后端结算口径对齐。 */
export const KPI_FACTOR_BP: Record<string, number> = {
  met: 10_000,
  near: 8_000,
  miss: 5_000,
};

export function tierTone(tier: string | null | undefined): Tone {
  if (tier === "met") return "green";
  if (tier === "near") return "gold";
  if (tier === "miss") return "red";
  return "mute";
}

export function hostingStatusTone(status: string | null | undefined): Tone {
  if (status === "funding") return "blue";
  if (status === "running") return "green";
  if (status === "matured") return "mute";
  if (status === "terminated") return "red";
  return "mute";
}

export function riskTone(risk: string | null | undefined): Tone {
  if (risk === "low") return "green";
  if (risk === "high") return "red";
  return "gold";
}

/** 研判记录状态：先按记录状态解释，再回落周期状态 */
export function betStatusLabel(status: string | null | undefined): string {
  if (!status) return "—";
  return BET_STATUS_LABEL[status] ?? ROUND_STATUS_LABEL[status] ?? status;
}

export function betStatusTone(status: string | null | undefined): Tone {
  if (status === "won") return "green";
  if (status === "lost") return "red";
  if (status === "refunded" || status === "absorbed") return "gold";
  if (status === "open" || status === "pending" || status === "betting" || status === "locked") return "blue";
  if (status === "settled") return "green";
  if (status === "cancelled") return "mute";
  return "mute";
}

/** 选项 key → 中文标签；契约里有 options 就一定能查到 */
export function optionLabel(play: CatalogPlay | undefined, key: string | null | undefined): string {
  if (!key) return "—";
  const hit = play?.options.find((option) => option.key === key);
  return hit ? hit.label : key;
}

/** 激励倍数展示：1.95（不带 x 后缀，避免读成倍数口号） */
export function fmtMultiple(odds: number | null | undefined): string {
  return Number(odds ?? 0).toFixed(2);
}

/** 分配方式 */
export function modeLabel(mode: string | null | undefined): string {
  return mode === "pari" ? "按贡献分配" : "固定激励倍数";
}

/** ISO 时间 → YYYY-MM-DD（避免 locale 差异导致服务端/客户端渲染不一致） */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** ISO 时间 → HH:mm */
export function fmtClock(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** 周期长度的人话描述：5 分钟周期 → 「5 分钟」 */
export function periodMinutes(windowSec: number): string {
  const minutes = Math.round(windowSec / 60);
  return `${minutes} 分钟`;
}

/**
 * 周期显示名
 *
 * 服务端下发的 label 仍是历史命名（「极速 1分 / 长线 30分」），
 * 页面统一改成纯粹的采集周期口径：研判周期是数据窗口长度，不是交易品种。
 */
const PERIOD_DISPLAY: Record<string, string> = {
  "1m": "1 分钟",
  "5m": "5 分钟",
  "10m": "10 分钟",
  "15m": "15 分钟",
  "30m": "30 分钟",
};

export function periodLabel(key: string, fallback: string): string {
  return PERIOD_DISPLAY[key] ?? fallback;
}

/** 竞标三态（2026-12-13 起）：盈 / 平 / 亏
 *  随 DR 需求响应竞价模型于 2026-12-14 下线，仅供文档存档，前端不再引用。 */
const AUCTION_STATUS_LABEL: Record<string, string> = {
  won: "盈",
  push: "平",
  lost: "亏",
  refunded: "亏（落标）",
  open: "待清算",
};

/**
 * 期次编号：后端下发的是 `5m-20261212-0269` 这类机器码，
 * 页面上只显示「第 269 期」，日期与时间由相邻列单独给。
 */
export function roundPeriodNo(code: string | null | undefined): string {
  if (!code) return "—";
  const m = /\d+$/.exec(code);
  return m ? `第 ${Number(m[0])} 期` : code;
}
/** 竞标类型机器码 → 人话。已下线的历史玩法如实标注「已下线」，不再与在线板块竞标混用。 */
const PLAY_TYPE_FALLBACK: Record<string, string> = {
  /** sector 板块竞标（在线） */
  sector: "板块竞标",
  /** DR 需求响应竞价（2026-12-14 下线，仅存量记录会命中） */
  auction: "竞标（已下线）",
  matrix: "板块矩阵（已下线）",
  single: "单项研判（已下线）",
  combo: "组合研判（已下线）",
};

export function playTypeLabel(type: string | null | undefined, label?: string | null): string {
  if (label) return label;
  if (!type) return "—";
  return PLAY_TYPE_FALLBACK[type] ?? type;
}
