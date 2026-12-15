"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { LOG_LEVEL_LABEL, labelOf } from "@/lib/admin-labels";

type LogRow = { id: number; ts: string; level: string; module: string; message: string };
const LEVELS = ["all", "info", "data", "debug", "warn", "error"] as const;

export default function AdminLogsPage() {
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("all");
  const [draft, setDraft] = useState("");
  const [keyword, setKeyword] = useState("");

  const query = useQuery({
    queryKey: ["admin-logs", level, keyword],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "200" });
      if (level !== "all") params.set("level", level);
      if (keyword) params.set("q", keyword);
      const res = await fetch(`/api/logs?${params.toString()}`, { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: LogRow[]; message?: string };
    },
    refetchInterval: 5000,
  });

  const rows = query.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold text-gray-800">管理日志</h1>
        <Badge tone="success">{rows.length} 条</Badge>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-xs text-gray-700"
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l === "all" ? "全部级别" : labelOf(LOG_LEVEL_LABEL, l)}
              </option>
            ))}
          </select>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setKeyword(draft.trim())}
            placeholder="搜索日志内容"
            className="w-48 rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-800 outline-none focus:border-[#1a6fb4]"
          />
          <Button size="sm" variant="primary" onClick={() => setKeyword(draft.trim())}>
            搜索
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            刷新
          </Button>
        </div>
      </div>

      <Card title="平台运行日志" status="live" stamp="实时数据库日志">
        {query.isLoading ? (
          <div className="py-8 text-center text-xs text-gray-400">正在读取日志…</div>
        ) : query.isError ? (
          <div className="py-8 text-center text-xs text-red-500">日志读取失败，请重试</div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-400">暂无日志</div>
        ) : (
          <div className="max-h-[620px] overflow-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="sticky top-0 bg-white text-gray-400">
                <tr>
                  <th className="py-2 pr-3">时间</th>
                  <th className="py-2 pr-3">级别</th>
                  <th className="py-2 pr-3">模块</th>
                  <th className="py-2">内容</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-gray-100 text-gray-600">
                    <td className="whitespace-nowrap py-1.5 pr-3 font-mono text-[11px] text-gray-500">
                      {new Date(row.ts).toLocaleString("zh-CN", { hour12: false })}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3">
                      <Badge tone={row.level === "error" ? "danger" : row.level === "warn" ? "warning" : "success"}>
                        {labelOf(LOG_LEVEL_LABEL, row.level)}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3">{row.module}</td>
                    <td className="py-1.5">{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
