"use client";

import clsx from "clsx";

/**
 * 单板块迷你趋势线（Sparkline）
 *
 * 纯 SVG，与 EnergyIndexPanel 里的 TrendStrip 同套路：不引图表库，只画折线 + 末点。
 * 配色：上行 → 成功绿，下行 → 警示红，持平 → 主色蓝（与大屏 PALETTE 对齐）。
 * volatile=true 时末点加呼吸灯动画（CSS keyframes `breathe`，写在 globals）。
 */

type SparklineTone = "up" | "down" | "flat";

const TONE_COLOR: Record<SparklineTone, string> = {
  up: "var(--color-success, #22C55E)",
  down: "var(--color-danger, #FB7185)",
  flat: "var(--color-primary, #38BDF8)",
};

export function SectorSparkline({
  series,
  tone,
  volatile = false,
  className,
}: {
  /** 按时间正序，≥2 个数据点才渲染 */
  series: number[];
  tone: SparklineTone;
  /** 高波动标记：末点显示呼吸灯 */
  volatile?: boolean;
  className?: string;
}) {
  if (series.length < 2) return null;

  const width = 60;
  const height = 18;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;

  const points = series.map((value, index) => {
    const x = (index / (series.length - 1)) * width;
    const y = height - ((value - min) / span) * (height - 4) - 2;
    return { x, y };
  });

  const polylinePoints = points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const last = points[points.length - 1];
  const color = TONE_COLOR[tone];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={clsx("h-[18px] w-[60px] shrink-0", className)}
      preserveAspectRatio="none"
      role="img"
      aria-label="近 24 期走势"
    >
      <polyline
        points={polylinePoints}
        fill="none"
        stroke={color}
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={last.x}
        cy={last.y}
        r={volatile ? 2.5 : 1.8}
        fill={volatile ? "var(--color-danger, #FB7185)" : color}
        className={volatile ? "animate-breathe" : undefined}
      />
    </svg>
  );
}
