"use client";

import { useMemo } from "react";
import s from "./holo.module.css";
import { HoloPanel, SkeletonRows, Sparkline, formatClock } from "./ui";
import type { EnergyIndex } from "@/components/invest/types";
import { useIntel } from "@/components/invest/world-intel-context";
import { activeSignals } from "@/lib/world-intel";

export function IndexMarketPanel({
  index,
  loading,
  error,
  onRetry,
}: {
  index: EnergyIndex | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const { signals } = useIntel();

  const counts = useMemo(() => {
    const active = activeSignals(signals).filter((sg) => sg.impact !== "flat");
    const sectors = new Set<string>();
    for (const sg of active) {
      for (const k of sg.sectorKeys) if (k !== "all") sectors.add(k);
    }
    return {
      total: active.length,
      up: active.filter((sg) => sg.impact === "up").length,
      down: active.filter((sg) => sg.impact === "down").length,
      sectors: sectors.size,
    };
  }, [signals]);

  const point = index?.point ?? null;
  const delta = index?.delta ?? null;
  const deltaClass = delta === null ? s.txtMute : delta > 0 ? s.txtUp : delta < 0 ? s.txtDown : s.txtMute;

  return (
    <HoloPanel
      id="holo-index"
      title="综合能源指数 · 情报概览"
      en="EEI · INTEL"
      className="panelIndex"
      bodyClassName={s.indexBody}
    >
      <div className={s.indexTop}>
        <div className={s.indexValueWrap}>
          <span className={s.indexValue}>{point !== null ? point.toFixed(1) : loading ? "…" : "—"}</span>
          <span className={s.indexUnit}>点</span>
        </div>
        <div className={s.indexDeltaWrap}>
          <span className={`${s.indexDelta} ${deltaClass}`}>
            {delta === null ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(2)}`}
          </span>
          <span className={s.indexDeltaLabel}>较上期</span>
        </div>
        <span className={s.indexPeriods}>
          近 {index?.series?.length || 0} 期
          <span className={s.indexObs}>观测 {formatClock(index?.observedAt)}</span>
        </span>
      </div>

      {loading && !index ? (
        <SkeletonRows rows={3} />
      ) : (
        <div className={s.indexChartWrap}>
          {index && index.series.length > 0 ? (
            <Sparkline values={index.series} height={92} className={s.indexSpark} />
          ) : (
            <div className={s.chartEmpty}>
              {error ? (
                <>
                  指数读取失败{" "}
                  <button type="button" className={s.inlineRetry} onClick={onRetry}>
                    重试
                  </button>
                </>
              ) : (
                "暂无指数序列"
              )}
            </div>
          )}
        </div>
      )}

      <div className={s.macroGrid}>
        <div className={s.macroTile}>
          <span className={s.macroLabel}>有效情报</span>
          <span className={`${s.macroValue} num`}>{counts.total}</span>
          <span className={s.macroSub}>条 · 未过期</span>
        </div>
        <div className={s.macroTile}>
          <span className={s.macroLabel}>利好消息</span>
          <span className={`${s.macroValue} ${s.txtUp} num`}>{counts.up}</span>
          <span className={s.macroSub}>参考正向</span>
        </div>
        <div className={s.macroTile}>
          <span className={s.macroLabel}>风险提示</span>
          <span className={`${s.macroValue} ${s.txtDown} num`}>{counts.down}</span>
          <span className={s.macroSub}>参考负向</span>
        </div>
        <div className={s.macroTile}>
          <span className={s.macroLabel}>影响板块</span>
          <span className={`${s.macroValue} ${s.txtCyan} num`}>{counts.sectors}</span>
          <span className={s.macroSub}>个 / 共 10 个</span>
        </div>
      </div>

      <p className={s.panelFoot}>
        口径：EEI 来自 car_results 采集 · 小卡为情报统计 · 缺失显示「—」
        {error && index ? (
          <>
            {" · "}
            <button type="button" className={`${s.textLinkBtn} ${s.txtWarn}`} onClick={onRetry}>
              刷新失败 · 重试
            </button>
          </>
        ) : null}
      </p>
    </HoloPanel>
  );
}
