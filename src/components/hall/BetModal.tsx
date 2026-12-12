"use client";

import clsx from "clsx";
import { Modal } from "@/components/ui/feedback/Modal";
import { Button } from "@/components/ui/form/Button";
import { NumberInput } from "@/components/ui/form/NumberInput";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import type { Round } from "./types";
import { HALL_NOTE, SIDE_TEXT, fmtMultiple } from "./labels";

const QUICK = [500, 1000, 5000, 10000];

/**
 * BetModal — 研判提交确认弹窗
 *
 * 确认页只回答三个问题：研判哪个方向、提交多少份额、命中后按什么倍数发放激励。
 * 倍数用小标签 + 常规字号，不做大字刺激。
 */
export function BetModal({
  open,
  side,
  amount,
  onAmountChange,
  onClose,
  onConfirm,
  round,
}: {
  open: boolean;
  side: "up" | "down" | null;
  amount: number;
  onAmountChange: (n: number) => void;
  onClose: () => void;
  onConfirm: () => void;
  round: Round | null;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${COPY.action.forecast} · 确认`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>取消</Button>
          <Button
            variant={side === "up" ? "success" : "danger"}
            onClick={onConfirm}
          >
            {COPY.action.commit}
          </Button>
        </>
      }
    >
      {side && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg bg-bg-1 p-3">
            <span className="text-text-3">研判方向</span>
            <span className={clsx("text-sm font-semibold", side === "up" ? "text-success" : "text-danger")}>
              {side === "up" ? `▲ ${SIDE_TEXT.up}` : `▼ ${SIDE_TEXT.down}`}
            </span>
          </div>
          <NumberInput
            value={amount}
            onChange={onAmountChange}
            min={round?.minBet ?? 100}
            max={round?.maxBetPerRound ?? 50000}
            quickAmounts={QUICK}
          />
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-bg-1 p-3">
            <div>
              <div className="label">{COPY.action.rewardMultiple}</div>
              <div className="num mt-1 text-sm font-semibold text-primary">
                {fmtMultiple(side === "up" ? round?.payoutUp : round?.payoutDown)}
              </div>
            </div>
            <div>
              <div className="label">预计能效激励</div>
              <div className="num mt-1 text-sm font-semibold text-success">
                {fmtInt(amount * (side === "up" ? round?.payoutUp ?? 0 : round?.payoutDown ?? 0))}
              </div>
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-text-3">
            {HALL_NOTE.feeNote}
            {COPY.action.rewardPool}按贡献分配，命中方向的份额按各自占比分享扣除运营费后的部分，最终以本期结算快照为准。
          </p>
          <p className="text-[10px] leading-relaxed text-text-4">{COPY.platform.disclaimer}</p>
        </div>
      )}
    </Modal>
  );
}
