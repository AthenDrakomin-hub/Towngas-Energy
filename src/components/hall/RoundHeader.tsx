"use client";

import clsx from "clsx";
import { Badge } from "@/components/ui/display/Badge";
import { COPY } from "@/lib/copy";
import type { Round } from "./types";
import { HALL_NOTE, SIDE_TEXT, fmtMultiple } from "./labels";

/**
 * RoundHeader — 顶部绿色头部栏（周期编号 + 截止倒计时 + 激励倍数）
 *
 * 视觉口径：倍数只是「激励倍数」这一个标注，用小标签 + 常规字号呈现，
 * 不做大字刺激；下方补一条运营口径条（数据源 / 口径 / 分配方式）。
 */
export function RoundHeader({ round, seconds }: { round: Round | null; seconds: number }) {
  const isDanger = seconds <= 30 && seconds > 0;
  const phaseLabel =
    round?.phase === "betting"
      ? COPY.action.windowOpen
      : round?.phase === "settling"
        ? `${COPY.action.cutoff} · 待本期结算`
        : "本期已结算";

  return (
    <div className="rounded-lg bg-[#00a650] p-4 text-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* 左侧：标题 + 周期编号 */}
        <div className="flex items-center gap-4">
          <div>
            <div className="text-base font-semibold tracking-wide">
              {COPY.entity.index} · {COPY.action.forecastShort}
            </div>
            <div className="mt-0.5 text-[11px] text-white/75">
              周期编号 {round?.code ?? "----------"} │ 距本期截止
            </div>
          </div>
        </div>

        {/* 中间：倒计时 */}
        <div className="flex items-center gap-1.5">
          {String(Math.floor(seconds / 3600)).padStart(2, "0").split("").map((d, i) => (
            <div key={`h${i}`} className="flex h-10 w-8 items-center justify-center rounded bg-gray-900 text-lg font-bold num">{d}</div>
          ))}
          <span className="text-lg font-bold text-white/60">:</span>
          {String(Math.floor((seconds % 3600) / 60)).padStart(2, "0").split("").map((d, i) => (
            <div key={`m${i}`} className="flex h-10 w-8 items-center justify-center rounded bg-gray-900 text-lg font-bold num">{d}</div>
          ))}
          <span className="text-lg font-bold text-white/60">:</span>
          {String(seconds % 60).padStart(2, "0").split("").map((d, i) => (
            <div key={`s${i}`} className={clsx("flex h-10 w-8 items-center justify-center rounded text-lg font-bold num", isDanger ? "bg-red-600 animate-pulse" : "bg-gray-900")}>{d}</div>
          ))}
        </div>

        {/* 右侧：状态 + 激励倍数（小标签 + 常规字号） */}
        <div className="flex items-center gap-4">
          <Badge tone={round?.phase === "betting" ? "success" : "warning"} className="bg-white/20 text-white border-white/30">
            {phaseLabel}
          </Badge>
          <div className="hidden items-center gap-2 md:flex">
            <div className="rounded-md bg-white/10 px-3 py-1.5">
              <div className="text-[10px] text-white/70">{SIDE_TEXT.up}方向 · {COPY.action.rewardMultiple}</div>
              <div className="num mt-0.5 text-sm font-semibold">{fmtMultiple(round?.payoutUp)}</div>
            </div>
            <div className="rounded-md bg-white/10 px-3 py-1.5">
              <div className="text-[10px] text-white/70">{SIDE_TEXT.down}方向 · {COPY.action.rewardMultiple}</div>
              <div className="num mt-0.5 text-sm font-semibold">{fmtMultiple(round?.payoutDown)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* 运营口径条：企业能源平台的气质来自「口径清楚」，不来自大字数字 */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/20 pt-2 text-[10px] text-white/75">
        <span>{HALL_NOTE.sourceLabel}</span>
        <span className="hidden sm:inline">{HALL_NOTE.caliberLabel}</span>
        <span>{HALL_NOTE.settleLabel}</span>
      </div>
    </div>
  );
}
