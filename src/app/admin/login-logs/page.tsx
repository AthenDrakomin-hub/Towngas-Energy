"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { ROLE_LABEL, labelOf } from "@/lib/admin-labels";

type Row = {
  id: number;
  username: string | null;
  nickname: string | null;
  role: string;
  ip: string;
  success: boolean;
  userAgent: string | null;
  createdAt: string;
};

type Data = {
  list: Row[];
  summary: { total: number; success: number; failed: number; uniqueIps: number };
};

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function AdminLoginLogsPage() {
  const [result, setResult] = useState("");
  const [draft, setDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const copyIp = async (row: Row) => {
    try {
      await navigator.clipboard.writeText(row.ip);
      setCopiedId(row.id);
      window.setTimeout(() => setCopiedId((v) => (v === row.id ? null : v)), 1500);
    } catch {
      /* 剪贴板不可用时忽略 */
    }
  };

  const query = useQuery({
    queryKey: ["admin-login-logs", result, keyword],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "200" });
      if (result) params.set("result", result);
      if (keyword) params.set("q", keyword);
      const res = await fetch(`/api/admin/login-logs?${params.toString()}`, { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: Data; message?: string };
    },
    refetchInterval: 10000,
  });

  const data = query.data?.data;
  const rows = data?.list ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold text-gray-800">登录日志</h1>
        <Badge tone="primary">管理后台 IP 记录</Badge>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select
            value={result}
            onChange={(e) => setResult(e.target.value)}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-xs text-gray-700"
          >
            <option value="">全部结果</option>
            <option value="success">登录成功</option>
            <option value="fail">登录失败</option>
          </select>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setKeyword(draft.trim())}
            placeholder="搜索账号 / 昵称 / IP"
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

      {data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "记录数", value: data.summary.total },
            { label: "登录成功", value: data.summary.success },
            { label: "登录失败", value: data.summary.failed },
            { label: "来源 IP 数", value: data.summary.uniqueIps },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="text-[11px] text-gray-400">{item.label}</div>
              <div className="num mt-1 text-lg font-bold text-gray-800">{item.value}</div>
            </div>
          ))}
        </div>
      ) : null}

      <Card title="管理后台登录 IP 日志" status="live" stamp={`最近 ${rows.length} 条`}>
        {query.isLoading ? (
          <div className="py-10 text-center text-xs text-gray-400">正在读取登录日志…</div>
        ) : query.isError ? (
          <div className="py-10 text-center text-xs text-red-500">登录日志读取失败</div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-400">暂无登录记录</div>
        ) : (
          <>
          <div className="space-y-2 md:hidden">
            {rows.map((row) => (
              <div key={`m-${row.id}`} className="rounded-lg border border-gray-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-gray-800">{row.username ?? "—"}</span>
                  <Badge tone={row.success ? "success" : "danger"}>{row.success ? "成功" : "失败"}</Badge>
                </div>
                <div className="mt-1 text-[11px] text-gray-500">
                  {row.nickname ?? "—"} · {labelOf(ROLE_LABEL, row.role)}
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-gray-700">IP {row.ip || "—"}</span>
                  <button
                    type="button"
                    onClick={() => void copyIp(row)}
                    className="rounded border border-gray-200 px-2 py-0.5 text-[10px] text-gray-500 hover:border-[#1a6fb4] hover:text-[#1a6fb4]"
                  >
                    {copiedId === row.id ? "已复制" : "复制 IP"}
                  </button>
                </div>
                <div className="mt-1 text-[10px] text-gray-400">{fmtTime(row.createdAt)}</div>
                <div className="mt-1 truncate text-[10px] text-gray-400" title={row.userAgent ?? ""}>
                  {row.userAgent || "—"}
                </div>
              </div>
            ))}
          </div>
          <div className="hidden max-h-[600px] overflow-auto md:block">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="sticky top-0 bg-white text-gray-400">
                <tr>
                  <th className="py-2 pr-3">时间</th>
                  <th className="py-2 pr-3">账号</th>
                  <th className="py-2 pr-3">昵称</th>
                  <th className="py-2 pr-3">角色</th>
                  <th className="py-2 pr-3">IP 地址</th>
                  <th className="py-2 pr-3">结果</th>
                  <th className="py-2">设备 / User-Agent</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-gray-100 text-gray-600">
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-gray-400">
                      {fmtTime(row.createdAt)}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-gray-800">
                      {row.username ?? "—"}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3">{row.nickname ?? "—"}</td>
                    <td className="whitespace-nowrap py-2 pr-3">
                      <Badge tone="primary">{labelOf(ROLE_LABEL, row.role)}</Badge>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-gray-800">
                      <span>{row.ip || "—"}</span>
                      {row.ip ? (
                        <button
                          type="button"
                          onClick={() => void copyIp(row)}
                          className="ml-2 rounded border border-gray-200 px-1.5 py-0.5 text-[10px] text-gray-400 hover:border-[#1a6fb4] hover:text-[#1a6fb4]"
                        >
                          {copiedId === row.id ? "已复制" : "复制"}
                        </button>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3">
                      <Badge tone={row.success ? "success" : "danger"}>{row.success ? "成功" : "失败"}</Badge>
                    </td>
                    <td className="max-w-[300px] truncate py-2 text-[11px] text-gray-400" title={row.userAgent ?? ""}>
                      {row.userAgent || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}
