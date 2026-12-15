"use client";

import clsx from "clsx";
import { useIntel } from "./world-intel-context";
import { Note, Pill } from "./shared";
import { contributesToHosting, contributesToSector, type WorldIntelSignal } from "@/lib/world-intel";

const SECTOR_SHORT: Record<string, string> = {
  pv: "光伏",
  storage: "储能",
  load: "负荷",
  green: "绿电",
  carbon: "碳资产",
  vpp: "虚拟电厂",
  efficiency: "能效",
  multi: "多能联供",
  heat: "供热",
  index: "综合",
};

/**
 * 情报角标
 *
 * 放在板块竞标卡片与托管项目卡片上，提示「外部环境对当前决策的建议值」。
 * 数据来自 IntelProvider 的静态/在线信号；未匹配到信号时渲染 null。
 */

function matchSignalForSector(sectorKey: string, signals: WorldIntelSignal[]): WorldIntelSignal | null {
  return signals.find((s) => contributesToSector(s, sectorKey)) ?? null;
}

export function IntelImpactBadge({
  sectorKey,
  hostingCode,
  className,
}: {
  /** 板块竞标卡：板块 key（pv / storage / load …） */
  sectorKey?: string;
  /** 托管项目卡：项目 code（HZ-PARK-01 …） */
  hostingCode?: string;
  className?: string;
}) {
  const { signals, source } = useIntel();

  const signal =
    sectorKey != null
      ? matchSignalForSector(sectorKey, signals)
      : hostingCode != null
        ? signals.find((s) => contributesToHosting(s, hostingCode)) ?? null
        : null;

  if (!signal) return null;

  const tone = signal.impact === "up" ? "green" : signal.impact === "down" ? "red" : "mute";
  const sectorLabel = sectorKey ? SECTOR_SHORT[sectorKey] ?? sectorKey : hostingCode;

  return (
    <span className={clsx("inline-flex items-center gap-1.5", className)}>
      <Pill tone={tone}>
        {signal.impact === "up" ? "情报利好" : signal.impact === "down" ? "情报风险" : "持平"}
      </Pill>
      <span className="text-[9.5px] text-text-3">
        {sectorLabel} · {source !== "static" ? "参考建议值" : "静态兜底"}
      </span>
    </span>
  );
}

/**
 * 托管 KPI 情景偏移提示
 *
 * 在 HostingDetail 的 KPI 情景切换区上方展示：「因地缘事件，建议从 met 切到 near」。
 * 仅当信号与 hostingCode 匹配且 impact=down 时出现。
 */
export function IntelShiftNote({ hostingCode }: { hostingCode: string }) {
  const { signals } = useIntel();
  const signal = signals.find((s) => contributesToHosting(s, hostingCode) && s.impact === "down" && s.strength >= 2);
  if (!signal) return null;

  return (
    <Note className="mb-3 border-warning/30 bg-warning/8">
      <span className="font-medium text-warning">情报建议：</span>
      {signal.summary} —— 当前项目 KPI 情景可从「100% 达标」切换为「≥80% 达标」查看现金流差异。
    </Note>
  );
}
