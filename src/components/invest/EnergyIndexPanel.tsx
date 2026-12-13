"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { COPY } from "@/lib/copy";
import { deltaLabel, dimWidth, observedClock } from "./energy";
import { SectorSparkline } from "./SectorSparkline";
import { DimBar, ErrorNote, LoadingNote, Note, Panel, Pill, SectionHeading } from "./shared";
import type { CarRow, EnergyIndex, IndexDim } from "./types";

/**
 * 近 N 期综合指数的趋势带（纯 SVG，不引图表库）
 * 只表达「最近怎么走」，不带坐标轴与刻度 —— 报告里的示意小图。
 */
function TrendStrip({ series }: { series: number[] }) {
  if (series.length < 2) return null;
  const width = 100;
  const height = 26;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const points = series.map((value, index) => {
    const x = (index / (series.length - 1)) * width;
    const y = height - ((value - min) / span) * (height - 4) - 2;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const area = `0,${height} ${points.join(" ")} ${width},${height}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-8 w-full"
      role="img"
      aria-label="近 24 期综合能源指数"
    >
      <polygon points={area} fill="var(--color-primary)" opacity="0.08" />
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="1.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** 高波动判定：近 24 期标准差 ≥1.0 点，或末 3 期 delta 绝对值均值 ≥0.5 点 */
function isVolatile(series: number[]): boolean {
  if (series.length < 2) return false;
  const mean = series.reduce((a, b) => a + b, 0) / series.length;
  const std = Math.sqrt(series.reduce((a, v) => a + (v - mean) ** 2, 0) / series.length);
  if (std >= 1.0) return true;
  const last3 = series.slice(-3);
  if (last3.length >= 2) {
    const deltas = last3.slice(1).map((v, i) => Math.abs(v - last3[i]));
    const avgAbsDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    if (avgAbsDelta >= 0.5) return true;
  }
  return false;
}

/** 从 car_history rows 里按 dim.index 抽最新 24 期序列（时间正序，缺口按 0） */
function dimSeries(rows: CarRow[] | undefined, dimIndex: number, limit = 24): number[] {
  if (!rows?.length) return [];
  return rows.slice(-limit).map((row) => {
    const value = Number(row.car?.[dimIndex] ?? 0);
    return Number.isFinite(value) ? value : 0;
  });
}

/**
 * 本期能源指数
 *
 * 指数是平台所有研判维度的唯一基准，所以它必须是页面上最「像数据」的一块：
 * 一个点位、一个变化、十个分项。分项条形用 1–10 的实际读数映射宽度，
 * 不做平滑、不补值 —— 缺数据就显示 0 并在脚注里说明。
 *
 * history：/api/car/history 拉回的 CarRow[]，用于画每个分项的近 24 期 Sparkline。
 * 缺省（未传）时分项只画静态宽度条，不画趋势线 —— 组件保持向后兼容。
 */
export function EnergyIndexPanel({
  index,
  isLoading,
  error,
  onRetry,
  history,
}: {
  index: EnergyIndex | null;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  /** 可选：/api/car/history?limit=60 拉回的 rows，用于分项 Sparkline */
  history?: CarRow[];
}) {
  const deltaTone =
    index?.delta === null || index?.delta === undefined
      ? "text-text-3"
      : index.delta > 0
        ? "text-primary-dark"
        : index.delta < 0
          ? "text-text-2"
          : "text-text-3";

  // 每个分项的 24 期序列 + 波动标记（useMemo 避免每次 render 重算）
  const dimSparklines = useMemo(() => {
    if (!index || !history?.length) return null;
    // dim.index 在 types.ts 的 IndexDim 里没有直接暴露，
    // 但 buildEnergyIndex 里 dims 的顺序与 EEI_DIMS（constants.ts）一致，
    // 用 dim.key 反查 EEI_DIMS 拿到 index
    const EEI_INDEX_BY_KEY: Record<string, number> = {
      pv: 0, ess: 1, load: 2, green: 3, carbon: 4,
      vpp: 5, eff: 6, multi: 7, heat: 8, composite: 9,
    };
    return index.dims.map((dim: IndexDim) => {
      const eeiIdx = EEI_INDEX_BY_KEY[dim.key] ?? 0;
      const series = dimSeries(history, eeiIdx);
      const tone: "up" | "down" | "flat" =
        dim.delta !== null && dim.delta > 0 ? "up" : dim.delta !== null && dim.delta < 0 ? "down" : "flat";
      return {
        key: dim.key,
        series,
        tone,
        volatile: isVolatile(series),
      };
    });
  }, [index, history]);

  return (
    <Panel>
      <SectionHeading
        title="本期能源指数"
        hint={`${COPY.entity.index}（${COPY.entity.indexShort}）每 5 分钟采集一次，是本期标段发布与清算共用的唯一基准。`}
        right={
          index ? (
            <>
              <Pill tone="green">数据时刻 {observedClock(index.observedAt)}</Pill>
              <span className="hidden sm:inline">近 {index.series.length} 期</span>
            </>
          ) : null
        }
      />

      {isLoading ? (
        <LoadingNote text="读取指数数据…" />
      ) : error ? (
        <ErrorNote message="指数数据读取失败，研判维度仍可查看口径说明。" onRetry={onRetry} />
      ) : !index ? (
        <LoadingNote text="指数数据尚未回采，等待采集节点上报。" />
      ) : (
        <>
          <div className="mt-4 grid gap-5 lg:grid-cols-[220px_1fr] lg:gap-7">
            {/* 左侧：综合点位 + 变化 + 趋势带 */}
            <div className="border-line lg:border-r lg:pr-6">
              <div className="text-[10px] font-medium tracking-[0.08em] text-text-3">综合点位</div>
              <div className="mt-1 flex items-end gap-1.5">
                <span className="num text-[34px] leading-none font-semibold text-text-1">{index.point.toFixed(1)}</span>
                <span className="mb-1 text-[11px] text-text-3">{COPY.entity.indexUnit}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                <span className={clsx("num font-semibold", deltaTone)}>
                  {index.delta === null ? "--" : `${index.delta > 0 ? "+" : ""}${index.delta.toFixed(1)}`}
                </span>
                <span className="text-text-3">{deltaLabel(index.delta)}</span>
                <span className="text-text-4">·</span>
                <span className="num text-text-3">上期 {index.prevPoint === null ? "--" : index.prevPoint.toFixed(1)}</span>
              </div>
              <div className="mt-3 opacity-90">
                <TrendStrip series={index.series} />
              </div>
              <div className="mt-1 flex items-center justify-between text-[9px] text-text-4">
                <span>近 {index.series.length} 期综合值</span>
                <span className="num">
                  {index.series[0]?.toFixed(1) ?? "--"} → {index.point.toFixed(1)}
                </span>
              </div>
            </div>

            {/* 右侧：十个分项（含 Sparkline） */}
            <div>
              <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
                {index.dims.map((dim) => {
                  const spark = dimSparklines?.find((s) => s.key === dim.key);
                  return (
                    <div key={dim.key} className="min-w-0">
                      <DimBar label={dim.short} value={dim.value} width={dimWidth(dim.value)} />
                      {spark && spark.series.length >= 2 ? (
                        <div className="mt-1 flex items-center gap-1.5">
                          <SectorSparkline series={spark.series} tone={spark.tone} volatile={spark.volatile} />
                          {spark.volatile ? (
                            <span className="num text-[9px] font-medium text-danger">波动</span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-text-3">
                <span className="text-text-2">口径</span>
                <span>负荷区间：≥6 高位 / ≤5 低位</span>
                <span aria-hidden>·</span>
                <span>波动幅度：变动 ≥2 点剧烈 / ≤1 点平缓</span>
                <span aria-hidden>·</span>
                <span>持平视为本期无效，份额原路退回</span>
              </div>
            </div>
          </div>

          <Note className="mt-4">
            分项读数按 1–10 归一，末位「综合」即本期研判基准点位。指数来自采集节点上报的时序数据，
            采集缺口期间相关维度判为无效并原路退回份额 —— 平台不插值、不补数。
          </Note>
        </>
      )}
    </Panel>
  );
}
