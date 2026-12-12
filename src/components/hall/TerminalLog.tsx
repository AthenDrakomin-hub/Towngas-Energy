"use client";

import { Card } from "@/components/ui/display/Card";
import { Empty } from "@/components/ui/enterprise/Empty";
import { HALL_NOTE } from "./labels";
import type { LogRow } from "./types";

/**
 * TerminalLog — 平台运行日志（采集 / 校验 / 结算任务）
 */
export function TerminalLog({ logs }: { logs: LogRow[] }) {
  return (
    <Card title="平台运行日志" status="live" stamp="LIVE">
      <div className="h-[130px] overflow-y-auto pr-1 font-mono text-[10.5px] leading-[1.6]">
        {logs.length === 0 && <Empty text={HALL_NOTE.emptyLog} />}
        {logs.map((l) => (
          <div key={l.id} className="animate-tick-in flex gap-1.5 whitespace-nowrap">
            <span className="text-text-4">[{new Date(l.ts).toISOString().slice(11, 22)}]</span>
            <span
              className={
                l.level === "warn" ? "shrink-0 text-warning" : l.level === "error" ? "shrink-0 text-danger" : "shrink-0 text-primary"
              }
            >
              {l.module}
            </span>
            <span className="truncate text-text-2/80">{l.message}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
