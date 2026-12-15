"use client";

import { useMemo, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, errorMessage } from "./api";
import { Button } from "@/components/ui/form/Button";
import { NumberInput } from "@/components/ui/form/NumberInput";
import { useToast } from "@/components/ui/feedback/Toast";
import { fmtInt } from "@/lib/format";
import { EChart, type EChartsOption } from "@/components/EChart";
import { Note, Panel, SectionHeading, LoginGate } from "./shared";
import { IntelImpactBadge } from "./IntelImpact";
import { DecisionSandbox } from "./DecisionSandbox";
import { useDecisionLog } from "./decision-log-context";
import { useIntel } from "./world-intel-context";
import { roundPeriodNo } from "./labels";
import { COPY } from "@/lib/copy";
import { fmtCountdown, useServerCountdown } from "./useCountdown";

/**
 * 板块竞标（10 选 5，5 分钟一期）
 *
 * 0–270s 可投 → 最后 30s 封盘 → 归零后 0–3s 出清（出清耗时计入下一期）。
 * 选中的板块在出清后进入前 5 名即命中，按保证金 ×1.95 结算；未中标保证金没收。
 */

type Sector = { key: string; label: string; short: string; value: number; delta: number; rank: number };

type Snapshot = {
  round: { id: number; code: string; startTime: string; settleTime: string; status: string };
  phase: "betting" | "locked" | "drawing" | "settled";
  secondsToLock: number;
  secondsToDraw: number;
  lockAt: string;
  drawAt: string;
  serverTime: string;
  drawMs: number | null;
  ranking: Sector[];
  winners: string[];
  leader: string | null;
  odds: number;
  maxPicks: number;
  minStake: number;
  maxStake: number;
  myBets: { id: number; sectorKey: string; stake: number; odds: number; status: string; payout: number }[];
};

const PHASE_TEXT: Record<Snapshot["phase"], string> = {
  betting: "竞标中",
  locked: "已封盘",
  drawing: "出清中",
  settled: "本期已出清",
};

