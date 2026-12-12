"use client";

import Link from "next/link";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { COPY } from "@/lib/copy";
import { fmtInt, fmtPct } from "@/lib/format";
import type { Round } from "./types";
import type { Me } from "@/components/Shell";
import { HALL_NOTE, SIDE_TEXT, fmtMultiple } from "./labels";

/**
 * BetPanel — 本期研判提交面板
 *
 * 两侧不再是方向对赌式的红绿按钮，而是指数的「上行 / 下行」方向；
 * 倍数只作为激励倍数的小标注，主体是份额与分配口径。
 */
export function BetPanel({
  round,
  me,
  onOpenBet,
}: {
  round: Round | null;
  me: Me | null;
  onOpenBet: (side: "up" | "down") => void;
}) {
  const open = round?.phase === "betting";
  return (
    <Card
      title={COPY.action.forecast}
      status={open ? "live" : "warn"}
      right={<Badge tone={open ? "success" : "mute"}>{open ? COPY.action.windowOpen : COPY.action.windowClosed}</Badge>}
    >
      {/* 份额分布：上行 / 下行 */}
      <div className="space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-success font-medium">{SIDE_TEXT.up}份额</span>
            <span className="num text-success">{fmtInt(round?.upPool)} <span className="text-text-4">({fmtPct(round?.upShare)})</span></span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-bg-3 overflow-hidden">
            <div className="bar-fill h-full bg-success rounded-full" style={{ width: `${(round?.upShare ?? 0) * 100}%` }} />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-danger font-medium">{SIDE_TEXT.down}份额</span>
            <span className="num text-danger">{fmtInt(round?.downPool)} <span className="text-text-4">({fmtPct(round?.downShare)})</span></span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-bg-3 overflow-hidden">
            <div className="bar-fill h-full bg-danger rounded-full" style={{ width: `${(round?.downShare ?? 0) * 100}%` }} />
          </div>
        </div>
      </div>

      {/* 本期激励池（按贡献分配） */}
      <div className="mt-4 rounded-lg border border-line bg-bg-1 px-3 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-text-2">{HALL_NOTE.poolTitle}</span>
          <span className="num text-sm font-semibold text-text-1">{fmtInt(round?.totalPool)}</span>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-text-3">{HALL_NOTE.poolNote}</p>
      </div>

      {/* 份额区间与运营费 */}
      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
        <div>
          <div className="label">单期份额区间</div>
          <div className="num mt-0.5 text-xs text-text-2">
            {fmtInt(round?.minBet)} – {fmtInt(round?.maxBetPerRound)} <span className="text-text-4">{COPY.entity.point}</span>
          </div>
        </div>
        <div>
          <div className="label">{COPY.action.platformFee}</div>
          <div className="num mt-0.5 text-xs text-text-2">
            {fmtPct(round?.rakeRate ?? 0.05)}
            <span className="ml-1 text-text-4">({fmtInt(round?.rakeAmount)})</span>
          </div>
        </div>
      </div>

      {/* 提交研判：方向为主，倍数作为小标注 */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button
          variant="success"
          size="md"
          disabled={!open || !me}
          onClick={() => onOpenBet("up")}
        >
          <span className="flex w-full items-center justify-between gap-2">
            <span>▲ {SIDE_TEXT.up}</span>
            <span className="num text-[10px] font-normal opacity-90">{COPY.action.rewardMultiple} {fmtMultiple(round?.payoutUp)}</span>
          </span>
        </Button>
        <Button
          variant="danger"
          size="md"
          disabled={!open || !me}
          onClick={() => onOpenBet("down")}
        >
          <span className="flex w-full items-center justify-between gap-2">
            <span>▼ {SIDE_TEXT.down}</span>
            <span className="num text-[10px] font-normal opacity-90">{COPY.action.rewardMultiple} {fmtMultiple(round?.payoutDown)}</span>
          </span>
        </Button>
      </div>

      {!open && (
        <p className="mt-2 text-center text-[10px] text-text-3">{COPY.action.windowClosed}，下一周期开放后可继续提交。</p>
      )}
      {!me && (
        <p className="mt-2 text-xs text-text-3 text-center">
          未接入平台 · <Link href="/login" className="text-primary hover:underline">立即接入</Link>
        </p>
      )}
      <p className="mt-2 border-t border-line pt-2 text-[10px] leading-relaxed text-text-4">{COPY.platform.disclaimer}</p>
    </Card>
  );
}
