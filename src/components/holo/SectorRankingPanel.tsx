"use client";

import Link from "next/link";
import s from "./holo.module.css";
import { AppIcon } from "@/components/AppIcon";
import { HoloPanel, PHASE_TEXT, PHASE_TONE, Pill, SkeletonRows } from "./ui";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import { useIntel } from "@/components/invest/world-intel-context";
import type { HoloSectorSnapshot } from "./useHoloInvestData";
import { HOLO_SECTOR_MAP, sectorShort } from "./scene-data";
import { useHoloDeckStore } from "./store";
import { fmtInt } from "@/lib/format";

export function SectorRankingPanel({
  snapshot,
  loading,
  error,
  onRetry,
}: {
  snapshot: HoloSectorSnapshot | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const { signals } = useIntel();
  const showToast = useHoloDeckStore((st) => st.showToast);
  const selected = useHoloDeckStore((st) => st.selectedSectorKeys);
  const toggleSector = useHoloDeckStore((st) => st.toggleSector);
  const focusedSignalId = useHoloDeckStore((st) => st.focusedSignalId);
  const focusedSignal = focusedSignalId ? signals.find((sg) => sg.id === focusedSignalId) ?? null : null;

  const snap = snapshot;
  const maxPicks = snap?.maxPicks ?? 5;

  const lockTarget =
    snap?.lockAt ??
    (snap ? new Date(new Date(snap.serverTime).getTime() + Math.max(0, snap.secondsToLock) * 1000).toISOString() : null);
  const drawTarget =
    snap?.drawAt ??
    (snap ? new Date(new Date(snap.serverTime).getTime() + Math.max(0, snap.secondsToDraw) * 1000).toISOString() : null);

  const lockLeft = useServerCountdown(lockTarget, snap?.serverTime, onRetry);
  const drawLeft = useServerCountdown(drawTarget, snap?.serverTime);

  const phase = snap?.phase ?? null;
  const remaining =
    phase === "betting" ? lockLeft : phase === "locked" || phase === "drawing" ? drawLeft : null;
  const countdownLabel =
    phase === "betting" ? "距截止" : phase === "locked" || phase === "drawing" ? "距结算" : "本期已结算";

  const ranking = snap?.ranking ?? [];
  const maxAbs = Math.max(1, ...ranking.map((r) => Math.abs(r.delta)));
  const winnerSet = new Set(snap?.winners ?? []);

  const handleToggle = (key: string) => {
    if (selected.includes(key)) {
      toggleSector(key, maxPicks);
      return;
    }
    if (selected.length >= maxPicks) {
      showToast(`每期最多选 ${maxPicks} 个板块`, "warning");
      return;
    }
    toggleSector(key, maxPicks);
  };

  const countdownTone = remaining !== null && remaining <= 30 ? s.countdownDanger : "";

  return (
    <HoloPanel
      id="holo-ranking"
      title="能源板块竞标"
      en="SECTORS"
      className="panelRanking"
      right={
        phase ? (
          <Pill tone={PHASE_TONE[phase] ?? "cyan"}>{PHASE_TEXT[phase] ?? phase}</Pill>
        ) : null
      }
      bodyClassName={s.rankingBody}
    >
      <div className={s.rankMeta}>
        <span className={s.roundCode}>{snap?.round.code ?? (loading ? "读取中…" : "—")}</span>
        <span className={s.rankMetaRight}>
          <span className={s.countdownLabel}>{countdownLabel}</span>
          <span className={`${s.countdown} ${countdownTone}`}>
            {remaining !== null ? fmtCountdown(remaining) : snap ? "—" : "--:--"}
          </span>
        </span>
      </div>

      {loading && !snap ? (
        <SkeletonRows rows={6} />
      ) : !snap ? (
        <div className={s.panelState}>
          <p>{error ? "本期竞标数据读取失败" : "本期竞标尚未开始"}</p>
          <button type="button" className={s.ghostBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : (
        <div className={s.rankList} role="group" aria-label="本期板块竞标排名，点击可选中或取消板块">
          {ranking.map((row) => {
            const picked = selected.includes(row.key);
            const winner = winnerSet.has(row.key);
            const barWidth = row.delta === 0 ? 0 : Math.max(8, Math.round((Math.abs(row.delta) / maxAbs) * 100));
            const isLeader = snap.leader === row.key || row.rank === 1;
            const deltaClass = row.delta > 0 ? s.txtUp : row.delta < 0 ? s.txtDown : s.txtMute;
            const intelFocused = Boolean(
              focusedSignal &&
                (focusedSignal.sectorKeys.includes(row.key) || focusedSignal.sectorKeys.includes("all")),
            );
            const intelClass = intelFocused
              ? focusedSignal?.impact === "up"
                ? s.rankRowIntelUp
                : focusedSignal?.impact === "down"
                  ? s.rankRowIntelDown
                  : s.rankRowIntelFlat
              : "";
            return (
              <button
                key={row.key}
                type="button"
                onClick={() => handleToggle(row.key)}
                className={`${s.rankRow} ${picked ? s.rankRowPicked : ""} ${winner ? s.rankRowWinner : ""} ${intelClass}`}
                aria-pressed={picked}
                aria-current={intelFocused ? "true" : undefined}
                title={`${intelFocused ? "当前情报关联板块 · " : ""}${row.label} · 变化 ${
                  row.delta > 0 ? "+" : ""
                }${row.delta}`}
              >
                <span className={`${s.rankNo} ${isLeader ? s.rankNoLeader : ""}`}>
                  {String(row.rank).padStart(2, "0")}
                </span>
                <span className={s.rankName}>
                  {HOLO_SECTOR_MAP[row.key]?.short ?? row.short}
                  {picked ? <span className={s.rankIntel}>✓</span> : null}
                </span>
                <span className={s.rankBarTrack} aria-hidden>
                  <span
                    className={`${s.rankBarFill} ${row.delta > 0 ? s.rankBarUp : row.delta < 0 ? s.rankBarDown : s.rankBarLow} ${
                      picked ? s.rankBarPicked : ""
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </span>
                <span className={`${s.rankDelta} ${deltaClass}`}>
                  {row.delta > 0 ? "+" : ""}
                  {row.delta}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className={s.rankFoot}>
        <span title="每期 1 个中标板块 · 选 1–5 个 · 倍数 ×1.95–9.75 · 截止前 30s 停止提交">
          每期 1 个中标板块 · 选 1–5 个
        </span>
        {error && snap ? (
          <button type="button" className={`${s.textLinkBtn} ${s.txtWarn}`} onClick={onRetry}>
            刷新失败 · 重试
          </button>
        ) : snap && snap.myBets.length > 0 ? (
          <span className={s.textLinkBtn}>
            已参与 {snap.myBets.length} 个板块 / {fmtInt(snap.myBets.reduce((a, b) => a + b.stake, 0))} 积分
          </span>
        ) : null}
      </div>

      <Link href="/history" className={s.rankHistoryLink}>
        <AppIcon name="history" size={12} />
        历史指标
        <AppIcon name="arrowRight" size={12} />
      </Link>
    </HoloPanel>
  );
}