function fmtClock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function SectorBoard({
  period,
  unauthorized,
  sectorHitRate,
  sectorBets,
}: {
  period: string;
  unauthorized: boolean;
  /** 本人历史板块竞标命中率（0–1）；bets=0 时传 undefined，前端判「无数据」 */
  sectorHitRate?: number;
  sectorBets?: number;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [picked, setPicked] = useState<string[]>([]);
  const [stake, setStake] = useState(1000);
  const { log: logDecision } = useDecisionLog();
  const { signals } = useIntel();

  const query = useQuery({
    queryKey: ["sector", period],
    queryFn: () => apiGet<Snapshot | null>(`/api/sector/current?period=${period}`),
    refetchInterval: 3000,
  });

  const snap = query.data ?? null;
  const lockLeft = useServerCountdown(snap?.lockAt, snap?.serverTime, () => void query.refetch());
  const drawLeft = useServerCountdown(snap?.drawAt, snap?.serverTime);
  const remaining = snap?.phase === "locked" || snap?.phase === "drawing" ? drawLeft : lockLeft;

  // 换期清空选择
  useEffect(() => {
    setPicked([]);
  }, [snap?.round.code]);

  const betting = snap?.phase === "betting";
  const leader = snap?.ranking.find((s) => s.key === snap.leader) ?? snap?.ranking[0] ?? null;

  const submit = useMutation({
    mutationFn: async () => {
      const results = [];
      for (const key of picked) {
        results.push(await apiPost(`/api/sector/bets`, { period, sectorKey: key, stake }));
      }
      return results.length;
    },
    onSuccess: (n) => {
      const intelText = signals.length
        ? signals
            .slice(0, 2)
            .map((s) => `${s.region} ${s.summary}`)
            .join("；")
        : "无情报信号";
      const suggested = picked.length
        ? `建议选择 ${picked.length} 个板块：${picked.join("、")}`
        : "未选择板块";
      logDecision({
        type: "sector",
        summary: `提交 ${n} 个板块竞标，每份 ${fmtInt(stake)} 积分`,
        intel: intelText,
        systemSuggestion: suggested,
      });
      toast(`已提交 ${n} 个板块，每份 ${fmtInt(stake)} 积分`, "success");
      setPicked([]);
      void queryClient.invalidateQueries({ queryKey: ["sector"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (err) => toast(errorMessage(err, "提交失败"), "danger"),
  });

  const toggle = (key: string) => {
    setPicked((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= (snap?.maxPicks ?? 5)) {
        toast(`每期最多选 ${snap?.maxPicks ?? 5} 个板块`, "warning");
        return prev;
      }
      return [...prev, key];
    });
  };

  const totalStake = useMemo(() => picked.length * (Number.isFinite(stake) ? stake : 0), [picked, stake]);

  // 胜率仪表盘：只看本人历史命中率（用户拍板，不做已选板块数放大，不做平台历史兜底）
  // bets=0 时视为「无数据」，不画弧，显示提示
  const hasHitRate = sectorBets !== undefined && sectorBets > 0 && sectorHitRate !== undefined && sectorHitRate !== null;
  const pWin = hasHitRate ? sectorHitRate! : null;

  // 胜率 GaugeChart option
  const gaugeOption = useMemo<EChartsOption | null>(() => {
    if (pWin === null) return null;
    const pct = Math.round(pWin * 100);
    return {
      series: [
        {
          type: "gauge",
          radius: "92%",
          center: ["50%", "58%"],
          startAngle: 200,
          endAngle: -20,
          min: 0,
          max: 100,
          progress: { show: true, width: 10, roundCap: true, itemStyle: { color: "var(--color-primary, #38BDF8)" } },
          axisLine: { lineStyle: { width: 10, color: [[1, "var(--color-bg-3, #f3f4f6)"]] } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          pointer: { show: false },
          anchor: { show: false },
          title: { show: false },
          detail: {
            valueAnimation: true,
            fontSize: 22,
            fontWeight: 700,
            fontFamily: "JetBrains Mono, monospace",
            color: "var(--color-text-1, #111827)",
            offsetCenter: [0, "10%"],
            formatter: (value: number) => `${Math.round(value)}%`,
          },
          data: [{ value: pct }],
        },
      ],
    };
  }, [pWin]);

  // Sankey：我的本金 → 中标返还 ×1.95 / 未中标没收，流宽随 totalStake 实时缩放
  const sankeyOption = useMemo<EChartsOption | null>(() => {
    if (totalStake <= 0) return null;
    const winFlow = Math.floor(totalStake * 1.95);
    const lossFlow = totalStake;
    return {
      tooltip: { show: true, trigger: "item" },
      series: [
        {
          type: "sankey",
          orient: "horizontal",
          left: 8,
          right: 8,
          top: 8,
          bottom: 8,
          nodeWidth: 14,
          nodeGap: 18,
          layoutIterations: 0,
          emphasis: { focus: "adjacency" },
          lineStyle: { color: "gradient", curveness: 0.5 },
          label: { fontSize: 10, color: "var(--color-text-2, #6b7280)" },
          data: [
            {
              name: "我的本金",
              itemStyle: { color: "var(--color-primary, #38BDF8)" },
            },
            {
              name: "中标返还 ×1.95",
              itemStyle: { color: "var(--color-success, #22C55E)" },
            },
            {
              name: "未中标没收",
              itemStyle: { color: "var(--color-danger, #FB7185)" },
            },
          ],
          links: [
            { source: "我的本金", target: "中标返还 ×1.95", value: winFlow },
            { source: "我的本金", target: "未中标没收", value: lossFlow },
          ],
        },
      ],
    };
  }, [totalStake]);

  if (query.isLoading) return <Note>读取本期板块…</Note>;
  if (!snap) return <Note>本期尚未开盘，稍候自动刷新。</Note>;

  const winnerSet = new Set(snap.winners);

  return (
    <div className="space-y-3">
      {/* 竞标口径：为什么 10 选 5、为什么 ×1.95、落选怎么处理 */}
      <Note>
        板块竞标（{COPY.action.forecastShort}）：从 10 个能源板块中选出 5 个提交可调负荷能力，
        每份保证金 {fmtInt(snap.minStake)} 起。出清后按板块综合分取前 5 名中标，
        中标板块按 <span className="num text-text-2">保证金 ×{snap.odds}</span> 结算；
        未中标的保证金于出清后没收，作为平台运营激励池。
      </Note>
      {/* 龙头特写 */}
      <div className="overflow-hidden rounded-[14px] border border-line bg-gradient-to-br from-[#0b1220] via-[#132033] to-[#0b1220] p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] tracking-[0.2em] text-white/50">本期龙头 · LEADER</div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="text-2xl font-bold">{leader?.label ?? "—"}</span>
              <span className="num text-sm text-white/70">
                {leader ? `${leader.value.toFixed(1)} 点` : "—"}
              </span>
              <span className={`num text-sm ${(leader?.delta ?? 0) >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                {leader ? `${leader.delta >= 0 ? "+" : ""}${leader.delta.toFixed(1)}` : ""}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-white/50">
              出清后前 5 名即中标板块 · 中标按保证金 ×{snap.odds} 结算
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] tracking-[0.16em] text-white/50">{PHASE_TEXT[snap.phase]}</div>
            <div className="num text-3xl font-bold tabular-nums">
              {fmtCountdown(remaining)}
            </div>
            <div className="text-[10px] text-white/50">
              {snap.phase === "locked" ? "封盘中 · 等待出清" : snap.phase === "drawing" ? "出清中…" : `倒计时 · ${roundPeriodNo(snap.round.code)}`}
            </div>
          </div>
        </div>

        {snap.phase === "drawing" ? (
          <div className="mt-3 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-[11px] text-white/70">
            出清进行中（0–3 秒），结果马上揭晓…
          </div>
        ) : null}

        {snap.phase === "settled" && snap.winners.length ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-white/50">本期中标板块：</span>
            {snap.ranking
              .filter((s) => winnerSet.has(s.key))
              .map((s) => (
                <span key={s.key} className="rounded border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-emerald-200">
                  {s.label}
                </span>
              ))}
            {snap.drawMs ? <span className="text-white/40">· 出清耗时 {snap.drawMs} ms</span> : null}
          </div>
        ) : null}
      </div>

      {/* 10 个板块 */}
      <Panel>
        <SectionHeading
          title="10 个能源板块 · 选其中 5 个"
          hint={`${picked.length}/${snap.maxPicks} 已选 · 每份 ${fmtInt(stake)} 积分`}
          right={
            <span className={`rounded border px-2 py-0.5 text-[10px] ${betting ? "border-success/30 bg-success/10 text-success" : "border-line bg-bg-2 text-mute"}`}>
              {PHASE_TEXT[snap.phase]}
            </span>
          }
        />
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {snap.ranking.map((s) => {
            const isPicked = picked.includes(s.key);
            const isWinner = winnerSet.has(s.key);
            return (
              <button
                key={s.key}
                onClick={() => betting && toggle(s.key)}
                disabled={!betting}
                className={`relative rounded-lg border px-2.5 py-2 text-left transition ${
                  isPicked
                    ? "border-primary bg-primary/10"
                    : isWinner
                      ? "border-success/40 bg-success/5"
                      : "border-line bg-bg-2 hover:border-line-light"
                } ${betting ? "cursor-pointer" : "cursor-default opacity-80"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-mute">#{s.rank}</span>
                  {isPicked ? <span className="text-[9px] text-primary">已选</span> : null}
                  {!isPicked && isWinner ? <span className="text-[9px] text-success">中标</span> : null}
                </div>
                <div className="mt-1 truncate text-[12px] font-medium text-text-1">
                  {s.short}
                  <IntelImpactBadge sectorKey={s.key} className="ml-1.5 inline-flex" />
                </div>
                <div className="num mt-0.5 flex items-baseline gap-1 text-[10px]">
                  <span className="text-text-2">{s.value.toFixed(1)}</span>
                  <span className={s.delta >= 0 ? "text-success" : "text-danger"}>
                    {s.delta >= 0 ? "+" : ""}
                    {s.delta.toFixed(1)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 胜率仪表盘 + 结算模拟器（Sankey） */}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {/* 左：本人历史命中率 GaugeChart */}
          <div className="rounded-lg border border-line bg-bg-2 p-3">
            <div className="mb-1 text-[10px] font-medium tracking-[0.08em] text-text-3">历史命中率</div>
            {pWin !== null ? (
              <>
                <EChart option={gaugeOption!} height={110} />
                <div className="text-[10px] leading-relaxed text-text-3">
                  来自您的历史板块竞标记录（{sectorBets} 笔），与本期投入金额无关
                </div>
              </>
            ) : (
              <div className="flex h-[110px] items-center justify-center">
                <Note className="border-0 bg-transparent px-0 py-0">
                  {unauthorized ? "登录后可查看您的历史命中率" : "暂无历史板块竞标记录，命中率待积累"}
                </Note>
              </div>
            )}
          </div>

          {/* 右：结算模拟器 Sankey */}
          <div className="rounded-lg border border-line bg-bg-2 p-3">
            <div className="mb-1 text-[10px] font-medium tracking-[0.08em] text-text-3">结算模拟器</div>
            {totalStake > 0 ? (
              <EChart option={sankeyOption!} height={110} />
            ) : (
              <div className="flex h-[110px] items-center justify-center">
                <Note className="border-0 bg-transparent px-0 py-0">选板块并输入保证金后开始模拟结算</Note>
              </div>
            )}
            <div className="mt-1 text-[9px] text-text-4">
              中标返还 = 本金 ×{snap.odds}；未中标保证金没收，流宽随合计金额实时缩放
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="flex items-end gap-3">
            <div className="w-40">
              <div className="mb-1 text-[11px] text-mute">每份保证金</div>
              <NumberInput value={stake} onChange={setStake} min={snap.minStake} max={snap.maxStake} step={100} />
            </div>
            <div className="pb-2 text-[11px] text-mute">
              命中回 {fmtInt(Math.floor(stake * snap.odds))} 积分（×{snap.odds}）；未中标保证金没收
            </div>
          </div>
          <div className="flex items-end gap-2">
            <div className="pb-2 text-right text-[11px] text-mute">
              合计 <span className="num text-text-1">{fmtInt(totalStake)}</span> 积分
            </div>
            <Button
              onClick={() => submit.mutate()}
              loading={submit.isPending}
              disabled={!betting || picked.length === 0 || unauthorized}
            >
              确认竞标（{picked.length}）
            </Button>
          </div>
        </div>

        {unauthorized ? (
          <div className="mt-3">
            <LoginGate />
          </div>
        ) : null}
        {!betting ? (
          <div className="mt-3 rounded-lg border border-line bg-bg-2 px-3 py-2 text-[11px] text-mute">
            {snap.phase === "locked" ? "最后 30 秒封盘：本期停止投标，等待出清。" : snap.phase === "settled" ? "本期已出清，等下一期开盘。" : "出清进行中…"}
          </div>
        ) : null}
      </Panel>

      {/* 推演画布：提交前预览中标概率 / 预期净收益 / 资金流 */}
      <DecisionSandbox
        picked={picked}
        stake={stake}
        onStakeChange={setStake}
        onToggle={toggle}
        disabled={!betting || unauthorized}
        hitRate={pWin}
        bets={sectorBets ?? 0}
      />

      {/* 我的选择 */}
      <Panel>
        <SectionHeading title="我的本期选择" hint={`${snap.myBets.length} 笔`} />
        {snap.myBets.length === 0 ? (
          <div className="py-5 text-center text-xs text-mute">本期还没有投标。上面选 5 个板块，每个板块单独结算。</div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[440px] text-[11px]">
              <thead>
                <tr className="border-b border-line text-left text-mute">
                  <th className="py-1.5 font-normal">板块</th>
                  <th className="py-1.5 text-right font-normal">保证金</th>
                  <th className="py-1.5 text-right font-normal">倍数</th>
                  <th className="py-1.5 text-right font-normal">结果</th>
                  <th className="py-1.5 text-right font-normal">盈亏</th>
                </tr>
              </thead>
              <tbody>
                {snap.myBets.map((b) => {
                  const sector = snap.ranking.find((s) => s.key === b.sectorKey);
                  const won = b.status === "won";
                  const lost = b.status === "lost";
                  return (
                    <tr key={b.id} className="border-b border-line/60">
                      <td className="py-1.5">{sector?.label ?? b.sectorKey}</td>
                      <td className="num py-1.5 text-right">{fmtInt(b.stake)}</td>
                      <td className="num py-1.5 text-right">×{b.odds}</td>
                      <td className={`py-1.5 text-right ${won ? "text-success" : lost ? "text-danger" : "text-mute"}`}>
                        {won ? "命中" : lost ? "未中" : "待出清"}
                      </td>
                      <td className={`num py-1.5 text-right ${won ? "text-success" : lost ? "text-danger" : "text-mute"}`}>
                        {won ? `+${fmtInt(b.payout - b.stake)}` : lost ? `-${fmtInt(b.stake)}` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}





