"use client";

import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Metric } from "@/components/ui/Panel";
import { fmtInt, fmtPct } from "@/lib/format";
import type { Round } from "./types";
import { SIDE_TEXT } from "./labels";

/**
 * OrderFlow — 研判份额流向
 *
 * 展示的是同一期内「上行 / 下行」两侧已提交的研判份额结构与净差，
 * 属于运营侧的参与度观察，不构成任何交易建议。
 */
export function OrderFlow({ round }: { round: Round | null }) {
  const gap = (round?.upShare ?? 0) - (round?.downShare ?? 0);
  return (
    <Card title="研判份额流向" status="live" right={<Badge tone="success">实时</Badge>}>
      <div className="grid grid-cols-3 gap-2">
        <Metric label={`${SIDE_TEXT.up}份额占比`} value={fmtPct(round?.upShare ?? 0)} tone="up" size="sm" />
        <Metric label={`${SIDE_TEXT.down}份额占比`} value={fmtPct(round?.downShare ?? 0)} tone="down" size="sm" />
        <Metric
          label="份额净差（估算）"
          value={`${gap >= 0 ? "+" : ""}${fmtInt(gap * (round?.totalPool ?? 0) * 0.18)}`}
          tone={gap >= 0 ? "up" : "down"}
          size="sm"
        />
      </div>
      <div className="mt-3 flex h-6 items-stretch overflow-hidden rounded-lg">
        <div className="bar-fill bg-success/70" style={{ width: `${(round?.upShare ?? 0.5) * 100}%` }} />
        <div className="bar-fill bg-danger/70" style={{ width: `${(round?.downShare ?? 0.5) * 100}%` }} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-text-3">
        <span>参与深度: <span className="num text-text-2">{fmtInt((round?.totalPool ?? 0) / 8)}</span></span>
        <span>采集延迟: <span className="num text-text-2">0.8s</span></span>
      </div>
    </Card>
  );
}
