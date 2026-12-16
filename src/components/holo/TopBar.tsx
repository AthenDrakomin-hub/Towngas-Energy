"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import s from "./holo.module.css";
import { fmtInt } from "@/lib/format";
import type { Me } from "@/components/Shell";
import type { HoloNavKey } from "./store";
import { HOLO_NAV, isDeckView } from "./nav";
import { AppIcon } from "@/components/AppIcon";
import { BrandAvatar } from "@/components/BrandAvatar";
import { LanguageToggle } from "@/components/LanguageProvider";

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
      <Link href="/" className={s.brand} aria-label="港华能源 首页">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/tse/towngas-energy-white.png" alt="港华能源 Towngas Energy" className={s.logo} />
        <span className={s.brandDivider} aria-hidden />
        <span className={s.brandText}>
          <span className={s.brandTitle}>港华能源 · 零碳智慧园区能源运营平台</span>
          <span className={s.brandSub}>TOWNGAS ENERGY · ZERO-CARBON PARK OPERATIONS</span>
        </span>
      </Link>

      <nav className={s.topNav} aria-label="平台导航">
        {HOLO_NAV.map((item) => {
          const active = activeNav === item.key;
          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => {
                if (isDeckView(item.key)) onNav(item.key as HoloNavKey);
              }}
              className={`${s.topNavLink} ${active ? s.topNavLinkActive : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <AppIcon name={item.icon} size={14} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={s.topMeta}>
        <LanguageToggle theme="dark" />
        <Link href="/notices" className={s.statusItem} title="平台公告与系统通知">
          <AppIcon name="bell" size={12} />
          <span className={s.statusText}>平台公告</span>
        </Link>
        <span className={s.statusItem} title={energyOk ? "能源数据采集服务运行中" : "能源数据同步中"}>
          <i className={`${s.statusDot} ${energyOk ? s.dotGreen : s.dotAmber}`} aria-hidden />
          <span className={s.statusText}>能源数据 · {energyOk ? "在线" : "同步中"}</span>
        </span>
        <span className={s.statusItem} title={intelOnline ? "全球情报服务运行中" : "全球情报缓存数据"}>
          <i className={`${s.statusDot} ${intelOnline ? s.dotCyan : s.dotAmber}`} aria-hidden />
          <span className={s.statusText}>全球情报 · {intelOnline ? "实时" : "缓存"}</span>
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
              <BrandAvatar size={28} />
            </Link>
          </div>
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent(
              activeNav === "sector" || activeNav === "hosting" ? `/signal?view=${activeNav}` : "/signal",
            )}`}
            className={s.loginBtn}
          >
            <AppIcon name="user" size={13} />
            登录 / 注册
          </Link>
        )}
      </div>
    </header>
  );
}
