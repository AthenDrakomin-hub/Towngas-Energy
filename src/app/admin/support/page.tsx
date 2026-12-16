"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { KYC_STATUS_TEXT, type KycStatus } from "@/lib/kyc";
import { fmtInt } from "@/lib/format";

type ConversationRow = {
  id: number;
  userId: number | null;
  visitorKey: string | null;
  status: string;
  lastMessageAt: string;
  updatedAt: string;
  createdAt: string;
  username: string | null;
  nickname: string | null;
  role: string | null;
  phone: string | null;
  lastIp: string | null;
  lastMessage: string | null;
  unread: number;
};

type DetailData = {
  conversation: ConversationRow;
  customer?: {
    balance: number;
    frozen: number;
    kycStatus: string | null;
    createdAt: string | null;
    lastLoginAt: string | null;
    betTotal: number;
    betPending: number;
    hostingActive: number;
  } | null;
  messages: {
    id: number;
    conversationId: number;
    senderRole: string;
    senderId: number | null;
    content: string;
    readAt: string | null;
    createdAt: string;
  }[];
};

const STATUS_META: Record<string, { label: string; tone: "success" | "primary" | "warning" | "mute" | "danger" }> = {
  open: { label: "待回复", tone: "warning" },
  replied: { label: "已回复", tone: "success" },
  closed: { label: "已关闭", tone: "mute" },
};

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

