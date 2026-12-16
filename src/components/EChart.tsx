"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import * as echarts from "echarts/core";
import { BarChart, CandlestickChart, LineChart, PieChart, GaugeChart, SankeyChart, EffectScatterChart, LinesChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  MarkLineComponent,
  MarkAreaComponent,
  GeoComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

// 按需注册图表模块，减小打包体积
echarts.use([
  CanvasRenderer,
  BarChart,
  CandlestickChart,
  LineChart,
  PieChart,
  GaugeChart,
  SankeyChart,
  EffectScatterChart,
  LinesChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  MarkLineComponent,
  MarkAreaComponent,
  GeoComponent,
]);

export type EChartsOption = echarts.EChartsCoreOption;

/**
 * Canvas 无法解析 CSS 变量（var() 会直接传给 addColorStop 导致抛错），
 * 把 option 里的 var(...) 字符串递归替换成当前计算样式里的实际色值。
 */
function resolveCssVars(option: unknown): unknown {
  if (typeof option !== "string" || !option.includes("var(--")) return option;
  const cs = getComputedStyle(document.documentElement);
  const re = /var\((--[\w-]+)(?:,\s*([^)]*))\)/g;
  const out = option.replace(re, (_m, name: string, fallback?: string) => {
    const resolved = cs.getPropertyValue(name.trim()).trim();
    return resolved || (fallback ?? "").trim() || "";
  });
  return out;
}

function resolveOptionColors(option: unknown): unknown {
  if (Array.isArray(option)) return option.map(resolveOptionColors);
  if (option && typeof option === "object") {
    const next: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(option)) next[k] = resolveOptionColors(v);
    return next;
  }
  return resolveCssVars(option);
}

export function EChart({
  option,
  height = 220,
  className,
}: {
  option: EChartsOption;
  height?: number;
  className?: string;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const { convertDeep } = useLanguage();
  const localizedOption = useMemo(() => convertDeep(option), [option, convertDeep]);

  useEffect(() => {
    if (!holder.current) return;
    const instance = echarts.init(holder.current, undefined, { renderer: "canvas" });
    chart.current = instance;
    const onResize = () => instance.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(resolveOptionColors(localizedOption) as EChartsOption, true);
  }, [localizedOption]);

  return <div ref={holder} className={className} style={{ height, width: "100%" }} />;
}

export const AXIS_STYLE = {
  axisLine: { lineStyle: { color: "#e5e7eb" } },
  axisLabel: { color: "#9ca3af", fontSize: 10, fontFamily: "JetBrains Mono, monospace" },
  splitLine: { lineStyle: { color: "#f3f4f6" } },
} as const;
