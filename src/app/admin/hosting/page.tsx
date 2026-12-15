"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { fmtInt } from "@/lib/format";
import { HOSTING_STATUS_LABEL, labelOf } from "@/lib/admin-labels";

type PlanSummary = {
  totalDays: number;
  appliedDays: number;
  remainingDays: number;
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
  tagline: string;
  baselineKwhMonth: number;
  riskLevel: string;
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

type PlanRow = { id: number; planDate: string; amount: number; appliedAt: string | null };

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

const inputCls =
  "rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]";

export default function AdminHostingControl() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [daysDraft, setDaysDraft] = useState<Record<number, string>>({});
  const [form, setForm] = useState(EMPTY_FORM);
  const [showCreate, setShowCreate] = useState(false);
  const [editProduct, setEditProduct] = useState<HostingRow | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["admin-hosting-control"],
    queryFn: async () => {
      const res = await fetch("/api/admin/hosting/control", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: { products: HostingRow[] }; message?: string };
    },
    refetchInterval: 5000,
  });

  const detailQ = useQuery({
    queryKey: ["admin-hosting-detail", detailId],
    enabled: Boolean(detailId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/hosting/control?productId=${detailId}`, { cache: "no-store" });
      return (await res.json()) as {
        ok: boolean;
        data?: { products: HostingRow[]; detail: { product: HostingRow | null; plans: PlanRow[] } | null };
        message?: string;
      };
    },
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
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        data?: { added?: number; planDate?: string; product?: { code?: string } };
      };
      if (!json.ok) {
        flash(json.message ?? "操作失败");
        return false;
      }
      if (payload.action === "advance" && json.data) {
        flash(`已推进一天：${json.data.planDate ?? ""} +${fmtInt(json.data.added ?? 0)} 积分`);
      } else if (payload.action === "create") {
        flash(`项目已创建：${json.data?.product?.code ?? ""}，并生成每日种子计划`);
      } else if (payload.action === "update") {
        flash("项目资料已保存");
      } else if (payload.action === "delete") {
        flash("项目已删除");
      } else if (payload.action === "rebuild") {
        flash(`已按 ${payload.days} 天重置剩余计划`);
      } else {
        flash(payload.action === "pause" ? "已暂停种子进度" : "已恢复种子进度");
      }
      await query.refetch();
      if (detailId) await detailQ.refetch();
      return true;
    } finally {
      if (id) setBusyId(null);
    }
  };

  const openEdit = (p: HostingRow) => {
    setEditProduct(p);
    setEditForm({
      name: p.name,
      siteName: p.siteName,
      tagline: p.tagline ?? "",
      targetRatePct: String(p.targetRatePct),
      investorSharePct: String(p.investorSharePct),
      termDays: String(p.termDays),
      minAmount: String(p.minAmount),
      totalQuota: String(p.totalQuota),
      baselineKwhMonth: String(p.baselineKwhMonth ?? 300000),
      riskLevel: p.riskLevel ?? "mid",
      status: p.status,
    });
    setShowCreate(false);
  };

  const saveEdit = async () => {
    if (!editProduct) return;
    const ok = await post(
      {
        action: "update",
        productId: editProduct.id,
        ...editForm,
        targetRatePct: Number(editForm.targetRatePct),
        investorSharePct: Number(editForm.investorSharePct),
        termDays: Number(editForm.termDays),
        minAmount: Number(editForm.minAmount),
        totalQuota: Number(editForm.totalQuota),
        baselineKwhMonth: Number(editForm.baselineKwhMonth),
      },
      editProduct.id,
    );
    if (ok) setEditProduct(null);
  };

  const products = query.data?.data?.products ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">节能托管项目管理</h1>
        <Badge tone="success" dot>
          {products.length} 个项目
        </Badge>
        {msg && <Badge tone="warning">{msg}</Badge>}
        <div className="ml-auto">
          <Button
            variant={showCreate ? "secondary" : "primary"}
            onClick={() => {
              setEditProduct(null);
              setShowCreate((v) => !v);
            }}
          >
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
                  className={inputCls}
                  inputMode={["name", "siteName", "code", "tagline"].includes(key) ? "text" : "numeric"}
                />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              风险等级
              <select value={form.riskLevel} onChange={(e) => setForm((prev) => ({ ...prev, riskLevel: e.target.value }))} className={inputCls}>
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

      {editProduct ? (
        <Card title={`编辑项目 · ${editProduct.name}（${editProduct.code}）`} status="live">
          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                ["name", "项目名称"],
                ["siteName", "园区 / 站点"],
                ["tagline", "一句话卖点"],
                ["targetRatePct", "目标节能率（%）"],
                ["investorSharePct", "投资人分成（%）"],
                ["termDays", "托管期限（天）"],
                ["minAmount", "起投金额"],
                ["totalQuota", "总额度"],
                ["baselineKwhMonth", "基准月能耗 kWh"],
              ] as [string, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex flex-col gap-1 text-xs text-gray-500">
                {label}
                <input
                  value={editForm[key] ?? ""}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  className={inputCls}
                />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              风险等级
              <select value={editForm.riskLevel ?? "mid"} onChange={(e) => setEditForm((p) => ({ ...p, riskLevel: e.target.value }))} className={inputCls}>
                <option value="low">低</option>
                <option value="mid">中</option>
                <option value="high">高</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              项目状态
              <select value={editForm.status ?? "funding"} onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))} className={inputCls}>
                {Object.entries(HOSTING_STATUS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditProduct(null)}>
              取消
            </Button>
            <Button variant="primary" disabled={busyId === editProduct.id} onClick={() => void saveEdit()}>
              {busyId === editProduct.id ? "保存中…" : "保存项目修改"}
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
              <Card key={p.id} title={`${p.name} · ${p.code}`} status={p.status === "funding" ? "live" : "idle"} stamp={labelOf(HOSTING_STATUS_LABEL, p.status)}>
                <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span>{p.siteName}</span>
                      <Badge tone={paused ? "warning" : "success"}>{paused ? "种子进度已暂停" : "种子进度自动推进"}</Badge>
                      <span className="ml-auto">
                        已执行 {p.seedPlan.appliedDays} / 计划 {p.seedPlan.totalDays} 天
                        {p.seedPlan.nextDate ? ` · 下一天 ${p.seedPlan.nextDate}（+${fmtInt(p.seedPlan.nextAmount ?? 0)}）` : " · 计划已执行完"}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: `${Math.max(2, Math.min(100, p.progressBp / 100))}%` }} />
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
                      待执行计划合计 {fmtInt(p.seedPlan.remainingPlanned)} 积分 · 目标节能率 {p.targetRatePct}% · 分成 {p.investorSharePct}% · {p.termDays} 天 · 基准能耗{" "}
                      {fmtInt(p.baselineKwhMonth ?? 0)} kWh/月
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="secondary" disabled={busyId === p.id} onClick={() => openEdit(p)}>
                        编辑项目
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setDetailId(p.id)}>
                        查看计划
                      </Button>
                      <Button size="sm" variant={paused ? "success" : "secondary"} disabled={busyId === p.id} onClick={() => void post({ action: paused ? "resume" : "pause", productId: p.id }, p.id)}>
                        {paused ? "恢复自动推进" : "暂停种子进度"}
                      </Button>
                      <Button size="sm" variant="primary" disabled={busyId === p.id || p.status !== "funding"} onClick={() => void post({ action: "advance", productId: p.id }, p.id)}>
                        手动推进一天
                      </Button>
                      <input
                        value={daysVal}
                        onChange={(e) => setDaysDraft((prev) => ({ ...prev, [p.id]: e.target.value.replace(/[^\d]/g, "") }))}
                        className="w-16 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-800 outline-none"
                        aria-label="剩余计划天数"
                      />
                      <Button size="sm" variant="secondary" disabled={busyId === p.id || p.status !== "funding"} onClick={() => void post({ action: "rebuild", productId: p.id, days: Number(daysVal) }, p.id)}>
                        重置为 N 天
                      </Button>
                      {confirmDelete === p.id ? (
                        <>
                          <Button size="sm" variant="danger" disabled={busyId === p.id} onClick={() => void post({ action: "delete", productId: p.id }, p.id)}>
                            确认删除
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(null)}>
                            取消
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(p.id)}>
                          删除项目
                        </Button>
                      )}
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

      {detailId ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setDetailId(null)}>
          <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-800">托管计划详情</h2>
              <button type="button" className="rounded border border-gray-200 px-3 py-1 text-xs text-gray-500" onClick={() => setDetailId(null)}>
                关闭
              </button>
            </div>
            {detailQ.isLoading ? (
              <div className="py-10 text-center text-xs text-gray-400">读取计划…</div>
            ) : detailQ.isError || !detailQ.data?.data?.detail?.product ? (
              <div className="py-10 text-center text-xs text-red-500">读取失败</div>
            ) : (
              <>
                <div className="mb-3 text-sm font-semibold text-gray-800">
                  {detailQ.data.data.detail.product.name} · {detailQ.data.data.detail.product.code}
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="text-gray-400">
                    <tr>
                      <th className="py-1 pr-3">计划日期</th>
                      <th className="py-1 pr-3">计划份额</th>
                      <th className="py-1">执行状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailQ.data.data.detail.plans.map((plan) => (
                      <tr key={plan.id} className="border-t border-gray-100 text-gray-600">
                        <td className="py-1.5 pr-3 font-mono">{plan.planDate}</td>
                        <td className="num py-1.5 pr-3">+{fmtInt(plan.amount)}</td>
                        <td className="py-1.5">{plan.appliedAt ? `已执行（${new Date(plan.appliedAt).toLocaleDateString("zh-CN")}）` : "待执行"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
