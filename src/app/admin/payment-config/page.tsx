"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";

type Channel = {
  id: string;
  name: string;
  accountName: string;
  accountNo: string;
  bankName: string;
  qrCodeUrl: string;
  note: string;
  enabled: boolean;
};

const EMPTY: Omit<Channel, "id"> = {
  name: "",
  accountName: "",
  accountNo: "",
  bankName: "",
  qrCodeUrl: "",
  note: "",
  enabled: true,
};

export default function AdminPaymentConfigPage() {
  const [draft, setDraft] = useState<Channel[] | null>(null);
  const [newChannel, setNewChannel] = useState(EMPTY);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const query = useQuery({
    queryKey: ["admin-recharge-channels"],
    queryFn: async () => {
      const res = await fetch("/api/admin/payment-config", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: { channels: Channel[] }; message?: string };
    },
  });
  const channels = draft ?? query.data?.data?.channels ?? [];

  const setChannels = (next: Channel[]) => setDraft(next);
  const patch = (id: string, key: keyof Channel, value: string | boolean) => {
    setChannels(channels.map((c) => (c.id === id ? { ...c, [key]: value } : c)));
  };
  const remove = (id: string) => setChannels(channels.filter((c) => c.id !== id));
  const add = () => {
    if (!newChannel.name.trim()) {
      setMsg("请填写通道名称");
      return;
    }
    setChannels([...channels, { ...newChannel, id: `ch_${Date.now().toString(36)}` }]);
    setNewChannel(EMPTY);
    setMsg(null);
  };

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/payment-config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channels }),
      });
      const json = (await res.json()) as { ok: boolean; data?: { channels: Channel[] }; message?: string };
      if (!json.ok) {
        setMsg(json.message ?? "保存失败");
        return;
      }
      setDraft(json.data?.channels ?? channels);
      setMsg("已保存，前端「我的持仓 → 充值通道」立即生效");
      await query.refetch();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">充值通道配置</h1>
        <Badge tone="success">{channels.length} 个通道</Badge>
        {msg && <Badge tone="warning">{msg}</Badge>}
        <div className="ml-auto">
          <Button variant="primary" disabled={saving} onClick={() => void save()}>
            {saving ? "保存中…" : "保存全部"}
          </Button>
        </div>
      </div>

      <Card title="新增充值通道" status="idle" stamp="由后台配置，前端展示">
        <div className="grid gap-3 md:grid-cols-3">
          {(
            [
              ["name", "通道名称 *", "例如：银行转账 / 支付宝 / 微信"],
              ["accountName", "收款方名称", "企业或个人收款名称"],
              ["accountNo", "收款账号", "银行卡号 / 账号"],
              ["bankName", "开户行 / 所属机构", "例如：中国工商银行"],
              ["qrCodeUrl", "收款二维码图片 URL", "https://...（可选）"],
              ["note", "充值说明", "到账时间、备注要求等"],
            ] as [keyof typeof EMPTY, string, string][]
          ).map(([key, label, ph]) => (
            <label key={key} className="flex flex-col gap-1 text-xs text-gray-500">
              {label}
              <input
                value={String(newChannel[key] ?? "")}
                onChange={(e) => setNewChannel((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={ph}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]"
              />
            </label>
          ))}
        </div>
        <div className="mt-3 flex justify-end">
          <Button size="sm" variant="primary" onClick={add}>
            ＋ 添加到列表
          </Button>
        </div>
      </Card>

      {query.isLoading ? (
        <Card title="当前通道">正在读取…</Card>
      ) : channels.length === 0 ? (
        <Card title="当前通道">
          <div className="py-6 text-center text-xs text-gray-400">尚未配置充值通道，前端会显示“暂未配置充值通道”。</div>
        </Card>
      ) : (
        <div className="space-y-3">
          {channels.map((c, idx) => (
            <Card key={c.id} title={`通道 ${idx + 1} · ${c.name || "未命名"}`} status={c.enabled ? "live" : "idle"} stamp={c.enabled ? "前端展示中" : "已停用"}>
              <div className="grid gap-3 md:grid-cols-3">
                {(
                  [
                    ["name", "通道名称 *"],
                    ["accountName", "收款方名称"],
                    ["accountNo", "收款账号"],
                    ["bankName", "开户行 / 机构"],
                    ["qrCodeUrl", "二维码图片 URL"],
                    ["note", "充值说明"],
                  ] as [keyof Channel, string][]
                ).map(([key, label]) => (
                  <label key={key} className="flex flex-col gap-1 text-xs text-gray-500">
                    {label}
                    <input
                      value={String(c[key] ?? "")}
                      onChange={(e) => patch(c.id, key, e.target.value)}
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]"
                    />
                  </label>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={c.enabled}
                    onChange={(e) => patch(c.id, "enabled", e.target.checked)}
                    className="accent-[#1a6fb4]"
                  />
                  前端展示该通道
                </label>
                <Button size="sm" variant="secondary" onClick={() => remove(c.id)}>
                  删除通道
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
