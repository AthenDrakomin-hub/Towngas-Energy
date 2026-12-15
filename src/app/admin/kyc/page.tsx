"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { KYC_STATUS_TEXT, maskIdCard, type KycStatus } from "@/lib/kyc";

type Row = {
  id: number;
  username: string;
  nickname: string;
  realName: string | null;
  idCard: string | null;
  kycStatus: string | null;
  kycSubmittedAt: string | null;
  kycReviewedAt: string | null;
  kycReviewNote: string | null;
  status: KycStatus;
};

const TABS: { key: "all" | KycStatus; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "pending", label: "待审核" },
  { key: "verified", label: "已通过" },
  { key: "rejected", label: "已驳回" },
];

const TONE: Record<KycStatus, "warning" | "success" | "danger" | "mute"> = {
  unverified: "mute",
  pending: "warning",
  verified: "success",
  rejected: "danger",
};

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function AdminKycPage() {
  const [tab, setTab] = useState<"all" | KycStatus>("pending");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["admin-kyc", tab],
    queryFn: async () => {
      const res = await fetch(`/api/admin/kyc?status=${tab}`, { cache: "no-store" });
      return (await res.json()) as {
        ok: boolean;
        data?: { list: Row[]; counts: { pending: number; verified: number; rejected: number } };
        message?: string;
      };
    },
    refetchInterval: 8000,
  });

  const rows = query.data?.data?.list ?? [];
  const counts = query.data?.data?.counts;

  const review = async (userId: number, action: "approve" | "reject") => {
    const note = (notes[userId] ?? "").trim();
    if (action === "reject" && !note) {
      setMsg("驳回时请填写原因");
      return;
    }
    setBusyId(userId);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/kyc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId, action, note }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!json.ok) {
        setMsg(json.message ?? "操作失败");
        return;
      }
      setMsg(action === "approve" ? "已通过实名认证" : "已驳回实名认证");
      setNotes((prev) => ({ ...prev, [userId]: "" }));
      await query.refetch();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">实名认证审核</h1>
        {counts && (
          <>
            <Badge tone="warning">待审核 {counts.pending}</Badge>
            <Badge tone="success">已通过 {counts.verified}</Badge>
            <Badge tone="danger">已驳回 {counts.rejected}</Badge>
          </>
        )}
        {msg && <Badge tone="primary">{msg}</Badge>}
        <div className="ml-auto flex gap-1">
          {TABS.map((t) => (
            <Button key={t.key} size="sm" variant={tab === t.key ? "primary" : "secondary"} onClick={() => setTab(t.key)}>
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      <Card title="实名申请列表" status="live" stamp="由后台审核闭环">
        {query.isLoading ? (
          <div className="py-8 text-center text-xs text-gray-400">正在读取实名申请…</div>
        ) : query.isError ? (
          <div className="py-8 text-center text-xs text-red-500">实名申请读取失败</div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-400">当前没有该状态的实名申请</div>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => (
              <div key={row.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-gray-800">{row.nickname}</span>
                  <span className="text-xs text-gray-400">@{row.username}</span>
                  <Badge tone={TONE[row.status]}>{KYC_STATUS_TEXT[row.status]}</Badge>
                  <span className="ml-auto text-[11px] text-gray-400">提交：{fmtTime(row.kycSubmittedAt)}</span>
                </div>
                <div className="mt-3 grid gap-2 text-xs text-gray-600 md:grid-cols-4">
                  <div>
                    <span className="text-gray-400">真实姓名：</span>
                    <span className="font-medium text-gray-800">{row.realName || "—"}</span>
                  </div>
                  <div>
                    <span className="text-gray-400">身份证号：</span>
                    <span className="font-mono">{row.idCard || "—"}</span>
                  </div>
                  <div>
                    <span className="text-gray-400">脱敏显示：</span>
                    <span className="font-mono">{maskIdCard(row.idCard)}</span>
                  </div>
                  <div>
                    <span className="text-gray-400">审核时间：</span>
                    <span>{fmtTime(row.kycReviewedAt)}</span>
                  </div>
                </div>
                {row.kycReviewNote ? (
                  <div className="mt-2 text-xs text-gray-500">审核备注：{row.kycReviewNote}</div>
                ) : null}
                {row.status === "pending" ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      value={notes[row.id] ?? ""}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [row.id]: e.target.value }))}
                      placeholder="审核备注（驳回时必填原因）"
                      className="min-w-[220px] flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-800 outline-none focus:border-[#1a6fb4]"
                    />
                    <Button size="sm" variant="success" disabled={busyId === row.id} onClick={() => void review(row.id, "approve")}>
                      通过
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busyId === row.id} onClick={() => void review(row.id, "reject")}>
                      驳回
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
