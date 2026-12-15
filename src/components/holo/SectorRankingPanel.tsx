"use client";

import s from "./holo.module.css";
import { HoloPanel, PHASE_TEXT, PHASE_TONE, Pill, SkeletonRows, formatSignedBp } from "./ui";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import { sectorIntelShiftBp } from "@/lib/world-intel";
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
  const openDrawer = useHoloDeckStore((st) => st.openDrawer);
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
    phase === "betting" ? "距封盘" : phase === "locked" || phase === "drawing" ? "距出清" : "本期已出清";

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
      title="本期竞标榜 · 10 选 5"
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
          <p>{error ? "本期竞标快照读取失败" : "本期尚未开盘"}</p>
          <button type="button" className={s.ghostBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : (
        <div className={s.rankList} role="group" aria-label="本期板块竞标排名，点击可选中或取消板块">
          {ranking.map((row) => {
            const picked = selected.includes(row.key);
            const winner = winnerSet.has(row.key);
            const { shiftBp, contributions } = sectorIntelShiftBp(signals, row.key);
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
            const tip = contributions.length
              ? contributions
                  .map((c) => `${c.title}（参考 ${formatSignedBp(c.shiftBp)}）`)
                  .join("；")
              : "无关联情报";
            return (
              <button
                key={row.key}
                type="button"
                onClick={() => handleToggle(row.key)}
                className={`${s.rankRow} ${picked ? s.rankRowPicked : ""} ${winner ? s.rankRowWinner : ""} ${intelClass}`}
                aria-pressed={picked}
                aria-current={intelFocused ? "true" : undefined}
                title={`${intelFocused ? "当前情报关联板块 · " : ""}${row.label} · 读数 ${row.value} · 变化 ${
                  row.delta > 0 ? "+" : ""
                }${row.delta} · ${tip}`}
              >
                <span className={`${s.rankNo} ${isLeader ? s.rankNoLeader : ""}`}>
                  {String(row.rank).padStart(2, "0")}
                </span>
                <span className={s.rankName}>
                  {HOLO_SECTOR_MAP[row.key]?.short ?? row.short}
                  {contributions.length ? (
                    <span
                      className={`${s.rankIntel} ${shiftBp >= 0 ? s.txtUp : s.txtDown}`}
                      aria-label={`情报参考修正 ${formatSignedBp(shiftBp)}`}
                    >
                      {shiftBp >= 0 ? "▲" : "▼"}
                    </span>
                  ) : null}
                </span>
                <span className={s.rankBarTrack} aria-hidden>
                  <span
                    className={`${s.rankBarFill} ${row.rank <= 5 ? s.rankBarTop : s.rankBarLow} ${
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
        <span>
          前 5 名中标 · 命中返还 ×{snap ? snap.odds.toFixed(2) : "1.95"} · 封盘前 30s 停止提交
        </span>
        {error && snap ? (
          <button type="button" className={`${s.textLinkBtn} ${s.txtWarn}`} onClick={onRetry}>
            刷新失败 · 重试
          </button>
        ) : snap && snap.myBets.length > 0 ? (
          <button type="button" className={s.textLinkBtn} onClick={() => openDrawer("simulate")}>
            已投 {snap.myBets.length} 笔 / {fmtInt(snap.myBets.reduce((a, b) => a + b.stake, 0))} 积分
          </button>
        ) : null}
      </div>
    </HoloPanel>
  );
}
