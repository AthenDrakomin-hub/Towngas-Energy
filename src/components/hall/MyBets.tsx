"use client";

import clsx from "clsx";
import { Card } from "@/components/ui/display/Card";
import { Empty } from "@/components/ui/enterprise/Empty";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import type { Round } from "./types";
import { HALL_NOTE, recordStatusText, sideText } from "./labels";

/**
 * MyBets — 本期我的研判记录
 */
export function MyBets({ round }: { round: Round | null }) {
  const rows = round?.myBets ?? [];
  return (
    <Card title="本期研判记录" status={rows.length ? "live" : "off"}>
      {rows.length ? (
        <div className="space-y-1">
          {rows.map((b) => (
            <div key={b.id} className="flex items-center gap-2 border-b border-line/50 py-1.5 text-xs last:border-0">
              <span className={b.side === "up" ? "text-success" : "text-danger"}>
                {b.side === "up" ? `▲ ${sideText("up")}` : `▼ ${sideText("down")}`}
              </span>
              <span className="num text-text-1">{fmtInt(b.amount)}</span>
              <span className={clsx("ml-auto text-text-4")}>{recordStatusText(b.status)}</span>
            </div>
          ))}
        </div>
      ) : (
        <Empty text={HALL_NOTE.emptyOpen} />
      )}
      <div className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-text-3">
        {HALL_NOTE.feeNote}
        {COPY.action.rewardPool}按贡献分配，命中方向的份额按各自占比分享扣除运营费后的部分。
      </div>
    </Card>
  );
}
