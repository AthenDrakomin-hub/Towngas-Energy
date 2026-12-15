"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import clsx from "clsx";
import { useSession } from "@/components/Shell";
import { hasScope } from "@/lib/constants";

const NAV = [
  { href: "/admin", label: "数据看板", scope: "dashboard", icon: "📊", exact: true },
  { href: "/admin/sector", label: "10选5 控盘", scope: "rounds", icon: "🎲" },
  { href: "/admin/sector-history", label: "历史中标", scope: "rounds", icon: "📈" },
  { href: "/admin/hosting", label: "项目管理", scope: "hosting", icon: "🏗️" },
  { href: "/admin/kyc", label: "实名审核", scope: "users", icon: "🪪" },
  { href: "/admin/users", label: "用户管理", scope: "users", icon: "👥" },
  { href: "/admin/points", label: "积分控制台", scope: "points", icon: "💰" },
  { href: "/admin/payment-config", label: "充值通道", scope: "finance", icon: "🏦" },
  { href: "/admin/sms-config", label: "短信配置", scope: "content", icon: "📱" },
  { href: "/admin/system-config", label: "系统配置", scope: "content", icon: "⚙️" },
  { href: "/admin/logs", label: "管理日志", scope: "logs", icon: "📜" },
  { href: "/admin/errors", label: "错误日志", scope: "logs", icon: "🐛" },
];

const ADMIN_ROLES = ["admin", "super", "ops", "finance", "observer", "support"];

const PAGE_TITLES: Record<string, string> = {
  "/admin": "数据看板",
  "/admin/sector": "10选5 控盘",
  "/admin/sector-history": "历史中标与趋势",
  "/admin/hosting": "节能托管项目管理",
  "/admin/kyc": "实名认证审核",
  "/admin/users": "用户管理",
  "/admin/points": "积分控制台",
  "/admin/payment-config": "充值通道配置",
  "/admin/sms-config": "短信配置",
  "/admin/system-config": "系统配置",
  "/admin/logs": "管理日志",
  "/admin/errors": "错误日志",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, isLoading } = useSession();
  const me = data?.data ?? null;
  const isLoggedIn = Boolean(me);
  const allowed = Boolean(me && ADMIN_ROLES.includes(me.role));

  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (!allowed) {
      router.replace("/signal");
    }
  }, [isLoading, isLoggedIn, allowed, pathname, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-400">
        正在校验管理端权限…
      </div>
    );
  }
  if (!isLoggedIn || !allowed || !me) return null;

  const items = NAV.filter((item) => me.role === "super" || me.role === "admin" || hasScope(me.role, item.scope));
  const title = PAGE_TITLES[pathname] ?? "管理控制台";

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="flex w-56 shrink-0 flex-col border-r border-gray-200 bg-white">
        <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1a6fb4] text-sm font-bold text-white">港</div>
          <div>
            <div className="text-sm font-semibold text-gray-800">管理控制台</div>
            <div className="text-[10px] text-gray-400">Towngas Admin</div>
          </div>
        </div>
        <div className="border-b border-gray-100 px-4 py-3">
          <div className="text-xs font-medium text-gray-700">{me.nickname}</div>
          <div className="mt-0.5 text-[10px] text-gray-400">权限：{me.role === "super" || me.role === "admin" ? "全部" : me.role}</div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {items.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "bg-emerald-50 text-emerald-700" : "text-gray-600 hover:bg-gray-50",
                )}
              >
                <span>{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-gray-100 p-3">
          <Link href="/signal" className="block text-center text-[11px] text-gray-400 hover:text-gray-600">
            ← 返回全息舱
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-between border-b border-gray-200 bg-white px-5">
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <Link href="/admin" className="hover:text-gray-600">
              首页
            </Link>
            <span>/</span>
            <span className="font-medium text-gray-700">{title}</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-gray-400">
            <span>CN-SZ-07 节点</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </div>
        </header>
        <main className="min-w-0 flex-1 p-5">{children}</main>
      </div>
    </div>
  );
}
