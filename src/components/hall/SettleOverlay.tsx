"use client";

import clsx from "clsx";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import type { Settled } from "./types";
import { resultText } from "./labels";

/**
 * SettleOverlay — 本期研判结果浮层
 *
 * 揭示的是本期指数快照对应的结果与运营费计提，不做醒目浮夸的数字刺激。
 */
export function SettleOverlay({ data }: { data: Settled }) {
  const tone = data.result === "up" ? "text-[#00a650]" : data.result === "down" ? "text-[#ff4d4f]" : "text-[#f5a623]";
  const barColor = data.result === "up" ? "#00a650" : data.result === "down" ? "#ff4d4f" : "#f5a623";
  return (
    <div className="pointer-events-none fixed right-4 top-20 z-[90] animate-slide-in-right">
      <div className="w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
        <div className="h-1 w-full" style={{ background: barColor }} />
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-wider text-gray-400">本期研判结算</span>
            <span className="num text-[10px] text-gray-400">{data.code}</span>
          </div>
          <div className={clsx("mt-2 text-xl font-semibold", tone)}>{resultText(data.result)}</div>
          <div className="num mt-2 text-[10px] text-gray-500">
            指数快照 [{(data.settleCar ?? []).join(",")}] · {COPY.action.platformFee} {fmtInt(data.rakeAmount)}
          </div>
        </div>
      </div>
    </div>
  );
}
