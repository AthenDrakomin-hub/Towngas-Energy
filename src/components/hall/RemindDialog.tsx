"use client";

import { Button } from "@/components/ui/form/Button";
import { COPY } from "@/lib/copy";

/**
 * RemindDialog — 连续在线提醒（运营语气，不做「理性博彩」式劝导）
 */
export function RemindDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-bg-0/85 p-4 backdrop-blur-sm">
      <div className="glass-strong rounded-2xl max-w-md p-6 animate-modal-in">
        <h3 className="text-lg font-semibold text-text-1">连续在线提醒</h3>
        <p className="mt-3 text-sm leading-relaxed text-text-2">
          您已连续在线超过 30 分钟。研判周期按 1 / 5 / 10 / 15 / 30 分钟排布，建议间隔查看，以采集数据为准。
          {COPY.platform.disclaimer}
          需要暂停时，可在「我的 → 参与保护」中开启冷静期。
        </p>
        <Button fullWidth className="mt-5" variant="primary" onClick={onClose}>
          我已了解，返回研判台
        </Button>
      </div>
    </div>
  );
}
