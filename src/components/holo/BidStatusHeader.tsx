"use client";

import { useEffect, useState } from "react";
import s from "./holo.module.css";
import { Pill } from "./ui";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import type { HoloSectorHistoryRow, HoloSectorSnapshot } from "./useHoloInvestData";

const PHASE_LABEL: Record<string, string> = {
  betting: "竞标中",
  locked: "已截止",
  drawing: "结算中",
  settled: "已结算",
};

const PHASE_TONE: Record<string, "green" | "amber" | "cyan" | "mute"> = {
  betting: "green",
  locked: "amber",
  drawing: "cyan",
  settled: "mute",
};

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function BidStatusHeader({
  snapshot,
  historyRow,
  loggedIn,
}: {
  snapshot: HoloSectorSnapshot | null;
  historyRow?: HoloSectorHistoryRow | null;
  loggedIn?: boolean;
}) {
  const [clock, setClock] = useState("--:--:--");
  useEffect(() => {
    const tick = () => {
      setClock(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const phase = snapshot?.phase ?? null;
  const lockTarget =
    snapshot?.lockAt ??
    (snapshot
      ? new Date(new Date(snapshot.serverTime).getTime() + Math.max(0, snapshot.secondsToLock) * 1000).toISOString()
      : null);
  const drawTarget =
    snapshot?.drawAt ??
    (snapshot
      ? new Date(new Date(snapshot.serverTime).getTime() + Math.max(0, snapshot.secondsToDraw) * 1000).toISOString()
      : null);
  const lockLeft = useServerCountdown(lockTarget, snapshot?.serverTime);
  const drawLeft = useServerCountdown(drawTarget, snapshot?.serverTime);
  const remaining = phase === "betting" ? lockLeft : phase === "locked" || phase === "drawing" ? drawLeft : null;
  const countdownLabel = phase === "betting" ? "距截止" : phase === "locked" || phase === "drawing" ? "距结算" : "本期状态";
  const participation = snapshot?.myBets?.length
    ? `已参与 ${snapshot.myBets.length} 个板块`
    : loggedIn
      ? "未参与"
      : "未登录";

  return (
    <div className={s.bidHeader}>
      <div className={s.bidHeaderRound}>
        <span className={s.bidHeaderRoundCode}>{snapshot?.round.code ?? "读取本期期号…"}</span>
        {phase ? <Pill tone={PHASE_TONE[phase] ?? "cyan"}>{PHASE_LABEL[phase] ?? phase}</Pill> : null}
      </div>
      <div className={s.bidHeaderItem}>
        <span>平台时间</span>
        <b className="num">{clock}</b>
      </div>
      <div className={s.bidHeaderItem}>
        <span>{countdownLabel}</span>
        <b className={`num ${remaining !== null && remaining <= 30 ? s.bidHeaderDanger : ""}`}>
          {remaining !== null ? fmtCountdown(remaining) : snapshot ? "—" : "--:--"}
        </b>
      </div>
      <div className={s.bidHeaderItem}>
        <span>上期结果</span>
        <b className={s.bidHeaderWinner}>
          {historyRow?.winnerLabels?.[0] ?? "—"}
          {historyRow?.settleTime ? <i>{fmtTime(historyRow.settleTime)}</i> : null}
        </b>
      </div>
      <div className={s.bidHeaderItem}>
        <span>我的参与</span>
        <b>{participation}</b>
      </div>
    </div>
  );
}
