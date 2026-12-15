"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { EChart, type EChartsOption } from "@/components/EChart";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import { useIntel } from "./world-intel-context";
import { adjustSectorWinRate } from "@/lib/world-intel";
import { Note, Panel, Pill, SectionHeading, ShareInput } from "./shared";

/** 与 /api/sector/bets 结算口径一致，客户端常量副本以避免跨 server-only 模块边界 */
const PAYOUT_ODDS = 1.95;

/**
 * 板块竞标推演画布（Decision Sandbox）
 *
 * 在提交本期竞标前，让用户看到：
 *   1. 当前选择与保证金对应的「预期中标概率」（历史命中率 + 情报建议值）
 *   2. 概率加权后的「预期净收益 / 损失」
 *   3. 资金流 Sankey：本金 → 中标 ×1.95 / 未中标没收
 *   4. 风险提示：若所选板块被情报标记为风险，显示脉冲
 *
 * 仅展示，不替代服务端结算；提交仍走 SectorBoard 的原有 mutation。
 */
export function DecisionSandbox({
  picked,
  stake,
  onStakeChange,
  onToggle,
  disabled,
  hitRate,
  bets,
}: {
  picked: string[];
  stake: number;
  onStakeChange: (value: number) => void;
  onToggle: (key: string) => void;
  disabled?: boolean;
  /** 本人历史命中率（0–1），未登录或无数据时为 null */
  hitRate: number | null;
  bets: number;
}) {
  const { signals } = useIntel();
  const [showRiskNote, setShowRiskNote] = useState(false);

  const adjusted = useMemo(() => {
    const baseBp = Math.round((hitRate ?? 0.35) * 10_000);
    if (!picked.length) return baseBp;
    const sum = picked.reduce(
      (acc, key) => acc + adjustSectorWinRate(signals, { winRateBp: baseBp }, { sectorKey: key }).winRateBp,
      0,
    );
    return Math.round(sum / picked.length);
  }, [signals, hitRate, picked]);

  const winProb = adjusted / 10_000;
  const totalStake = picked.length * (Number.isFinite(stake) ? stake : 0);
  const expectedWin = totalStake * PAYOUT_ODDS * winProb;
  const expectedLoss = totalStake * (1 - winProb);
  const expectedNet = expectedWin - expectedLoss;

  const sankeyOption = useMemo<EChartsOption | null>(() => {
    if (totalStake <= 0) return null;
    const winFlow = Math.floor(totalStake * PAYOUT_ODDS);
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
            { name: "我的本金", itemStyle: { color: "var(--color-primary, #1a6fb4)" } },
            { name: "中标返还 ×1.95", itemStyle: { color: "var(--color-success, #00a650)" } },
            { name: "未中标没收", itemStyle: { color: "var(--color-danger, #ff4d4f)" } },
          ],
          links: [
            { source: "我的本金", target: "中标返还 ×1.95", value: winFlow },
            { source: "我的本金", target: "未中标没收", value: totalStake },
          ],
        },
      ],
    };
  }, [totalStake]);

  const riskSignal = signals.find((s) =>
    picked.some((k) => (s.sectorKeys?.includes(k) || s.sector === k) && s.impact === "down" && s.strength >= 2),
  );

  return (
    <Panel className="mt-4">
      <SectionHeading
        title="推演画布"
        hint="提交前预览：中标概率、预期净收益与资金流。所有数值为建议值，结算仍以平台口径为准。"
        right={
          <Pill tone={hitRate === null ? "mute" : "blue"}>
            {hitRate === null ? "无历史命中率" : `命中率 ${Math.round(hitRate * 100)}%`}
          </Pill>
        }
      />

      <div className="mt-4 grid gap-4 md:grid-cols-[300px_1fr]">
        {/* 左侧：参数 */}
        <div className="space-y-4">
          <ShareInput
            value={stake}
            onChange={onStakeChange}
            min={100}
            max={50_000}
            disabled={disabled}
          />

          <div>
            <div className="mb-1.5 text-[10px] font-medium tracking-[0.08em] text-text-3">已选板块（{picked.length}/5）</div>
            <div className="flex flex-wrap gap-1.5">
              {picked.length ? picked.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onToggle(k)}
                  className="rounded-md border border-primary bg-primary/8 px-2 py-1 text-[10px] font-medium text-primary-dark transition hover:bg-primary/15"
                >
                  {k} ✕
                </button>
              )) : (
                <span className="text-[11px] text-text-3">尚未选择板块</span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-bg-2 p-3">
            <div className="text-[10px] font-medium text-text-3">风险情景</div>
            {riskSignal ? (
              <div className="mt-1 space-y-1">
                <div className={clsx("flex items-center gap-1.5 text-[11px] font-medium", riskSignal.impact === "down" ? "text-danger" : "text-warning")}>
                  <span className="h-1.5 w-1.5 rounded-full bg-danger animate-pulse-dot" aria-hidden />
                  {riskSignal.summary}
                </div>
                <button
                  type="button"
                  onClick={() => setShowRiskNote((v) => !v)}
                  className="text-[10px] text-primary underline"
                >
                  {showRiskNote ? "收起说明" : "展开说明"}
                </button>
                {showRiskNote ? (
                  <p className="text-[10px] leading-relaxed text-text-3">
                    该板块受外部环境事件影响，中标后执行风险上升。建议降低单注金额或改选其他板块。
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-text-3">当前所选板块未匹配到强风险信息。</p>
            )}
          </div>
        </div>

        {/* 右侧：结果 */}
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="中标概率" value={`${Math.round(winProb * 100)}%`} sub={`情报修正后 ${(adjusted / 100).toFixed(1)}%`} tone={winProb >= 0.4 ? "green" : winProb >= 0.25 ? "gold" : "red"} />
            <Metric label="预期净收益" value={`${expectedNet >= 0 ? "+" : ""}${fmtInt(expectedNet)}`} unit={COPY.entity.pointUnit} sub={`中标 ${fmtInt(expectedWin)} / 损失 ${fmtInt(expectedLoss)}`} tone={expectedNet >= 0 ? "green" : "red"} />
            <Metric label="合计保证金" value={fmtInt(totalStake)} unit={COPY.entity.pointUnit} sub={`${picked.length} 个板块 × ${fmtInt(stake)}`} />
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-medium tracking-[0.08em] text-text-3">资金流模拟</div>
            <div className="rounded-lg border border-line bg-bg-2 p-2">
              {totalStake > 0 ? (
                <EChart option={sankeyOption!} height={160} />
              ) : (
                <div className="flex h-[160px] items-center justify-center text-[11px] text-text-3">
                  选择板块并输入保证金后开始模拟
                </div>
              )}
            </div>
          </div>

          <Note className="border-line bg-bg-2">
            <span className="font-medium text-text-2">口径说明：</span>
            中标概率 = 历史命中率 + 情报建议值（仅参考）；预期净收益 = 中标返还 × 概率 − 没收本金 × (1 − 概率)。
            提交后实际结算由 <span className="num">/api/sector/bets</span> 与出清引擎决定，不保留该推演值。
          </Note>
        </div>
      </div>
    </Panel>
  );
}

function Metric({
  label,
  value,
  unit,
  sub,
  tone = "ink",
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  tone?: "ink" | "green" | "red" | "gold";
}) {
  return (
    <div className="rounded-lg border border-line bg-bg-1 p-3">
      <div className="text-[10px] font-medium text-text-3">{label}</div>
      <div
        className={clsx(
          "num mt-1 text-lg font-semibold leading-none",
          tone === "green" ? "text-success" : tone === "red" ? "text-danger" : tone === "gold" ? "text-warning" : "text-text-1",
        )}
      >
        {value}
        {unit ? <span className="ml-1 text-[10px] font-normal text-text-3">{unit}</span> : null}
      </div>
      {sub ? <div className="mt-1 text-[10px] text-text-3">{sub}</div> : null}
    </div>
  );
}
