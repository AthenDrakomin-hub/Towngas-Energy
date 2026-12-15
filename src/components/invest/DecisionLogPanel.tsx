"use client";

import { useState } from "react";
import clsx from "clsx";
import { useIntel } from "./world-intel-context";
import { Note, Panel, SectionHeading } from "./shared";

export type DecisionLogEntry = {
  at: string;
  type: "sector" | "hosting";
  summary: string;
  intel: string;
  systemSuggestion: string;
};

/**
 * 决策日志：记录用户每次提交前的「沙盘情报 + 选择 + 系统建议值」。
 *
 * 当前实现：本地组件状态，仅用于页面上展示；
 * 未来可接入 /api/decision-log（需后端新增表）持久化。
 */
export function DecisionLogPanel({ entries }: { entries: DecisionLogEntry[] }) {
  const { source } = useIntel();
  const [expanded, setExpanded] = useState<number | null>(null);

  if (!entries.length) {
    return (
      <Panel>
        <SectionHeading
          title="决策日志"
          hint="提交竞标或认购后，这里会记录当时的沙盘情报、你的选择与系统建议值，便于回看。"
        />
        <div className="mt-4 flex flex-col items-center gap-2 py-8 text-center">
          <div className="text-[12px] font-medium text-text-2">还没有决策记录</div>
          <p className="max-w-xs text-[11px] text-text-3">
            去「板块竞标」或「节能托管」提交一次操作，系统会自动留痕。
          </p>
        </div>
      </Panel>
    );
  }

  return (
    <Panel>
      <SectionHeading
        title="决策日志"
        hint={`情报源：${source !== "static" ? "全球能源情报 · 在线" : "静态兜底"} · 共 ${entries.length} 条记录`}
      />
      <div className="mt-4 space-y-2">
        {entries.map((entry, index) => (
          <div key={`${entry.at}-${index}`} className="rounded-lg border border-line bg-bg-2">
            <button
              type="button"
              onClick={() => setExpanded(expanded === index ? null : index)}
              className="flex w-full items-center gap-3 px-3 py-2 text-left transition hover:bg-bg-3"
            >
              <span
                className={clsx(
                  "h-2 w-2 shrink-0 rounded-full",
                  entry.type === "sector" ? "bg-primary" : "bg-success",
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium text-text-1">
                {entry.summary}
              </span>
              <span className="num shrink-0 text-[10px] text-text-4">
                {new Date(entry.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="text-[10px] text-text-4">{expanded === index ? "−" : "+"}</span>
            </button>
            {expanded === index ? (
              <div className="border-t border-line px-3 py-2.5 text-[11px] leading-relaxed text-text-3">
                <div>
                  <span className="font-medium text-text-2">当时情报：</span>
                  {entry.intel}
                </div>
                <div>
                  <span className="font-medium text-text-2">系统建议值：</span>
                  {entry.systemSuggestion}
                </div>
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <Note className="mt-4">
        决策日志只记录展示层的建议值，不改变实际结算；所有资金动作仍以后端账本为准。
      </Note>
    </Panel>
  );
}
