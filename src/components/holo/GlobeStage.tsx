"use client";

import { useEffect, useMemo, useState } from "react";
import s from "./holo.module.css";
import { GlobeCanvas } from "./GlobeCanvas";
import { NodeCallout } from "./NodeCallout";
import { formatCompact, formatSignedBp } from "./ui";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import { useIntel } from "@/components/invest/world-intel-context";
import { SHIFT_BP_BY_STRENGTH } from "@/lib/world-intel";
import {
  LAYER_LABEL,
  mergeParks,
  sectorShort,
} from "./scene-data";
import { useHoloDeckStore, type HoloLayers } from "./store";
import type { HoloSectorSnapshot } from "./useHoloInvestData";
import type { HostingCard } from "@/components/invest/types";

const LAYER_ORDER: (keyof HoloLayers)[] = ["flow", "capital", "risk", "parks"];

export function GlobeStage({
  snapshot,
  snapshotLoading,
  snapshotError,
  onRetrySnapshot,
  hosting,
  hostingLoading,
}: {
  snapshot: HoloSectorSnapshot | null;
  snapshotLoading: boolean;
  snapshotError: unknown;
  onRetrySnapshot: () => void;
  hosting: HostingCard[];
  hostingLoading: boolean;
}) {
  const { signals, source } = useIntel();
  const focusedSignalId = useHoloDeckStore((st) => st.focusedSignalId);
  const focusedNodeId = useHoloDeckStore((st) => st.focusedNodeId);
  const selectedSectorKeys = useHoloDeckStore((st) => st.selectedSectorKeys);
  const layers = useHoloDeckStore((st) => st.layers);
  const autoRotate = useHoloDeckStore((st) => st.autoRotate);
  const selectSignal = useHoloDeckStore((st) => st.selectSignal);
  const selectNode = useHoloDeckStore((st) => st.selectNode);
  const clearFocus = useHoloDeckStore((st) => st.clearFocus);
  const toggleLayer = useHoloDeckStore((st) => st.toggleLayer);
  const setAutoRotate = useHoloDeckStore((st) => st.setAutoRotate);
  const resetView = useHoloDeckStore((st) => st.resetView);

  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    const el = document.getElementById("holo-root");
    if (!document.fullscreenElement) {
      void el?.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const parks = useMemo(() => mergeParks(hosting), [hosting]);
  const maxPicks = snapshot?.maxPicks ?? 5;
  const snap = snapshot;
  const phase = snap?.phase ?? null;

  const lockTarget =
    snap?.lockAt ??
    (snap ? new Date(new Date(snap.serverTime).getTime() + Math.max(0, snap.secondsToLock) * 1000).toISOString() : null);
  const drawTarget =
    snap?.drawAt ??
    (snap ? new Date(new Date(snap.serverTime).getTime() + Math.max(0, snap.secondsToDraw) * 1000).toISOString() : null);
  const lockLeft = useServerCountdown(lockTarget, snap?.serverTime, onRetrySnapshot);
  const drawLeft = useServerCountdown(drawTarget, snap?.serverTime);
  const remaining = phase === "betting" ? lockLeft : phase === "locked" || phase === "drawing" ? drawLeft : null;
  const countdownLabel =
    phase === "betting" ? "距封盘" : phase === "locked" || phase === "drawing" ? "距出清" : "本期状态";
  const phaseText =
    phase === "betting" ? "竞标中" : phase === "locked" ? "已封盘" : phase === "drawing" ? "出清中" : phase === "settled" ? "已出清" : "等待开盘";

  const hostingStats = useMemo(() => {
    const raised = hosting.reduce((sum, p) => sum + (Number(p.raised) || 0), 0);
    const quota = hosting.reduce((sum, p) => sum + (Number(p.totalQuota) || 0), 0);
    return { count: hosting.length, raised, quota, pct: quota > 0 ? (raised / quota) * 100 : null };
  }, [hosting]);

  const topIntelLines = useMemo(() => {
    return signals
      .filter((sg) => sg.impact !== "flat" && sg.sectorKeys.length > 0)
      .slice(0, 2)
      .map((sg) => {
        const bp = (sg.impact === "up" ? 1 : -1) * SHIFT_BP_BY_STRENGTH[sg.strength];
        const sectors = sg.sectorKeys.slice(0, 2).map(sectorShort).join(" / ");
        return `${sg.region} → ${sectors} ${formatSignedBp(bp)}`;
      });
  }, [signals]);

  const affectedSectorsCount = useMemo(() => {
    const set = new Set<string>();
    for (const sg of signals) {
      if (sg.impact === "flat") continue;
      for (const k of sg.sectorKeys) if (k !== "all") set.add(k);
    }
    return set.size;
  }, [signals]);

  const countdownCritical = remaining !== null && remaining <= 30;

  return (
    <section id="holo-stage" className={s.globeStage} aria-label="全球能源流全息沙盘">
      <span className={`${s.corner} ${s.tl}`} aria-hidden />
      <span className={`${s.corner} ${s.tr}`} aria-hidden />
      <span className={`${s.corner} ${s.bl}`} aria-hidden />
      <span className={`${s.corner} ${s.br}`} aria-hidden />

      <div className={s.globeViewport}>
        <div className={s.globeBg} aria-hidden />
        <GlobeCanvas
          signals={signals}
          parks={parks}
          layers={layers}
          selectedSectorKeys={selectedSectorKeys}
          focusedSignalId={focusedSignalId}
          focusedNodeId={focusedNodeId}
          autoRotate={autoRotate}
          onSelectSignal={selectSignal}
          onSelectNode={selectNode}
          onClearFocus={clearFocus}
        />

        <div className={s.stageHead}>
          <h2 className={s.stageTitle}>全球能源流全息沙盘</h2>
          <p className={s.stageSub}>HOLOGRAPHIC ENERGY FLOW · GLOBAL INTELLIGENCE · PROJECT NODES</p>
        </div>

        <div className={s.layerBar} role="group" aria-label="沙盘图层">
          {LAYER_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleLayer(key)}
              className={`${s.layerBtn} ${layers[key] ? s.layerBtnActive : ""}`}
              aria-pressed={layers[key]}
            >
              <i className={s.layerDot} aria-hidden />
              {LAYER_LABEL[key]}
            </button>
          ))}
        </div>

        <div className={s.stageTools}>
          <button
            type="button"
            className={`${s.toolBtn} ${autoRotate ? s.toolBtnActive : ""}`}
            onClick={() => setAutoRotate(!autoRotate)}
            aria-pressed={autoRotate}
            title="开关地球自动旋转"
          >
            <i className={`${s.statusDot} ${autoRotate ? s.dotGreen : s.dotMute}`} aria-hidden />
            自转
          </button>
          <button type="button" className={s.toolBtn} onClick={resetView} title="重置视角与图层">
            重置
          </button>
          <button type="button" className={s.toolBtn} onClick={toggleFullscreen} title="切换全屏">
            {isFull ? "退出全屏" : "全屏"}
          </button>
        </div>

        {snapshotError && snap ? (
          <button type="button" className={s.stageStale} onClick={onRetrySnapshot}>
            快照刷新失败 · 当前显示上次数据 · 重试
          </button>
        ) : null}

        <div className={s.stageHint} aria-hidden>
          <span className={s.legendItem}><i className={`${s.legendLine} ${s.legendEnergy}`} />能源流</span>
          <span className={s.legendItem}><i className={`${s.legendLine} ${s.legendCapital}`} />资金流</span>
          <span className={s.legendItem}><i className={`${s.legendLine} ${s.legendRisk}`} />风险</span>
          <span className={s.legendItem}><i className={`${s.legendDot} ${s.legendPark}`} />园区</span>
          <span className={s.stageHintText}>拖拽旋转 · 点击节点 / 热点查看详情</span>
        </div>

        <NodeCallout signals={signals} parks={parks} maxPicks={maxPicks} />

        {snapshotLoading && !snap ? (
          <div className={s.globeLoading} role="status">
            <span className={s.spinner} aria-hidden />
            正在读取本期态势…
          </div>
        ) : null}

        {!snapshotLoading && !snap && snapshotError ? (
          <div className={s.globeError} role="alert">
            本期竞标快照暂未读取
            <button type="button" className={s.ghostBtn} onClick={onRetrySnapshot}>
              重试
            </button>
          </div>
        ) : null}
      </div>

      <div className={s.kpiStrip}>
        <div className={s.kpiCard}>
          <span className={s.kpiLabel}>本期期号</span>
          <span className={`${s.kpiValue} ${s.kpiCode} num`}>{snap?.round.code ?? "—"}</span>
          <span className={s.kpiSub}>10 选 5 · 5 分钟一期 · 封盘 30s</span>
        </div>
        <div className={`${s.kpiCard} ${countdownCritical ? s.kpiCardDanger : ""}`}>
          <span className={s.kpiLabel}>{countdownLabel}</span>
          <span className={`${s.kpiValue} ${s.kpiCountdown} num`}>
            {remaining !== null ? fmtCountdown(remaining) : snap ? "—" : "--:--"}
          </span>
          <span className={s.kpiSub}>阶段：{phaseText} · 服务器时间校准</span>
        </div>
        <div className={s.kpiCard}>
          <span className={s.kpiLabel}>节能托管募集进度</span>
          <span className={`${s.kpiValue} ${s.kpiGreen} num`}>
            {hostingStats.pct !== null ? `${hostingStats.pct.toFixed(1)}%` : hostingLoading ? "…" : "—"}
          </span>
          <span className={s.progressTrack}>
            <span
              className={s.progressFill}
              style={{ width: `${Math.max(2, Math.min(100, hostingStats.pct ?? 0))}%` }}
            />
          </span>
          <span className={s.kpiSub}>
            {hostingStats.count} 个托管项目 · 已募 {formatCompact(hostingStats.raised)} / {formatCompact(hostingStats.quota)} 积分
          </span>
        </div>
        <div className={s.kpiCard}>
          <span className={s.kpiLabel}>情报 → 决策 映射</span>
          <span className={`${s.kpiValue} ${s.kpiIntelHead}`}>
            {signals.filter((sg) => sg.impact !== "flat").length} 条有效情报 · {affectedSectorsCount} 个板块受影响
          </span>
          <span className={s.kpiIntelLines}>
            {topIntelLines.length > 0
              ? topIntelLines.map((line) => <span key={line}>{line}</span>)
              : <span>{source === "static" ? "静态兜底：当前无显著情报影响" : "当前无显著情报影响"}</span>}
          </span>
        </div>
      </div>
    </section>
  );
}
