/**
 * 大厅（能源运营研判台）共享类型定义
 *
 * 字段名沿用后端接口（pool / payout / rake 等），保证与 API 一致；
 * 面向用户的说法统一走 ./labels.ts 与 src/lib/copy.ts 的能源运营口径：
 *   upPool / downPool  → 上行 / 下行份额
 *   totalPool          → 本期激励池
 *   payoutUp / Down    → 激励倍数
 *   rakeAmount         → 平台运营费
 *   myBets             → 本期研判记录
 */

export type Round = {
  id: number;
  code: string;
  periodType: string;
  phase: string;
  status: string;
  secondsToLock: number;
  secondsToSettle: number;
  /** 上行方向已提交的研判份额 */
  upPool: number;
  /** 下行方向已提交的研判份额 */
  downPool: number;
  /** 本期激励池总额 */
  totalPool: number;
  rakeRate: number;
  rakeAmount: number;
  /** 上行方向激励倍数（trend 维度按贡献浮动，其余维度为固定倍数） */
  payoutUp: number;
  payoutDown: number;
  upShare: number;
  downShare: number;
  participants: number;
  result: string | null;
  resultSource: string | null;
  settleCar: number[] | null;
  minBet: number;
  maxBetPerRound: number;
  lockTime: string;
  settleTime: string;
  myBets: { id: number; side: string; amount: number; payout: number; status: string }[];
};

export type Car = {
  onlinetime: string;
  car: number[];
  onlineCount: number | null;
  hashValue: string | null;
};

export type LogRow = {
  id: number;
  ts: string;
  level: string;
  module: string;
  message: string;
};

export type Settled = {
  code: string;
  result: string;
  settleCar: number[] | null;
  rakeAmount: number;
};

export type LbRow = {
  rank: number;
  nickname: string;
  profit: number;
  volume: number;
  winRate: number;
};
