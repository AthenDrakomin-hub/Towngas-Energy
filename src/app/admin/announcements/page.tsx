"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";

type Notice = {
  id: number;
  title: string;
  content: string;
  type: string;
  status: string;
  publishedAt: string | null;
  createdAt: string;
};

const TYPE_LABEL: Record<string, string> = {
  info: "平台公告",
  warning: "重要提醒",
  maintenance: "系统维护",
  signal: "运营动态",
};

const STATUS_META: Record<string, { label: string; tone: "success" | "warning" | "mute" }> = {
  published: { label: "已发布", tone: "success" },
  draft: { label: "草稿", tone: "warning" },
  offline: { label: "已下线", tone: "mute" },
};

const inputCls =
  "w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]";

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function AdminAnnouncementsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ title: "", content: "", type: "info", status: "published" });
  const [editing, setEditing] = useState<Notice | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: ["admin-announcements"],
    queryFn: async () => {
      const res = await fetch("/api/admin/announcements", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: Notice[]; message?: string };
    },
  });
  const rows = query.data?.data ?? [];

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-announcements"] });
  };

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (json.ok) {
        setForm({ title: "", content: "", type: "info", status: "published" });
        setMsg("公告已创建");
        await refresh();
      } else {
        setMsg(json.message ?? "创建失败");
      }
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(editing),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (json.ok) {
        setEditing(null);
        setMsg("公告已更新");
        await refresh();
      } else {
        setMsg(json.message ?? "更新失败");
      }
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (row: Notice, status: string) => {
    setMsg(null);
    await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: row.id, status }),
    });
    await refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">平台公告</h1>
        <Badge tone="primary">客户端公告 / 通知中心</Badge>
        {msg ? <Badge tone="warning">{msg}</Badge> : null}
        <div className="ml-auto">
          <Button size="sm" variant="secondary" onClick={() => void refresh()}>
            刷新
          </Button>
        </div>
      </div>

      <Card title="发布新公告" status="idle" stamp="发布后立即出现在客户端 /notices">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs text-gray-500">
            公告标题
            <input
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              maxLength={80}
              placeholder="例如：系统维护通知"
              className={inputCls}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-gray-500">
              公告类型
              <select value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))} className={inputCls}>
                {Object.entries(TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-gray-500">
              发布状态
              <select value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))} className={inputCls}>
                <option value="published">立即发布</option>
                <option value="draft">存为草稿</option>
                <option value="offline">暂不上线</option>
              </select>
            </label>
          </div>
          <label className="space-y-1 text-xs text-gray-500 md:col-span-2">
            公告内容
            <textarea
              value={form.content}
              onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
              rows={4}
              maxLength={2000}
              placeholder="请输入公告正文内容"
              className={inputCls}
            />
          </label>
        </div>
        <div className="mt-3 flex justify-end">
          <Button variant="primary" disabled={busy || !form.title.trim() || !form.content.trim()} onClick={() => void create()}>
            {busy ? "提交中…" : "发布公告"}
          </Button>
        </div>
      </Card>

      {editing ? (
        <Card title={`编辑公告 #${editing.id}`} status="idle">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-xs text-gray-500">
              标题
              <input value={editing.title} onChange={(e) => setEditing((p) => (p ? { ...p, title: e.target.value } : p))} className={inputCls} />
            </label>
            <label className="space-y-1 text-xs text-gray-500">
              类型 / 状态
              <div className="grid grid-cols-2 gap-2">
                <select value={editing.type} onChange={(e) => setEditing((p) => (p ? { ...p, type: e.target.value } : p))} className={inputCls}>
                  {Object.entries(TYPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select value={editing.status} onChange={(e) => setEditing((p) => (p ? { ...p, status: e.target.value } : p))} className={inputCls}>
                  <option value="published">已发布</option>
                  <option value="draft">草稿</option>
                  <option value="offline">已下线</option>
                </select>
              </div>
            </label>
            <label className="space-y-1 text-xs text-gray-500 md:col-span-2">
              内容
              <textarea
                value={editing.content}
                onChange={(e) => setEditing((p) => (p ? { ...p, content: e.target.value } : p))}
                rows={5}
                className={inputCls}
              />
            </label>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void saveEdit()}>
              {busy ? "保存中…" : "保存修改"}
            </Button>
          </div>
        </Card>
      ) : null}

      <Card title="公告列表" status="live" stamp={`${rows.length} 条`}>
        {query.isLoading ? (
          <div className="py-8 text-center text-xs text-gray-400">正在读取公告…</div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-400">暂无公告</div>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => {
              const meta = STATUS_META[row.status] ?? { label: row.status, tone: "mute" as const };
              return (
                <div key={row.id} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary">{TYPE_LABEL[row.type] ?? row.type}</Badge>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className="text-[11px] text-gray-400">{fmtTime(row.publishedAt ?? row.createdAt)}</span>
                    <span className="ml-auto flex gap-1.5">
                      <button
                        type="button"
                        className="rounded border border-gray-200 px-2 py-1 text-[11px] text-gray-600 hover:border-[#1a6fb4] hover:text-[#1a6fb4]"
                        onClick={() => setEditing(row)}
                      >
                        编辑
                      </button>
                      {row.status === "published" ? (
                        <button
                          type="button"
                          className="rounded border border-gray-200 px-2 py-1 text-[11px] text-gray-600 hover:border-red-300 hover:text-red-600"
                          onClick={() => void setStatus(row, "offline")}
                        >
                          下线
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rounded border border-gray-200 px-2 py-1 text-[11px] text-green-700 hover:border-green-300"
                          onClick={() => void setStatus(row, "published")}
                        >
                          发布
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-semibold text-gray-800">{row.title}</div>
                  <div className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-gray-600">{row.content}</div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
