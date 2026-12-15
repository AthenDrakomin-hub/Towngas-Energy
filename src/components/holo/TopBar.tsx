"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import s from "./holo.module.css";
import { fmtInt } from "@/lib/format";
import type { Me } from "@/components/Shell";
import type { HoloNavKey } from "./store";

type NavItem = { key: HoloNavKey | "world"; label: string; href?: string };

const NAV_ITEMS: NavItem[] = [
  { key: "overview", label: "投资总览" },
  { key: "sector", label: "板块竞标", href: "/invest" },
  { key: "hosting", label: "节能托管", href: "/invest?tab=hosting" },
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

export function TopBar({
  me,
  authLoading,
  energyOk,
  intelSource,
  activeNav,
  onNav,
}: {
  me: Me | null;
  authLoading: boolean;
  energyOk: boolean;
  intelSource: "live" | "mixed" | "static";
  activeNav: HoloNavKey;
  onNav: (nav: HoloNavKey) => void;
}) {
  const clock = useClock();
  const loggedIn = Boolean(me);
  const intelOnline = intelSource !== "static";

  return (
    <header className={s.topbar}>
      <Link href="/" className={s.brand} aria-label="港华智慧能源 首页">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/tse/logo-white.png" alt="港华智慧能源" className={s.logo} />
        <span className={s.brandDivider} aria-hidden />
        <span className={s.brandText}>
          <span className={s.brandTitle}>港华智慧能源 · 全球能源投资全息舱</span>
          <span className={s.brandSub}>TOWNGAS SMART ENERGY · GLOBAL ENERGY INVESTMENT HOLO-DECK</span>
        </span>
      </Link>

      <nav className={s.topNav} aria-label="全息舱导航">
        {NAV_ITEMS.map((item) => {
          if (item.href) {
            return (
              <Link key={item.key} href={item.href} className={s.topNavLink}>
                {item.label}
              </Link>
            );
          }
          const key = item.key as HoloNavKey;
          const active = activeNav === key && (key !== "overview" || activeNav === "overview");
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onNav(key)}
              className={`${s.topNavLink} ${active ? s.topNavLinkActive : ""}`}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className={s.topMeta}>
        <span className={s.statusItem} title={energyOk ? "ES-77 采集数据在线" : "ES-77 数据等待接入"}>
          <i className={`${s.statusDot} ${energyOk ? s.dotGreen : s.dotAmber}`} aria-hidden />
          <span className={s.statusText}>ES-77 {energyOk ? "在线" : "待连"}</span>
        </span>
        <span className={s.statusItem} title={intelOnline ? "全球情报服务在线" : "全球情报使用静态兜底"}>
          <i className={`${s.statusDot} ${intelOnline ? s.dotCyan : s.dotAmber}`} aria-hidden />
          <span className={s.statusText}>WORLD INTEL · {intelOnline ? "运营情报" : "静态兜底"}</span>
        </span>
        <span className={`${s.clock} ${s.statusText}`}>{clock}</span>

        {authLoading ? (
          <span className={s.accountSkeleton} aria-hidden />
        ) : loggedIn && me ? (
          <div className={s.account}>
            <span className={s.balanceChip}>
              <i className={s.coinDot} aria-hidden />
              <span className="num">{typeof me.balance === "number" ? fmtInt(me.balance) : "—"}</span>
              <span className={s.balanceUnit}>积分</span>
            </span>
            <Link href="/me" className={s.avatar} title={`${me.nickname} · 个人中心`}>
              {me.nickname?.[0]?.toUpperCase() || "港"}
            </Link>
          </div>
        ) : (
          <Link href="/login?next=%2Fsignal" className={s.loginBtn}>
            登录 / 注册
          </Link>
        )}
      </div>
    </header>
  );
}
