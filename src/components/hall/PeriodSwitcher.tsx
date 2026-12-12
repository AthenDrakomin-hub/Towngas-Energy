"use client";

import clsx from "clsx";
import { PERIODS, PERIOD_KEYS, type PeriodKey } from "@/lib/constants";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";

/**
 * PeriodSwitcher — 研判周期切换（1/5/10/15/30 分钟）
 *
 * 周期是采样窗口：窗口越短，指数快照越密，研判频次越高。
 */
export function PeriodSwitcher({
  period,
  onChange,
}: {
  period: PeriodKey;
  onChange: (p: PeriodKey) => void;
}) {
  const periodCfg = PERIODS[period];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="label mr-1">{COPY.entity.period}</span>
      {PERIOD_KEYS.map((key) => {
        const p = PERIODS[key];
        const active = period === key;
        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            className={clsx(
              "rounded-lg px-4 py-2 text-sm font-medium transition-all",
              active
                ? "text-white shadow-md"
                : "bg-white text-gray-600 hover:bg-gray-50 border border-gray-200",
            )}
            style={active ? { backgroundColor: p.color } : undefined}
          >
            {p.label}
          </button>
        );
      })}
      <div className="ml-auto text-[11px] text-gray-400">
        单期研判份额 {fmtInt(periodCfg.minBet)} – {fmtInt(periodCfg.maxBetPerRound)} {COPY.entity.point}
      </div>
    </div>
  );
}
