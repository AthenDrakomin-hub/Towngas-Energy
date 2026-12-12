"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { EffectScatterChart, LineChart, MapChart, RadarChart, ScatterChart } from "echarts/charts";
import {
  GeoComponent,
  GridComponent,
  LegendComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

/**
 * 大屏图表容器
 *
 * 用 `echarts/core` + 显式注册（与业务页 `components/EChart.tsx` 同一套路），
 * 而不是整包 `import * as echarts from "echarts"` —— 后者在 Turbopack 产物里
 * 会出现 `nW[a] is not a constructor`（图表类拿不到），整页白屏。
 * 大屏额外需要 map / scatter / effectScatter / radar，因此在这里补齐注册。
 */
echarts.use([
  CanvasRenderer,
  LineChart,
  MapChart,
  RadarChart,
  ScatterChart,
  EffectScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  GeoComponent,
  RadarComponent,
  VisualMapComponent,
]);

export type ScreenOption = echarts.EChartsCoreOption;

export const PALETTE = {
  bg: "transparent",
  text: "#F8FAFC",
  sub: "#9696A0",
  axis: "rgba(56,189,248,0.22)",
  split: "rgba(56,189,248,0.10)",
  primary: "#38BDF8",
  ok: "#22C55E",
  warn: "#F59E0B",
  bad: "#FB7185",
};

let themeReady = false;

/** 注册深色主题：所有大屏图表统一 theme="dashboard" */
export function ensureDashboardTheme() {
  if (themeReady) return;
  echarts.registerTheme("dashboard", {
    backgroundColor: PALETTE.bg,
    textStyle: { color: PALETTE.text, fontFamily: "ui-monospace, Consolas, monospace" },
    title: { textStyle: { color: PALETTE.text } },
    legend: { textStyle: { color: PALETTE.sub } },
    tooltip: {
      backgroundColor: "#0E1626",
      borderColor: "rgba(56,189,248,0.35)",
      textStyle: { color: PALETTE.text, fontSize: 12 },
    },
    categoryAxis: {
      axisLine: { lineStyle: { color: PALETTE.axis } },
      axisTick: { show: false },
      axisLabel: { color: PALETTE.sub, fontSize: 11 },
      splitLine: { show: false, lineStyle: { color: PALETTE.split } },
    },
    valueAxis: {
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: PALETTE.sub, fontSize: 11 },
      splitLine: { lineStyle: { color: PALETTE.split } },
    },
    radar: {
      axisLine: { lineStyle: { color: PALETTE.axis } },
      splitLine: { lineStyle: { color: PALETTE.split } },
      splitArea: { areaStyle: { color: ["transparent", "rgba(56,189,248,0.04)"] } },
      axisName: { color: PALETTE.sub, fontSize: 11 },
    },
    color: [PALETTE.primary, PALETTE.ok, PALETTE.warn, PALETTE.bad, "#A78BFA"],
  });
  themeReady = true;
}

let mapReady: Promise<void> | null = null;

/** 中国地图 GeoJSON 在 public/geo/china.json，本地加载，不依赖第三方运行时接口 */
export function ensureChinaMap(): Promise<void> {
  if (!mapReady) {
    mapReady = fetch("/geo/china.json", { cache: "force-cache" })
      .then((r) => r.json())
      .then((geo) => {
        echarts.registerMap("china", geo);
      })
      .catch((err) => {
        mapReady = null;
        throw err;
      });
  }
  return mapReady;
}

export function ScreenChart({
  option,
  height,
  width = "100%",
}: {
  option: ScreenOption;
  height: number | string;
  width?: number | string;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    ensureDashboardTheme();
    if (!holder.current) return;
    const instance = echarts.init(holder.current, "dashboard", { renderer: "canvas" });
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
    chart.current?.setOption(option, true);
  }, [option]);

  return <div ref={holder} style={{ height, width }} />;
}
