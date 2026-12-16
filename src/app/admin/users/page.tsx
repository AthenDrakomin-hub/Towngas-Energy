"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { fmtInt } from "@/lib/format";
import {
  LEDGER_TYPE_LABEL,
  ROLE_LABEL,
  ROLE_OPTIONS,
  USER_STATUS_LABEL,
  USER_STATUS_OPTIONS,
  labelOf,
} from "@/lib/admin-labels";
import { KYC_STATUS_TEXT, maskIdCard, normalizeKycStatus, type KycStatus } from "@/lib/kyc";
import { BrandAvatar } from "@/components/BrandAvatar";

type UserRow = {
  id: number;
  username: string;
  nickname: string;
  role: string;
  status: string;
  kycStatus: string | null;
  realName: string | null;
  tags: string[];
  createdAt: string;
  lastLoginAt: string | null;
  balance: number | null;
  frozen: number | null;
  phone: string | null;
  lastIp: string | null;
};

type DetailData = {
  user: UserRow & { idCard?: string | null; kycReviewNote?: string | null; kycSubmittedAt?: string | null };
  stats: {
    sector: { total: number; settled: number; won: number; staked: number; payout: number };
    hosting: { total: number; active: number; principal: number };
  };
  recentSectorBets: { id: number; roundCode: string; sectorKey: string; stake: number; status: string; payout: number; createdAt: string }[];
  subscriptions: { id: number; productId: number; amount: number; status: string; lockedUntil: string; createdAt: string }[];
  recentLedger: { id: number; type: string; amount: number; balanceAfter: number | null; remark: string | null; createdAt: string }[];
  loginSessions: {
    id: string;
    ip: string | null;
    userAgent: string | null;
    revokedAt: string | null;
    createdAt: string;
    expiresAt: string;
  }[];
};

const ROLE_TONE: Record<string, "danger" | "primary" | "success" | "warning" | "mute"> = {
  super: "danger",
  admin: "primary",
  ops: "warning",
  finance: "success",
  support: "primary",
  observer: "mute",
  user: "mute",
  bot: "mute",
  system: "mute",
};

const STATUS_TONE: Record<string, "success" | "danger" | "warning" | "mute"> = {
  active: "success",
  banned: "danger",
  shadow_banned: "warning",
  cooldown: "warning",
};

