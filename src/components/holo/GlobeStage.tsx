"use client";

import { useEffect, useMemo, useState } from "react";
import s from "./holo.module.css";
import { GlobeCanvas } from "./GlobeCanvas";
import { NodeCallout } from "./NodeCallout";
import { AppIcon } from "@/components/AppIcon";
import type { HoloSectorHistoryRow } from "./useHoloInvestData";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import { useIntel } from "@/components/invest/world-intel-context";

import { LAYER_LABEL, mergeParks } from "./scene-data";
import { useHoloDeckStore, type HoloLayers } from "./store";
import type { HoloSectorSnapshot } from "./useHoloInvestData";

const LAYER_ORDER: (keyof HoloLayers)[] = ["flow", "capital", "risk", "parks"];

export function GlobeStage({
  snapshot,
  snapshotLoading,
  snapshotError,
  onRetrySnapshot,
  historyRow,
}: {
  snapshot: HoloSectorSnapshot | null;
  snapshotLoading: boolean;
  snapshotError: unknown;
  onRetrySnapshot: () => void;
  historyRow?: HoloSectorHistoryRow | null;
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
  const globeZoom = useHoloDeckStore((st) => st.globeZoom);
  const zoomGlobe = useHoloDeckStore((st) => st.zoomGlobe);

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

  // 竞标页仅保留园区地理节点；节能托管项目独立在 /invest/hosting 展示
  const parks = useMemo(() => mergeParks([]), []);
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
    phase === "betting" ? "距截止" : phase === "locked" || phase === "drawing" ? "距结算" : "本期状态";
  const phaseText =
    phase === "betting" ? "竞标中" : phase === "locked" ? "已截止" : phase === "drawing" ? "结算中" : phase === "settled" ? "已结算" : "待开始";

  const countdownCritical = remaining !== null && remaining <= 30;
  const lastWinner = historyRow?.winnerLabels?.[0] ?? "—";
  const lastSettle = historyRow?.settleTime
    ? new Date(historyRow.settleTime).toLocaleTimeString("zh-CN", { hour12: false, hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <section id="holo-stage" className={s.globeStage} aria-label="零碳智慧园区能源运营全景">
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
          zoom={globeZoom}
          onZoom={(delta) => zoomGlobe(delta)}
        />

        <div className={s.stageHead}>
          <h2 className={s.stageTitle}>零碳智慧园区能源运营全景</h2>
          <p className={s.stageSub}>ENERGY FLOW · CARBON PARK</p>
        </div>

        <div className={s.layerBar} role="group" aria-label="地图图层">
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
            className={s.toolBtnIcon}
            onClick={() => zoomGlobe(-0.2)}
            disabled={globeZoom <= 1}
            title="缩小地图"
            aria-label="缩小地图"
          >
            −
          </button>
          <button
            type="button"
            className={s.toolBtnIcon}
            onClick={() => zoomGlobe(0.2)}
            disabled={globeZoom >= 1.8}
            title={`放大地图（当前 ${Math.round(globeZoom * 100)}%）`}
            aria-label="放大地图"
          >
            ＋
          </button>
          <button
            type="button"
            className={`${s.toolBtnIcon} ${autoRotate ? s.toolBtnActive : ""}`}
            onClick={() => setAutoRotate(!autoRotate)}
            aria-pressed={autoRotate}
            title={autoRotate ? "暂停自动旋转" : "开启自动旋转"}
            aria-label={autoRotate ? "暂停自动旋转" : "开启自动旋转"}
          >
            <AppIcon name="globe" size={14} />
          </button>
          <button type="button" className={s.toolBtnIcon} onClick={resetView} title="重置视角与图层" aria-label="重置视角与图层">
            <AppIcon name="refresh" size={14} />
          </button>
          <button
            type="button"
            className={s.toolBtnIcon}
            onClick={toggleFullscreen}
            title={isFull ? "退出全屏" : "全屏"}
            aria-label={isFull ? "退出全屏" : "全屏"}
          >
            <AppIcon name="external" size={14} />
          </button>
        </div>

        {snapshotError && snap ? (
          <button type="button" className={s.stageStale} onClick={onRetrySnapshot}>
            数据刷新失败 · 当前显示上次数据 · 重试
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
            本期竞标数据暂未读取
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
          <span className={s.kpiSub}>{phaseText} · 5 分钟一期</span>
        </div>
        <div className={`${s.kpiCard} ${countdownCritical ? s.kpiCardDanger : ""}`}>
          <span className={s.kpiLabel}>{countdownLabel}</span>
          <span className={`${s.kpiValue} ${s.kpiCountdown} num`} title="服务器时间校准">
            {remaining !== null ? fmtCountdown(remaining) : snap ? "—" : "--:--"}
          </span>
          <span className={s.kpiSub}>{phase === "betting" ? "截止前 30 秒停止提交" : `阶段：${phaseText}`}</span>
        </div>
        <div className={s.kpiCard}>
          <span className={s.kpiLabel}>上期结果</span>
          <span className={`${s.kpiValue} ${s.kpiWinner}`}>{lastWinner}</span>
          <span className={s.kpiSub}>{lastSettle ? `公布时间 ${lastSettle}` : "等待上期结果"}</span>
        </div>
      </div>
    </section>
  );
}