function fmtShort(iso: string) {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const QUICK_REPLIES = [
  { label: "已收到", text: "您好，已收到您的问题，正在为您核实，请稍候。" },
  { label: "核对账户", text: "请提供您的注册手机号后四位，方便我们为您查询账户信息。" },
  { label: "竞标规则", text: "能源板块竞标每 5 分钟一期，每期公布 1 个中标板块；所选板块包含当期唯一中标板块即整单中标，选中板块越少激励倍数越高。" },
  { label: "节能托管", text: "节能托管项目详情可在「节能托管」页面查看，项目按页面公示规则参与认购并按月度考核分享效益。" },
  { label: "结束语", text: "感谢您的咨询，如后续还有问题可随时通过在线客服联系我们。" },
];

export default function AdminSupportPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const listQ = useQuery({
    queryKey: ["admin-support-list"],
    queryFn: async () => {
      const res = await fetch("/api/admin/support", { cache: "no-store" });
      return (await res.json()) as {
        ok: boolean;
        data?: { list: ConversationRow[]; summary: { total: number; open: number; unread: number } };
        message?: string;
      };
    },
    refetchInterval: 4000,
  });
  const conversations = listQ.data?.data?.list ?? [];
  const visibleConversations = conversations.filter((c) => statusFilter === "all" || c.status === statusFilter);
  const summary = listQ.data?.data?.summary;

  useEffect(() => {
    if (selectedId == null && conversations.length > 0) setSelectedId(conversations[0].id);
  }, [conversations, selectedId]);

  const detailQ = useQuery({
    queryKey: ["admin-support-detail", selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/support/${selectedId}`, { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: DetailData; message?: string };
    },
    refetchInterval: 4000,
  });
  const detail = detailQ.data?.data;
  const messages = detail?.messages ?? [];

  useEffect(() => {
    const unread = summary?.unread ?? 0;
    const prev = document.title;
    if (unread > 0) document.title = `(${unread}) 在线客服 · 管理后台`;
    return () => {
      document.title = prev;
    };
  }, [summary?.unread]);

  useEffect(() => {
    if (selectedId) {
      void queryClient.invalidateQueries({ queryKey: ["admin-support-list"] });
    }
  }, [selectedId, messages.length, queryClient]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [selectedId, messages.length]);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin-support-list"] });
    if (selectedId) await queryClient.invalidateQueries({ queryKey: ["admin-support-detail", selectedId] });
  };

  const send = async () => {
    if (!selectedId) return;
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/support/${selectedId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (json.ok) {
        setText("");
        await refresh();
      } else {
        setError(json.message ?? "回复失败");
      }
    } catch {
      setError("回复失败，请重试");
    } finally {
      setSending(false);
    }
  };

  const updateStatus = async (status: string) => {
    if (!selectedId) return;
    setError(null);
    try {
      const res = await fetch(`/api/admin/support/${selectedId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!json.ok) setError(json.message ?? "状态修改失败");
      await refresh();
    } catch {
      setError("状态修改失败，请重试");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold text-gray-800">在线客服</h1>
        <Badge tone="primary">客户端客服会话</Badge>
        {summary ? (
          <>
            <Badge tone="warning">待回复 {summary.open}</Badge>
            <Badge tone="danger">未读 {summary.unread}</Badge>
          </>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          <select
            aria-label="会话状态筛选"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-xs text-gray-700"
          >
            <option value="all">全部会话</option>
            <option value="open">待回复</option>
            <option value="replied">已回复</option>
            <option value="closed">已关闭</option>
          </select>
          <Button size="sm" variant="secondary" onClick={() => void refresh()}>
            刷新
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card title="会话列表" status="live" stamp={`${visibleConversations.length} / ${conversations.length} 个会话`}>
          {listQ.isLoading ? (
            <div className="py-8 text-center text-xs text-gray-400">正在读取会话…</div>
          ) : visibleConversations.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">暂无客户咨询</div>
          ) : (
            <div className="max-h-[620px] space-y-2 overflow-y-auto">
              {visibleConversations.map((c) => {
                const meta = STATUS_META[c.status] ?? { label: c.status, tone: "mute" as const };
                const active = c.id === selectedId;
                const name = c.nickname || c.username || "访客";
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      active
                        ? "border-[#1a6fb4] bg-blue-50/60"
                        : "border-gray-200 bg-white hover:border-blue-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-gray-800">{name}</span>
                      <span className="flex items-center gap-1">
                        {c.unread > 0 ? (
                          <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {c.unread}
                          </span>
                        ) : null}
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[11px] text-gray-500">
                      {c.lastMessage ?? "暂无消息"}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-gray-400">
                      <span className="truncate">
                        {c.phone ? `${c.phone} · ` : c.userId ? "" : "访客 · "}
                        IP {c.lastIp || "—"}
                      </span>
                      <span className="whitespace-nowrap">{fmtShort(c.updatedAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          title="客服对话"
          status="live"
          stamp={detail ? `${detail.conversation.nickname || detail.conversation.username || "访客"} · ${fmtTime(detail.conversation.createdAt)} 发起` : "请选择会话"}
        >
          {!selectedId ? (
            <div className="py-16 text-center text-xs text-gray-400">选择左侧会话开始回复</div>
          ) : detailQ.isLoading && !detail ? (
            <div className="py-16 text-center text-xs text-gray-400">正在读取对话…</div>
          ) : detailQ.isError || !detail ? (
            <div className="py-16 text-center text-xs text-red-500">{detailQ.data?.message ?? "对话读取失败"}</div>
          ) : (
            <div className="flex flex-col">
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11px] text-gray-500">
                <span>客户：{detail.conversation.userId ? `${detail.conversation.nickname || "—"}（${detail.conversation.username || "—"}）` : "未登录访客"}</span>
                <span>手机：{detail.conversation.phone || "—"}</span>
                <span>最近 IP：{detail.conversation.lastIp || "—"}</span>
                <span className="ml-auto flex items-center gap-2">
                  {detail.conversation.status === "closed" ? (
                    <Button size="sm" variant="secondary" onClick={() => void updateStatus("open")}>
                      重新打开
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => void updateStatus("closed")}>
                      关闭会话
                    </Button>
                  )}
                </span>
              </div>

              {detail.customer ? (
                <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2.5 text-[11px] text-gray-600 md:grid-cols-4">
                  <div>
                    可用积分 <b className="text-gray-800">{fmtInt(detail.customer.balance)}</b>
                  </div>
                  <div>
                    冻结积分 <b className="text-gray-800">{fmtInt(detail.customer.frozen)}</b>
                  </div>
                  <div>
                    实名状态{" "}
                    <b className="text-gray-800">
                      {KYC_STATUS_TEXT[(detail.customer.kycStatus ?? "unverified") as KycStatus] ?? "—"}
                    </b>
                  </div>
                  <div>
                    竞标记录 <b className="text-gray-800">{detail.customer.betTotal}</b>（待公布{" "}
                    {detail.customer.betPending}）
                  </div>
                  <div>
                    持有托管 <b className="text-gray-800">{detail.customer.hostingActive} 笔</b>
                  </div>
                  <div className="col-span-2">
                    最近登录 <b className="text-gray-800">{fmtTime(detail.customer.lastLoginAt)}</b>
                  </div>
                </div>
              ) : null}

              <div className="max-h-[420px] min-h-[220px] space-y-3 overflow-y-auto rounded-lg border border-gray-100 bg-gray-50/60 p-3">
                {messages.length === 0 ? (
                  <div className="py-10 text-center text-xs text-gray-400">暂无消息</div>
                ) : (
                  messages.map((m) => {
                    const isSupport = m.senderRole === "support";
                    return (
                      <div key={m.id} className={`flex ${isSupport ? "justify-end" : "justify-start"}`}>
                        <div className="max-w-[78%]">
                          <div
                            className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                              isSupport
                                ? "bg-[#1a6fb4] text-white"
                                : "border border-gray-200 bg-white text-gray-700"
                            }`}
                          >
                            {m.content}
                          </div>
                          <div className={`mt-1 text-[10px] text-gray-400 ${isSupport ? "text-right" : ""}`}>
                            {isSupport ? "客服" : "客户"} · {fmtTime(m.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {error ? <div className="mt-2 text-xs text-red-500">{error}</div> : null}

              <div className="mt-3 flex flex-wrap gap-1.5">
                {QUICK_REPLIES.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setText(q.text)}
                    className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] text-gray-600 hover:border-[#1a6fb4] hover:text-[#1a6fb4]"
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              <div className="mt-2 flex items-end gap-2">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={2}
                  maxLength={800}
                  placeholder="输入回复内容，Enter 发送，Shift+Enter 换行"
                  className="min-h-[46px] flex-1 resize-y rounded-md border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none focus:border-[#1a6fb4]"
                />
                <Button variant="primary" disabled={sending || !text.trim()} onClick={() => void send()}>
                  {sending ? "发送中…" : "发送回复"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
