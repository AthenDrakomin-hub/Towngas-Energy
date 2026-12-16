"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSession } from "@/components/Shell";
import { AppIcon } from "@/components/AppIcon";
import { safeNextPath } from "@/lib/safe-next";

const ADMIN_ROLES = ["super", "admin", "ops", "finance", "observer", "support"];

function resolveAdminNext(raw: string | null): string {
  try {
    const next = safeNextPath(raw);
    if (next.startsWith("/admin") && !next.startsWith("/admin/login")) return next;
  } catch {
    /* ignore */
  }
  return "/admin";
}

export default function AdminLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, isLoading } = useSession();
  const me = data?.data ?? null;
  const isStaff = Boolean(me && ADMIN_ROLES.includes(me.role));

  const [nextPath, setNextPath] = useState("/admin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(resolveAdminNext(params.get("next")));
    try {
      const saved = window.localStorage.getItem("tse.admin.username") ?? window.localStorage.getItem("tse.login.username");
      if (saved) setUsername(saved);
    } catch {
      /* 忽略 */
    }
  }, []);

  useEffect(() => {
    if (isLoading || !isStaff) return;
    router.replace(nextPath);
  }, [isLoading, isStaff, nextPath, router]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const name = username.trim();
    if (!name || !password) {
      setMsg("请填写管理员账号与密码");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: name, password }),
      });
      const json = await res.json().catch(() => null);
      if (json && json.ok && json.data) {
        const role = String(json.data.role ?? "");
        if (!ADMIN_ROLES.includes(role)) {
          await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
          setMsg("此账号无管理后台权限");
          return;
        }
        try {
          window.localStorage.setItem("tse.admin.username", name);
        } catch {
          /* 忽略 */
        }
        queryClient.setQueryData(["session"], {
          ok: true,
          data: {
            id: json.data.id,
            nickname: json.data.nickname ?? name,
            role,
            username: json.data.username ?? name,
            balance: json.data.balance ?? 0,
          },
        });
        router.replace(nextPath);
        router.refresh();
        return;
      }
      setMsg(json?.message ?? "账号或密码错误");
    } catch {
      setMsg("网络异常，请检查连接后重试");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading || isStaff) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f7fb] text-sm text-slate-400">
        正在校验管理端会话…
      </div>
    );
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f4f7fb] px-4 py-10 sm:px-6"
      style={{
        backgroundImage:
          "radial-gradient(700px 380px at 12% 8%, rgba(26,111,180,0.12), transparent 65%), radial-gradient(620px 340px at 88% 96%, rgba(16,166,80,0.08), transparent 65%)",
      }}
    >
      <div className="relative w-full max-w-[440px]">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center" aria-label="港华能源官网">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/tse/towngas-energy-color.png" alt="港华能源 Towngas Energy" width={196} height={52} className="h-10 w-auto" />
          </Link>
          <span className="rounded-full border border-[#1a6fb4]/20 bg-white px-3 py-1 text-[11px] font-semibold tracking-wide text-[#1a6fb4]">
            管理后台
          </span>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_18px_50px_rgba(15,35,66,0.10)] sm:p-8">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#1a6fb4]">TOWNGAS ENERGY · ADMIN CONSOLE</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">管理后台登录</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">请使用授权管理员账号与密码登录，客户端用户请前往客户端入口。</p>

          <form className="mt-6 space-y-3" onSubmit={submit}>
            <label className="flex h-[54px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 transition-colors focus-within:border-[#1a6fb4] focus-within:bg-white">
              <span className="text-[#1a6fb4]">
                <AppIcon name="user" size={18} />
              </span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="请输入管理员账号"
                value={username}
                onChange={(e) => setUsername(e.target.value.slice(0, 64))}
                required
                maxLength={64}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
              />
            </label>

            <label className="flex h-[54px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 transition-colors focus-within:border-[#1a6fb4] focus-within:bg-white">
              <span className="text-[#1a6fb4]">
                <AppIcon name="shield" size={18} />
              </span>
              <input
                type={showPwd ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder="请输入登录密码"
                value={password}
                onChange={(e) => setPassword(e.target.value.slice(0, 128))}
                required
                maxLength={128}
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
              />
              <button
                type="button"
                aria-label={showPwd ? "隐藏密码" : "显示密码"}
                onClick={() => setShowPwd((v) => !v)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <AppIcon name={showPwd ? "eyeOff" : "eye"} size={17} />
              </button>
            </label>

            <button
              type="submit"
              disabled={busy || !username.trim() || !password}
              className="mt-1 flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1a6fb4] text-[15px] font-semibold text-white transition-colors hover:bg-[#155a94] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy ? "登录中…" : "登录管理后台"}
              <span aria-hidden="true">→</span>
            </button>

            <p className="min-h-[20px] pt-1 text-center text-[13px] text-red-500" role="alert" aria-live="polite">
              {msg ?? ""}
            </p>
          </form>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
            <Link href="/login" className="inline-flex items-center gap-1 hover:text-[#1a6fb4]">
              <AppIcon name="arrowLeft" size={12} />
              客户端登录入口
            </Link>
            <span className="inline-flex items-center gap-1">
              <AppIcon name="shield" size={12} />
              仅限授权管理人员使用
            </span>
          </div>
        </section>

        <p className="mt-5 text-center text-[11px] leading-5 text-slate-400">
          © 2026 港华能源投资有限公司 · Towngas Energy Admin
        </p>
      </div>
    </div>
  );
}
