"use client";

import { useQuery } from "@tanstack/react-query";
import { Shell } from "@/components/Shell";
import { Card } from "@/components/ui/display/Card";
import { fmtInt } from "@/lib/format";
import { roundPeriodNo } from "@/components/invest/labels";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";

/**
 * /signal —— 板块竞标看板（10 选 5，5 分钟一期）
 *
 * 公开披露：本期龙头与榜单、出清阶段与倒计时、近 12 期出清结果（龙头 / 中标板块 / 出清耗时）。
 * 参与入口在 /invest「板块竞标」。
 */

type Sector = { key: string; label: string; short: string; value: number; delta: number; rank: number };

type Snapshot = {
  round: { code: string };
  phase: "betting" | "locked" | "drawing" | "settled";
  secondsToLock: number;
  secondsToDraw: number;
  lockAt: string;
  drawAt: string;
  serverTime: string;
  ranking: Sector[];
  winners: string[];
  leader: string | null;
  odds: number;
  drawMs: number | null;
};

type HistoryRow = {
  code: string;
  leaderLabel: string | null;
  winnerLabels: string[];
  drawMs: number | null;
  settleTime: string;
};

const PHASE: Record<Snapshot["phase"], string> = {
  betting: "竞标中",
  locked: "封盘中",
  drawing: "出清中",
  settled: "已出清",
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.json()) as { ok?: boolean; data?: T; message?: string };
  if (!res.ok || !body.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
  return body.data as T;
}

export default function SignalPage() {
  const current = useQuery({
    queryKey: ["sector", "current"],
    queryFn: () => getJson<Snapshot | null>("/api/sector/current?period=5m"),
    refetchInterval: 3000,
  });

  const history = useQuery({
    queryKey: ["sector", "history"],
    queryFn: () => getJson<HistoryRow[]>("/api/sector/history?limit=12"),
    refetchInterval: 15_000,
  });

  const snap = current.data ?? null;
  const lockLeft = useServerCountdown(snap?.lockAt, snap?.serverTime);
  const drawLeft = useServerCountdown(snap?.drawAt, snap?.serverTime);
  const rows = history.data ?? [];
  const leader = snap?.ranking.find((s) => s.key === snap.leader) ?? snap?.ranking[0] ?? null;
  const winnerSet = new Set(snap?.winners ?? []);

  return (
    <Shell>
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="space-y-1">
          <h1 className="text-xl font-bold text-text-1">板块竞标看板</h1>
          <p className="text-[11px] leading-relaxed text-mute">
            每期开放 10 个能源板块，最多选 5 个；5 分钟一期，最后 30 秒封盘，归零后 0–3 秒出清。
            出清按本期板块变化排序，前 5 名即中标板块，中标按保证金 ×{snap?.odds ?? 1.95} 结算。
          </p>
        </header>

        <div className="grid gap-3 md:grid-cols-4">
          <Card title="本期龙头" status="live">
            <div className="num text-2xl font-bold text-text-1">{leader?.label ?? "—"}</div>
            <div className="mt-1 text-[10px] text-mute">
              {leader ? `${leader.value.toFixed(1)} 点 · ${leader.delta >= 0 ? "+" : ""}${leader.delta.toFixed(1)}` : "等待数据"}
            </div>
          </Card>
          <Card title="阶段" status="idle">
            <div className="num text-2xl font-bold text-text-1">{snap ? PHASE[snap.phase] : "—"}</div>
            <div className="mt-1 text-[10px] text-mute">
              {snap ? (snap.phase === "locked" || snap.phase === "drawing" ? `距出清 ${fmtCountdown(drawLeft)}` : `距封盘 ${fmtCountdown(lockLeft)}`) : ""}
            </div>
          </Card>
          <Card title="本期期号" status="idle">
            <div className="num text-lg font-bold text-text-1">{snap?.round.code ?? "—"}</div>
            <div className="mt-1 text-[10px] text-mute">5 分钟周期</div>
          </Card>
          <Card title="出清耗时" status="idle">
            <div className="num text-2xl font-bold text-text-1">{snap?.drawMs ? `${snap.drawMs} ms` : "—"}</div>
            <div className="mt-1 text-[10px] text-mute">0–3 秒动态完成</div>
          </Card>
        </div>

        <Card title="本期榜单 · 前 5 名即中标板块" status="idle">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {(snap?.ranking ?? []).map((s) => (
              <div
                key={s.key}
                className={`rounded-lg border px-3 py-2 ${
                  winnerSet.has(s.key) ? "border-success/40 bg-success/5" : "border-line bg-bg-2"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-mute">
                  <span>#{s.rank}</span>
                  {winnerSet.has(s.key) ? <span className="text-success">中标</span> : null}
                </div>
                <div className="mt-1 truncate text-[12px] font-medium text-text-1">{s.short}</div>
                <div className="num mt-0.5 flex items-baseline gap-1 text-[10px]">
                  <span className="text-text-2">{s.value.toFixed(1)}</span>
                  <span className={s.delta >= 0 ? "text-success" : "text-danger"}>
                    {s.delta >= 0 ? "+" : ""}
                    {s.delta.toFixed(1)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="近 12 期出清记录" status="idle">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[11px]">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-1.5 font-normal">期号</th>
                  <th className="py-1.5 font-normal">龙头</th>
                  <th className="py-1.5 font-normal">中标板块</th>
                  <th className="py-1.5 text-right font-normal">出清耗时</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.code} className="border-b border-line/60">
                    <td className="num py-1.5">{roundPeriodNo(r.code)}</td>
                    <td className="py-1.5 text-warning">{r.leaderLabel ?? "—"}</td>
                    <td className="py-1.5 text-text-3">{r.winnerLabels.join(" / ")}</td>
                    <td className="num py-1.5 text-right">{r.drawMs ? `${r.drawMs} ms` : "—"}</td>
                  </tr>
                ))}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-mute">
                      还没有出清记录，本期结算后会出现。
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </Shell>
  );
}




