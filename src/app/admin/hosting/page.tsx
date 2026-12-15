"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { fmtInt } from "@/lib/format";

type PlanSummary = {
  totalDays: number;
  appliedDays: number;
  paused: boolean;
  nextDate: string | null;
  nextAmount: number | null;
  remainingPlanned: number;
  upcoming: { planDate: string; amount: number }[];
};

type HostingRow = {
  id: number;
  code: string;
  name: string;
  siteName: string;
  status: string;
  raised: number;
  totalQuota: number;
  remaining: number;
  progressBp: number;
  targetRatePct: number;
  investorSharePct: number;
  termDays: number;
  minAmount: number;
  seedPlan: PlanSummary;
};

const STATUS_TEXT: Record<string, string> = { funding: "募集中", running: "运行中", matured: "已到期", terminated: "已终止" };

const EMPTY_FORM = {
  code: "",
  name: "",
  siteName: "",
  tagline: "",
  targetRatePct: "12",
  investorSharePct: "60",
  termDays: "90",
  minAmount: "10000",
  totalQuota: "1200000",
  baselineKwhMonth: "300000",
  days: "30",
  riskLevel: "mid",
};

export default function AdminHostingControl() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [daysDraft, setDaysDraft] = useState<Record<number, string>>({});
  const [form, setForm] = useState(EMPTY_FORM);
  const [showCreate, setShowCreate] = useState(false);

  const query = useQuery({
    queryKey: ["admin-hosting-control"],
    queryFn: async () => {
      const res = await fetch("/api/admin/hosting/control", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: { products: HostingRow[] }; message?: string };
    },
    refetchInterval: 5000,
  });

  const flash = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 4000);
  };

  const post = async (payload: Record<string, unknown>, id?: number) => {
    if (id) setBusyId(id);
    try {
      const res = await fetch("/api/admin/hosting/control", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok: boolean; message?: string; data?: { added?: number; planDate?: string; product?: { code?: string } } };
      if (!json.ok) {
        flash(json.message ?? "操作失败");
        return false;
      }
      if (payload.action === "advance" && json.data) {
        flash(`已推进一天：${json.data.planDate ?? ""} +${fmtInt(json.data.added ?? 0)} 积分`);
      } else if (payload.action === "create") {
        flash(`项目已创建：${json.data?.product?.code ?? ""}，并生成每日种子计划`);
      } else if (payload.action === "rebuild") {
        flash(`已按 ${payload.days} 天重置剩余计划`);
      } else {
        flash(payload.action === "pause" ? "已暂停种子进度" : "已恢复种子进度");
      }
      await query.refetch();
      return true;
    } finally {
      if (id) setBusyId(null);
    }
  };

  const products = query.data?.data?.products ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">节能托管控盘</h1>
        <Badge tone="success" dot>
          {products.length} 个项目
        </Badge>
        {msg && <Badge tone="warning">{msg}</Badge>}
        <div className="ml-auto">
          <Button variant={showCreate ? "secondary" : "primary"} onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? "收起新建表单" : "＋ 新建托管项目"}
          </Button>
        </div>
      </div>

      {showCreate ? (
        <Card title="新建节能托管项目" status="live" stamp="创建时自动写入每日种子计划">
          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                ["name", "项目名称 *"],
                ["siteName", "园区 / 站点 *"],
                ["code", "项目编号（留空自动生成）"],
                ["tagline", "一句话卖点"],
                ["targetRatePct", "目标节能率（%）"],
                ["investorSharePct", "投资人分成（%）"],
                ["termDays", "托管期限（天）"],
                ["minAmount", "起投金额"],
                ["totalQuota", "总额度"],
                ["baselineKwhMonth", "基准月能耗 kWh"],
                ["days", "种子进度天数（3–180）"],
              ] as [keyof typeof EMPTY_FORM, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1 text-xs text-gray-500">
                {label}
                <input
                  value={form[key]}
                  onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]"
                  inputMode={["name", "siteName", "code", "tagline"].includes(key) ? "text" : "numeric"}
                />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              风险等级
              <select
                value={form.riskLevel}
                onChange={(e) => setForm((prev) => ({ ...prev, riskLevel: e.target.value }))}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]"
              >
                <option value="low">低</option>
                <option value="mid">中</option>
                <option value="high">高</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex justify-end">
            <Button
              variant="primary"
              onClick={async () => {
                const ok = await post({
                  action: "create",
                  ...form,
                  targetRatePct: Number(form.targetRatePct),
                  investorSharePct: Number(form.investorSharePct),
                  termDays: Number(form.termDays),
                  minAmount: Number(form.minAmount),
                  totalQuota: Number(form.totalQuota),
                  baselineKwhMonth: Number(form.baselineKwhMonth),
                  days: Number(form.days),
                });
                if (ok) {
                  setForm(EMPTY_FORM);
                  setShowCreate(false);
                }
              }}
            >
              创建项目并生成种子计划
            </Button>
          </div>
        </Card>
      ) : null}

      {query.isLoading ? (
        <Card title="托管项目">正在读取…</Card>
      ) : products.length === 0 ? (
        <Card title="托管项目">暂无托管项目</Card>
      ) : (
        <div className="space-y-4">
          {products.map((p) => {
            const paused = p.seedPlan.paused;
            const daysVal = daysDraft[p.id] ?? String(Math.max(3, p.seedPlan.totalDays || 30));
            return (
              <Card
                key={p.id}
                title={`${p.name} · ${p.code}`}
                status={p.status === "funding" ? "live" : "idle"}
                stamp={STATUS_TEXT[p.status] ?? p.status}
              >
                <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span>{p.siteName}</span>
                      <Badge tone={paused ? "warning" : "success"}>{paused ? "种子进度已暂停" : "种子进度自动推进"}</Badge>
                      <span className="ml-auto">
                        已申请 {p.seedPlan.appliedDays} / {p.seedPlan.totalDays} 天
                        {p.seedPlan.nextDate ? ` · 下一天 ${p.seedPlan.nextDate}（+${fmtInt(p.seedPlan.nextAmount ?? 0)}）` : " · 计划已执行完"}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400"
                        style={{ width: `${Math.max(2, Math.min(100, p.progressBp / 100))}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
                      <div>
                        <div className="text-gray-400">已募集</div>
                        <div className="num font-semibold text-gray-800">{fmtInt(p.raised)}</div>
                      </div>
                      <div>
                        <div className="text-gray-400">剩余额度</div>
                        <div className="num font-semibold text-sky-700">{fmtInt(p.remaining)}</div>
                      </div>
                      <div>
                        <div className="text-gray-400">总额度</div>
                        <div className="num font-semibold text-gray-700">{fmtInt(p.totalQuota)}</div>
                      </div>
                      <div>
                        <div className="text-gray-400">进度</div>
                        <div className="num font-semibold text-gray-800">{(p.progressBp / 100).toFixed(2)}%</div>
                      </div>
                    </div>
                    <div className="text-[11px] leading-relaxed text-gray-400">
                      待执行计划合计 {fmtInt(p.seedPlan.remainingPlanned)} 积分 · 目标节能率 {p.targetRatePct}% · 分成 {p.investorSharePct}% · {p.termDays} 天
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant={paused ? "success" : "secondary"}
                        disabled={busyId === p.id}
                        onClick={() => void post({ action: paused ? "resume" : "pause", productId: p.id }, p.id)}
                      >
                        {paused ? "恢复自动推进" : "暂停种子进度"}
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === p.id || p.status !== "funding"}
                        onClick={() => void post({ action: "advance", productId: p.id }, p.id)}
                      >
                        手动推进一天
                      </Button>
                      <input
                        value={daysVal}
                        onChange={(e) => setDaysDraft((prev) => ({ ...prev, [p.id]: e.target.value.replace(/[^\d]/g, "") }))}
                        className="w-16 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-800 outline-none"
                        aria-label="剩余计划天数"
                      />
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === p.id || p.status !== "funding"}
                        onClick={() => void post({ action: "rebuild", productId: p.id, days: Number(daysVal) }, p.id)}
                      >
                        重置为 N 天
                      </Button>
                    </div>
                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-2">
                      <div className="mb-1 text-[11px] text-gray-500">未来 {p.seedPlan.upcoming.length} 天计划</div>
                      {p.seedPlan.upcoming.length === 0 ? (
                        <div className="text-xs text-gray-400">暂无待执行计划</div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1 text-[11px] sm:grid-cols-4">
                          {p.seedPlan.upcoming.map((row) => (
                            <div key={row.planDate} className="rounded border border-gray-200 bg-white px-2 py-1">
                              <div className="num text-gray-500">{row.planDate.slice(5)}</div>
                              <div className="num font-medium text-gray-800">+{fmtInt(row.amount)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