const EMPTY_CREATE = { username: "", nickname: "", password: "", role: "user", initialPoints: "0" };

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function AdminUsersPage() {
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [draftKeyword, setDraftKeyword] = useState("");
  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({ nickname: "", role: "user", status: "active", password: "" });
  const [detailId, setDetailId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedIp, setCopiedIp] = useState<number | null>(null);

  const copyIp = async (u: UserRow) => {
    if (!u.lastIp) return;
    try {
      await navigator.clipboard.writeText(u.lastIp);
      setCopiedIp(u.id);
      window.setTimeout(() => setCopiedIp((v) => (v === u.id ? null : v)), 1500);
    } catch {
      /* 剪贴板不可用时忽略 */
    }
  };

  const listQ = useQuery({
    queryKey: ["admin-users", page, keyword, roleFilter, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (keyword) params.set("keyword", keyword);
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: "no-store" });
      return (await res.json()) as {
        ok: boolean;
        data?: { list: UserRow[]; total: number; page: number; pageSize: number };
        message?: string;
      };
    },
    refetchInterval: 10000,
  });

  const detailQ = useQuery({
    queryKey: ["admin-user-detail", detailId],
    enabled: Boolean(detailId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/users/${detailId}`, { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: DetailData; message?: string };
    },
  });

  useEffect(() => {
    setPage(1);
  }, [keyword, roleFilter, statusFilter]);

  const users = listQ.data?.data?.list ?? [];
  const total = listQ.data?.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const flash = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 4000);
  };

  const openEdit = (u: UserRow) => {
    setEditUser(u);
    setEditForm({ nickname: u.nickname, role: u.role, status: u.status, password: "" });
    setShowCreate(false);
  };

  const createUser = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: createForm.username.trim(),
          nickname: createForm.nickname.trim(),
          password: createForm.password,
          role: createForm.role,
          initialPoints: Number(createForm.initialPoints || 0),
        }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!json.ok) {
        flash(json.message ?? "新建失败");
        return;
      }
      flash("用户已创建");
      setCreateForm(EMPTY_CREATE);
      setShowCreate(false);
      await listQ.refetch();
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editUser || busy) return;
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        nickname: editForm.nickname.trim(),
        role: editForm.role,
        status: editForm.status,
      };
      if (editForm.password.trim()) payload.password = editForm.password.trim();
      const res = await fetch(`/api/admin/users/${editUser.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!json.ok) {
        flash(json.message ?? "保存失败");
        return;
      }
      flash("用户资料已更新");
      setEditUser(null);
      await listQ.refetch();
    } finally {
      setBusy(false);
    }
  };

  const quickAction = async (u: UserRow, action: "ban" | "unban" | "reset-password") => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string; data?: { password?: string } };
      if (!json.ok) {
        flash(json.message ?? "操作失败");
        return;
      }
      if (action === "reset-password") flash(`新密码：${json.data?.password ?? "—"}（请及时告知用户）`);
      else flash(action === "ban" ? "用户已禁用并下线" : "用户已启用");
      await listQ.refetch();
    } finally {
      setBusy(false);
    }
  };

  const deleteUser = async (u: UserRow) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      const json = (await res.json()) as { ok: boolean; message?: string };
      if (!json.ok) {
        flash(json.message ?? "删除失败");
        return;
      }
      flash(`用户 ${u.username} 已删除`);
      setConfirmDelete(null);
      await listQ.refetch();
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-800 outline-none focus:border-[#1a6fb4]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold text-gray-800">用户管理</h1>
        <Badge tone="success">共 {total} 个用户</Badge>
        {msg && <Badge tone="warning">{msg}</Badge>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            value={draftKeyword}
            onChange={(e) => setDraftKeyword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setKeyword(draftKeyword.trim())}
            placeholder="搜索用户名 / 昵称"
            className={`${inputCls} w-44`}
          />
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className={inputCls}>
            <option value="">全部角色</option>
            {Object.entries(ROLE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputCls}>
            <option value="">全部状态</option>
            {USER_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {USER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <Button size="sm" variant="secondary" onClick={() => setKeyword(draftKeyword.trim())}>
            搜索
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setEditUser(null);
              setShowCreate((v) => !v);
            }}
          >
            {showCreate ? "收起新建" : "＋ 新建用户"}
          </Button>
        </div>
      </div>

      {showCreate ? (
        <Card title="新建用户" status="live" stamp="支持设置角色与初始积分">
          <div className="grid gap-3 md:grid-cols-5">
            {(
              [
                ["username", "用户名 *", "3–20 位字母数字下划线"],
                ["nickname", "昵称", "显示名称"],
                ["password", "初始密码 *", "至少 6 位"],
              ] as [keyof typeof EMPTY_CREATE, string, string][]
            ).map(([key, label, ph]) => (
              <label key={key} className="flex flex-col gap-1 text-xs text-gray-500">
                {label}
                <input
                  value={String(createForm[key] ?? "")}
                  onChange={(e) => setCreateForm((p) => ({ ...p, [key]: e.target.value }))}
                  placeholder={ph}
                  className={inputCls}
                />
              </label>
            ))}
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              角色
              <select
                value={createForm.role}
                onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value }))}
                className={inputCls}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              初始积分
              <input
                value={createForm.initialPoints}
                onChange={(e) => setCreateForm((p) => ({ ...p, initialPoints: e.target.value.replace(/[^\d]/g, "") }))}
                className={inputCls}
              />
            </label>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setShowCreate(false)}>
              取消
            </Button>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void createUser()}>
              {busy ? "创建中…" : "确认创建"}
            </Button>
          </div>
        </Card>
      ) : null}

      {editUser ? (
        <Card title={`编辑用户 · ${editUser.username}`} status="live">
          <div className="grid gap-3 md:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              昵称
              <input value={editForm.nickname} onChange={(e) => setEditForm((p) => ({ ...p, nickname: e.target.value }))} className={inputCls} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              角色
              <select value={editForm.role} onChange={(e) => setEditForm((p) => ({ ...p, role: e.target.value }))} className={inputCls}>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              状态
              <select value={editForm.status} onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))} className={inputCls}>
                {USER_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {USER_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              重置密码（可选）
              <input value={editForm.password} onChange={(e) => setEditForm((p) => ({ ...p, password: e.target.value }))} placeholder="留空则不修改" className={inputCls} />
            </label>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditUser(null)}>
              取消
            </Button>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void saveEdit()}>
              {busy ? "保存中…" : "保存修改"}
            </Button>
          </div>
        </Card>
      ) : null}

      <Card title="用户列表" status="live" stamp={`第 ${page} / ${totalPages} 页`}>
        {listQ.isLoading ? (
          <div className="py-10 text-center text-xs text-gray-400">正在加载用户…</div>
        ) : listQ.isError ? (
          <div className="py-10 text-center text-xs text-red-500">用户列表读取失败</div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1120px] text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-400">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">用户名 / 昵称</th>
                    <th className="py-2 pr-3">角色</th>
                    <th className="py-2 pr-3">积分</th>
                    <th className="py-2 pr-3">实名</th>
                    <th className="py-2 pr-3">状态</th>
                    <th className="py-2 pr-3">注册时间</th>
                    <th className="py-2 pr-3">最近登录 IP</th>
                    <th className="sticky right-0 z-10 w-[148px] bg-white py-2 pl-2 text-right shadow-[-10px_0_12px_-8px_rgba(15,23,42,0.16)]">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const kyc = (u.kycStatus ?? "unverified") as KycStatus;
                    const kycLabel = KYC_STATUS_TEXT[kyc] ?? "—";
                    return (
                      <tr key={u.id} className="border-b border-gray-100 align-middle text-gray-600">
                        <td className="py-2 pr-3 font-mono">{u.id}</td>
                        <td className="py-2 pr-3">
                          <div className="flex items-center gap-2">
                            <BrandAvatar size={26} />
                            <div className="min-w-0">
                              <div className="font-medium text-gray-800">{u.username}</div>
                              <div className="text-[10px] text-gray-400">
                                {u.nickname}
                                {u.phone ? ` · ${u.phone}` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 pr-3">
                          <Badge tone={ROLE_TONE[u.role] ?? "mute"}>{labelOf(ROLE_LABEL, u.role)}</Badge>
                        </td>
                        <td className="num py-2 pr-3 text-gray-800">{fmtInt(u.balance ?? 0)}</td>
                        <td className="py-2 pr-3">
                          <Badge tone={kyc === "verified" ? "success" : kyc === "pending" ? "warning" : kyc === "rejected" ? "danger" : "mute"}>
                            {kycLabel}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          <Badge tone={STATUS_TONE[u.status] ?? "mute"}>{labelOf(USER_STATUS_LABEL, u.status)}</Badge>
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 text-[11px] text-gray-400">{fmtTime(u.createdAt)}</td>
                        <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-gray-600">
                          <span>{u.lastIp || "—"}</span>
                          {u.lastIp ? (
                            <button
                              type="button"
                              onClick={() => void copyIp(u)}
                              className="ml-2 rounded border border-gray-200 px-1.5 py-0.5 text-[10px] text-gray-400 hover:border-[#1a6fb4] hover:text-[#1a6fb4]"
                            >
                              {copiedIp === u.id ? "已复制" : "复制"}
                            </button>
                          ) : null}
                        </td>
                        <td className="sticky right-0 z-10 bg-white py-2 pl-2 align-top shadow-[-10px_0_12px_-8px_rgba(15,23,42,0.16)]">
                          <div className="ml-auto flex w-[148px] flex-wrap justify-end gap-1">
                            <button type="button" className="rounded bg-gray-100 px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-200" onClick={() => setDetailId(u.id)}>
                              详情
                            </button>
                            <button type="button" className="rounded bg-blue-50 px-2 py-1 text-[11px] text-blue-600 hover:bg-blue-100" onClick={() => openEdit(u)}>
                              编辑
                            </button>
                            <button
                              type="button"
                              className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700 hover:bg-amber-100"
                              onClick={() => void quickAction(u, "reset-password")}
                            >
                              重置密码
                            </button>
                            {u.status === "active" ? (
                              <button type="button" className="rounded bg-red-50 px-2 py-1 text-[11px] text-red-600 hover:bg-red-100" onClick={() => void quickAction(u, "ban")}>
                                禁用
                              </button>
                            ) : (
                              <button type="button" className="rounded bg-green-50 px-2 py-1 text-[11px] text-green-600 hover:bg-green-100" onClick={() => void quickAction(u, "unban")}>
                                启用
                              </button>
                            )}
                            {confirmDelete === u.id ? (
                              <>
                                <button type="button" className="rounded bg-red-600 px-2 py-1 text-[11px] text-white" onClick={() => void deleteUser(u)}>
                                  确认删除
                                </button>
                                <button type="button" className="rounded bg-gray-100 px-2 py-1 text-[11px] text-gray-600" onClick={() => setConfirmDelete(null)}>
                                  取消
                                </button>
                              </>
                            ) : (
                              <button type="button" className="rounded bg-gray-100 px-2 py-1 text-[11px] text-gray-500 hover:bg-red-50 hover:text-red-600" onClick={() => setConfirmDelete(u.id)}>
                                删除
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {users.length === 0 && <div className="py-10 text-center text-xs text-gray-400">暂无匹配用户</div>}
            </div>

            <div className="space-y-2 md:hidden">
              {users.map((u) => {
                const kyc = (u.kycStatus ?? "unverified") as KycStatus;
                const kycLabel = KYC_STATUS_TEXT[kyc] ?? "—";
                return (
                  <div key={`m-${u.id}`} className="rounded-lg border border-gray-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-gray-800">
                          {u.username} <span className="font-normal text-gray-400">· {u.nickname}</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-gray-400">
                          #{u.id} · {u.phone || "无手机号"}
                        </div>
                      </div>
                      <Badge tone={STATUS_TONE[u.status] ?? "mute"}>{labelOf(USER_STATUS_LABEL, u.status)}</Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={ROLE_TONE[u.role] ?? "mute"}>{labelOf(ROLE_LABEL, u.role)}</Badge>
                      <Badge tone={kyc === "verified" ? "success" : kyc === "pending" ? "warning" : kyc === "rejected" ? "danger" : "mute"}>
                        {kycLabel}
                      </Badge>
                      <span className="ml-auto num text-xs font-semibold text-gray-800">{fmtInt(u.balance ?? 0)} 积分</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 rounded bg-gray-50 px-2 py-1.5 text-[11px] text-gray-600">
                      <span className="min-w-0 truncate font-mono">最近登录 IP：{u.lastIp || "—"}</span>
                      {u.lastIp ? (
                        <button
                          type="button"
                          onClick={() => void copyIp(u)}
                          className="flex-none rounded border border-gray-200 bg-white px-2 py-0.5 text-[10px] text-gray-500"
                        >
                          {copiedIp === u.id ? "已复制" : "复制 IP"}
                        </button>
                      ) : null}
                    </div>
                    <div className="mt-1.5 text-[10px] text-gray-400">注册：{fmtTime(u.createdAt)}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button type="button" className="rounded bg-gray-100 px-2 py-1 text-[11px] text-gray-600" onClick={() => setDetailId(u.id)}>
                        详情
                      </button>
                      <button type="button" className="rounded bg-blue-50 px-2 py-1 text-[11px] text-blue-600" onClick={() => openEdit(u)}>
                        编辑
                      </button>
                      <button
                        type="button"
                        className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700"
                        onClick={() => void quickAction(u, "reset-password")}
                      >
                        重置密码
                      </button>
                      {u.status === "active" ? (
                        <button type="button" className="rounded bg-red-50 px-2 py-1 text-[11px] text-red-600" onClick={() => void quickAction(u, "ban")}>
                          禁用
                        </button>
                      ) : (
                        <button type="button" className="rounded bg-green-50 px-2 py-1 text-[11px] text-green-600" onClick={() => void quickAction(u, "unban")}>
                          启用
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {users.length === 0 && <div className="py-6 text-center text-xs text-gray-400">暂无匹配用户</div>}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-gray-400">
              <span>
                第 {page} / {totalPages} 页 · 共 {total} 条
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  上一页
                </Button>
                <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                  下一页
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {detailId ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setDetailId(null)}>
          <div className="h-full w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-800">用户详情 #{detailId}</h2>
              <button type="button" className="rounded border border-gray-200 px-3 py-1 text-xs text-gray-500" onClick={() => setDetailId(null)}>
                关闭
              </button>
            </div>
            {detailQ.isLoading ? (
              <div className="py-10 text-center text-xs text-gray-400">读取用户详情…</div>
            ) : detailQ.isError || !detailQ.data?.data ? (
              <div className="py-10 text-center text-xs text-red-500">{detailQ.data?.message ?? "读取失败"}</div>
            ) : (
              (() => {
                const d = detailQ.data.data!;
                const u = d.user;
                const kyc = normalizeKycStatus({ kycStatus: u.kycStatus, realName: u.realName, idCard: u.idCard });
                return (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-2 gap-3 rounded-lg border border-gray-200 p-4">
                      <div><span className="text-gray-400">用户名：</span><span className="font-medium text-gray-800">{u.username}</span></div>
                      <div><span className="text-gray-400">昵称：</span>{u.nickname}</div>
                      <div><span className="text-gray-400">角色：</span>{labelOf(ROLE_LABEL, u.role)}</div>
                      <div><span className="text-gray-400">状态：</span>{labelOf(USER_STATUS_LABEL, u.status)}</div>
                      <div><span className="text-gray-400">手机：</span>{u.phone || "—"}</div>
                      <div><span className="text-gray-400">积分余额：</span>{fmtInt(u.balance ?? 0)}</div>
                      <div><span className="text-gray-400">实名状态：</span>{KYC_STATUS_TEXT[kyc as KycStatus]} · {u.realName || "—"} {u.idCard ? `/ ${maskIdCard(u.idCard)}` : ""}</div>
                      <div><span className="text-gray-400">注册时间：</span>{fmtTime(u.createdAt)}</div>
                      <div><span className="text-gray-400">最近登录时间：</span>{fmtTime(u.lastLoginAt)}</div>
                      <div><span className="text-gray-400">最近登录 IP：</span><span className="font-mono">{u.lastIp || "—"}</span></div>
                      {u.kycReviewNote ? <div className="col-span-2"><span className="text-gray-400">实名备注：</span>{u.kycReviewNote}</div> : null}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-gray-200 p-3">
                        <div className="mb-2 font-semibold text-gray-700">板块竞标统计</div>
                        <div className="space-y-1 text-gray-600">
                          <div>参与笔数：{d.stats.sector.total} / 已结算 {d.stats.sector.settled}</div>
                          <div>命中：{d.stats.sector.won} 笔</div>
                          <div>累计份额：{fmtInt(d.stats.sector.staked)}</div>
                          <div>累计激励：{fmtInt(d.stats.sector.payout)}</div>
                        </div>
                      </div>
                      <div className="rounded-lg border border-gray-200 p-3">
                        <div className="mb-2 font-semibold text-gray-700">节能托管持仓</div>
                        <div className="space-y-1 text-gray-600">
                          <div>记录数：{d.stats.hosting.total}</div>
                          <div>持有中：{d.stats.hosting.active}</div>
                          <div>在持本金：{fmtInt(d.stats.hosting.principal)}</div>
                        </div>
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 font-semibold text-gray-700">最近竞标记录</div>
                      {d.recentSectorBets.length === 0 ? (
                        <div className="text-gray-400">暂无记录</div>
                      ) : (
                        <div className="overflow-x-auto">
                        <table className="w-full min-w-[440px] text-left">
                          <thead className="text-gray-400"><tr><th className="py-1">期号</th><th>板块</th><th>份额</th><th>状态</th><th>激励</th></tr></thead>
                          <tbody>
                            {d.recentSectorBets.slice(0, 10).map((b) => (
                              <tr key={b.id} className="border-t border-gray-100">
                                <td className="py-1 font-mono">{b.roundCode}</td>
                                <td>{b.sectorKey}</td>
                                <td>{fmtInt(b.stake)}</td>
                                <td>{b.status === "won" ? "中标" : b.status === "lost" ? "未中标" : "待公布"}</td>
                                <td>{fmtInt(b.payout)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="mb-2 font-semibold text-gray-700">最近登录会话</div>
                      {d.loginSessions.length === 0 ? (
                        <div className="text-gray-400">暂无登录会话</div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[520px] text-left">
                            <thead className="text-gray-400">
                              <tr>
                                <th className="py-1">登录时间</th>
                                <th>IP 地址</th>
                                <th>设备</th>
                                <th>状态</th>
                              </tr>
                            </thead>
                            <tbody>
                              {d.loginSessions.map((s) => {
                                const expired = new Date(s.expiresAt).getTime() <= Date.now();
                                const state = s.revokedAt ? "已退出" : expired ? "已过期" : "有效";
                                return (
                                  <tr key={s.id} className="border-t border-gray-100">
                                    <td className="py-1 whitespace-nowrap">{fmtTime(s.createdAt)}</td>
                                    <td className="py-1 font-mono text-[11px]">{s.ip || "—"}</td>
                                    <td className="max-w-[220px] truncate py-1 text-[11px] text-gray-500" title={s.userAgent ?? ""}>
                                      {s.userAgent || "—"}
                                    </td>
                                    <td className="py-1 whitespace-nowrap">
                                      <Badge tone={state === "有效" ? "success" : "mute"}>{state}</Badge>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="mb-2 font-semibold text-gray-700">积分流水（最近 10 条）</div>
                      {d.recentLedger.length === 0 ? (
                        <div className="text-gray-400">暂无流水</div>
                      ) : (
                        <div className="overflow-x-auto">
                        <table className="w-full min-w-[440px] text-left">
                          <thead className="text-gray-400"><tr><th className="py-1">时间</th><th>类型</th><th>变动</th><th>余额</th></tr></thead>
                          <tbody>
                            {d.recentLedger.slice(0, 10).map((l) => (
                              <tr key={l.id} className="border-t border-gray-100">
                                <td className="py-1">{fmtTime(l.createdAt)}</td>
                                <td>{labelOf(LEDGER_TYPE_LABEL, l.type)}</td>
                                <td className={l.amount >= 0 ? "text-red-500" : "text-emerald-600"}>{l.amount >= 0 ? "+" : ""}{fmtInt(l.amount)}</td>
                                <td>{typeof l.balanceAfter === "number" ? fmtInt(l.balanceAfter) : "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
