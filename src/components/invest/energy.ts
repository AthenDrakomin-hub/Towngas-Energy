import { EEI_DIMS } from "@/lib/constants";
import type { CarRow, EnergyIndex, IndexDim } from "./types";

/**
 * 能源指数视图（纯函数）
 *
 * 综合能源指数（EEI）每期由 10 个分项构成，末位（index 9）是综合值。
 * 页面只需要三件事：
 *   1) 本期点位与相对上一期的变化（研判维度的判定基准）；
 *   2) 10 个分项的当前读数（条形图，用于解释「指数为什么是这个值」）；
 *   3) 最近若干期的综合值序列（趋势带，仅作观察）。
 *
 * 数据缺口处理：分项缺失或非数值时按 0 处理并保留该行，绝不插值伪造 ——
 * 指数是平台所有研判的唯一基准，宁可显示「数据缺口」也不能补一个好看的数。
 */

/** 综合值取分项数组末位；不足 10 位视为缺口 */
export function compositeOfCar(car: number[] | null | undefined): number | null {
  if (!car || car.length < 10) return null;
  const value = Number(car[car.length - 1]);
  return Number.isFinite(value) ? value : null;
}

function numberAt(car: number[] | null | undefined, index: number): number {
  const value = Number(car?.[index] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

/** 把最新一期与历史序列合成一份可渲染的视图；无数据时返回 null */
export function buildEnergyIndex(input: {
  rows: CarRow[] | null | undefined;
  latest: CarRow | null | undefined;
  /** 趋势带保留的期数 */
  strip?: number;
}): EnergyIndex | null {
  const strip = input.strip ?? 24;
  const rows = (input.rows ?? []).filter((row) => compositeOfCar(row.car) !== null);

  /** 当前读数：优先取 /api/rounds/current 带回的最新一条，避免两个接口时序不同步 */
  let current: CarRow | null = null;
  const latestComposite = compositeOfCar(input.latest?.car);
  if (input.latest && latestComposite !== null) {
    current = input.latest;
  } else if (rows.length > 0) {
    current = rows[rows.length - 1];
  }

  const point = compositeOfCar(current?.car);
  if (point === null || !current) return null;

  /** 上一期 = 与当前读数不同时刻的最近一行（同一 onlinetime 视为同一期） */
  const previous = [...rows].reverse().find((row) => row.onlinetime !== current.onlinetime) ?? null;
  const prevPoint = compositeOfCar(previous?.car);
  const delta = prevPoint === null ? null : Number((point - prevPoint).toFixed(2));

  const dims: IndexDim[] = EEI_DIMS.map((dim) => {
    const value = numberAt(current.car, dim.index);
    const prev = previous ? numberAt(previous.car, dim.index) : null;
    return {
      key: dim.key,
      label: dim.label,
      short: dim.short,
      value,
      delta: prev === null ? null : Number((value - prev).toFixed(2)),
    };
  });

  const series = rows
    .map((row) => compositeOfCar(row.car))
    .filter((value): value is number => value !== null)
    .slice(-strip);

  return {
    point,
    prevPoint,
    delta,
    dims,
    series,
    observedAt: current.onlinetime ?? null,
    source: current.source ?? "es77",
  };
}

/** 分项条形宽度：分项取值范围 1–10，映射到 10%–100% */
export function dimWidth(value: number): number {
  const clamped = Math.max(0, Math.min(10, value));
  return clamped === 0 ? 3 : Math.round((clamped / 10) * 100);
}

/** 变化方向的展示标签（不写「涨跌」，能源口径讲「上行/下行/持平」） */
export function deltaLabel(delta: number | null): string {
  if (delta === null) return "无上一期基准";
  if (delta > 0) return "较上期上行";
  if (delta < 0) return "较上期下行";
  return "与上期持平";
}

/** 上一期的 HH:mm（指数按分钟采集，日期在页面上下文里没有意义） */
export function observedClock(iso: string | null | undefined): string {
  if (!iso) return "--:--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
