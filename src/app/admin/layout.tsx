"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import { useSession } from "@/components/Shell";
import { hasScope } from "@/lib/constants";
import { ROLE_LABEL, labelOf } from "@/lib/admin-labels";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { BrandAvatar } from "@/components/BrandAvatar";

const NAV: { href: string; label: string; scope: string; icon: IconName; exact?: boolean }[] = [
  { href: "/admin", label: "数据看板", scope: "dashboard", icon: "dashboard", exact: true },
  { href: "/admin/sector", label: "板块竞标控盘", scope: "rounds", icon: "target" },
  { href: "/admin/hosting", label: "项目管理", scope: "hosting", icon: "hosting" },
  { href: "/admin/kyc", label: "实名审核", scope: "users", icon: "kyc" },
  { href: "/admin/users", label: "用户管理", scope: "users", icon: "users" },
  { href: "/admin/support", label: "在线客服", scope: "support", icon: "mail" },
  { href: "/admin/points", label: "额度控制台", scope: "points", icon: "points" },
  { href: "/admin/payment-config", label: "充值通道", scope: "finance", icon: "payment" },
  { href: "/admin/announcements", label: "平台公告", scope: "content", icon: "bell" },
  { href: "/admin/sms-config", label: "短信配置", scope: "content", icon: "sms" },
  { href: "/admin/system-config", label: "系统配置", scope: "content", icon: "settings" },
  { href: "/admin/logs", label: "管理日志", scope: "logs", icon: "logs" },
  { href: "/admin/login-logs", label: "登录日志", scope: "logs", icon: "shield" },
  { href: "/admin/errors", label: "错误日志", scope: "logs", icon: "errors" },
];

const ADMIN_ROLES = ["admin", "super", "ops", "finance", "observer", "support"];

const PAGE_TITLES: Record<string, string> = {
  "/admin": "数据看板",
  "/admin/sector": "板块竞标控盘",
  "/admin/hosting": "节能托管项目管理",
  "/admin/kyc": "实名认证审核",
  "/admin/users": "用户管理",
  "/admin/support": "在线客服",
  "/admin/points": "额度控制台",
  "/admin/payment-config": "充值通道配置",
  "/admin/announcements": "平台公告",
  "/admin/sms-config": "短信配置",
  "/admin/system-config": "系统配置",
  "/admin/logs": "管理日志",
  "/admin/login-logs": "登录日志",
  "/admin/errors": "错误日志",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, isLoading } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const me = data?.data ?? null;
  const isLoggedIn = Boolean(me);
  const allowed = Boolean(me && ADMIN_ROLES.includes(me.role));
  const isAdminLogin = pathname === "/admin/login";

  useEffect(() => {
    if (isAdminLogin || isLoading) return;
    if (!isLoggedIn) {
      router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
    } else if (!allowed) {
      router.replace("/signal");
    }
  }, [isAdminLogin, isLoading, isLoggedIn, allowed, pathname, router]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  if (isAdminLogin) return <>{children}</>;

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
      {menuOpen ? (
        <button
          type="button"
          aria-label="关闭导航菜单"
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-gray-200 bg-white shadow-xl transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-56 lg:translate-x-0 lg:shadow-none",
          menuOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="管理后台导航"
      >
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1a6fb4] text-sm font-bold text-white">港</div>
            <div>
              <div className="text-sm font-semibold text-gray-800">管理控制台</div>
              <div className="text-[10px] text-gray-400">Towngas Energy Admin</div>
            </div>
          </div>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-600 lg:hidden"
            aria-label="关闭导航菜单"
            onClick={() => setMenuOpen(false)}
          >
            <AppIcon name="close" size={16} />
          </button>
        </div>
        <div className="flex items-center gap-2.5 border-b border-gray-100 px-4 py-3">
          <BrandAvatar size={34} />
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-gray-700">{me.nickname}</div>
            <div className="mt-0.5 text-[10px] text-gray-400">
              权限：{me.role === "super" || me.role === "admin" ? "全部" : labelOf(ROLE_LABEL, me.role)}
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto overscroll-contain p-2">
          {items.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={clsx(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                  active ? "bg-emerald-50 text-emerald-700" : "text-gray-600 hover:bg-gray-50",
                )}
              >
                <span className="flex h-5 w-5 items-center justify-center">
                  <AppIcon name={item.icon} size={15} />
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-gray-100 p-3">
          <Link
            href="/signal"
            onClick={() => setMenuOpen(false)}
            className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-center text-[11px] text-gray-400 hover:bg-gray-50 hover:text-gray-600"
          >
            <AppIcon name="arrowLeft" size={13} />
            返回客户端
          </Link>
          <button
            type="button"
            onClick={async () => {
              setMenuOpen(false);
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
              router.replace("/admin/login");
              router.refresh();
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-center text-[11px] text-gray-400 hover:bg-red-50 hover:text-red-600"
          >
            <AppIcon name="logout" size={13} />
            退出管理后台
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-gray-200 bg-white/95 px-3 backdrop-blur sm:px-5">
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-gray-400">
            <button
              type="button"
              className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 lg:hidden"
              aria-label="打开导航菜单"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <AppIcon name="menu" size={18} />
            </button>
            <Link href="/admin" className="hidden shrink-0 hover:text-gray-600 sm:inline">
              首页
            </Link>
            <span className="hidden sm:inline">/</span>
            <span className="truncate font-medium text-gray-700">{title}</span>
          </div>
          <div className="hidden shrink-0 items-center gap-2 text-[11px] text-gray-400 sm:flex">
            <span>CN-SZ-07 节点</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </div>
        </header>
        <main className="min-w-0 flex-1 p-3 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
