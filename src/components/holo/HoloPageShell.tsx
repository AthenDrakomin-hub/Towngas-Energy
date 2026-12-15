"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";
import { useSession } from "@/components/Shell";
import { PLATFORM } from "@/lib/constants";
import { fmtInt } from "@/lib/format";

export type HoloPageKey = "signal" | "hosting" | "world" | "portfolio";

const NAV: { key: HoloPageKey | "sector"; label: string; href: string }[] = [
  { key: "signal", label: "投资总览", href: "/signal" },
  { key: "sector", label: "板块竞标", href: "/signal" },
  { key: "hosting", label: "节能托管", href: "/signal" },
  { key: "world", label: "全球情报", href: "/world" },
  { key: "portfolio", label: "我的持仓", href: "/me" },
];

function useClock(): string {
  const [text, setText] = useState("--:--:--");
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
      setText(`${date} ${time}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  return text;
}

/** 全息舱子页面外壳：深色全息背景 + 统一顶栏 / 移动端导航 / 页脚 */
export function HoloPageShell({
  active,
  children,
}: {
  active: HoloPageKey;
  children: ReactNode;
}) {
  const clock = useClock();
  const { data: session, isLoading: authLoading } = useSession();
  const me = session?.data ?? null;

  const isActive = (key: HoloPageKey | "sector") => key === active;

  return (
    <div className={`${holo.root} ${sub.subRoot}`}>
      <header className={`${holo.topbar} ${sub.topbar}`}>
        <Link href="/" className={holo.brand} aria-label="港华智慧能源 首页">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/tse/logo-white.png" alt="港华智慧能源" className={holo.logo} />
          <span className={holo.brandDivider} aria-hidden />
          <span className={holo.brandText}>
            <span className={`${holo.brandTitle} ${sub.brandTitle}`}>港华智慧能源 · 全息舱</span>
            <span className={`${holo.brandSub} ${sub.brandSub}`}>TOWNGAS SMART ENERGY · HOLO PLATFORM</span>
          </span>
        </Link>

        <nav className={`${holo.topNav} ${sub.topNav}`} aria-label="全息舱导航">
          {NAV.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`${holo.topNavLink} ${isActive(item.key) ? holo.topNavLinkActive : ""}`}
              aria-current={isActive(item.key) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={`${holo.topMeta} ${sub.topMeta}`}>
          <span className={holo.statusItem} title="全息舱服务运行中">
            <i className={`${holo.statusDot} ${holo.dotGreen}`} aria-hidden />
            <span className={holo.statusText}>全息舱在线</span>
          </span>
          <span className={`${holo.clock} ${holo.statusText} ${sub.hideSm}`}>{clock}</span>
          {authLoading ? (
            <span className={holo.accountSkeleton} aria-hidden />
          ) : me ? (
            <div className={holo.account}>
              <span className={holo.balanceChip}>
                <i className={holo.coinDot} aria-hidden />
                <span className="num">{typeof me.balance === "number" ? fmtInt(me.balance) : "—"}</span>
                <span className={holo.balanceUnit}>积分</span>
              </span>
              <Link href="/me" className={holo.avatar} title={`${me.nickname} · 我的持仓`}>
                {me.nickname?.[0]?.toUpperCase() || "港"}
              </Link>
            </div>
          ) : (
            <Link href={`/login?next=%2F${active === "world" ? "world" : active === "portfolio" ? "me" : "signal"}`} className={holo.loginBtn}>
              登录 / 注册
            </Link>
          )}
        </div>
      </header>

      <nav className={sub.mobileNav} aria-label="全息舱快捷导航">
        {NAV.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className={`${sub.mobileNavLink} ${isActive(item.key) ? sub.mobileNavLinkActive : ""}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <main className={sub.subMain}>{children}</main>

      <footer className={sub.subFooter}>
        <span>{PLATFORM.disclaimer}</span>
        <span>港华智慧能源 · 全球能源投资全息舱</span>
      </footer>
    </div>
  );
}
