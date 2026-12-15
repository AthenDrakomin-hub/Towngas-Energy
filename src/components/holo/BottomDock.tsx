"use client";

import Link from "next/link";
import s from "./holo.module.css";
import { SHIFT_BP_BY_STRENGTH, type WorldIntelSignal } from "@/lib/world-intel";
import { sectorShort } from "./scene-data";
import { formatSignedBp } from "./ui";
import type { HoloNavKey } from "./store";

const DOCK_NAV: { key: HoloNavKey; label: string; href?: string }[] = [
  { key: "overview", label: "总览" },
  { key: "sector", label: "板块竞标", href: "/invest" },
  { key: "hosting", label: "节能托管", href: "/invest?tab=hosting" },
  { key: "portfolio", label: "我的持仓", href: "/me" },
];

export function BottomDock({
  activeNav,
  onNav,
  signals,
  source,
  generatedAt,
  updatedLabel,
}: {
  activeNav: HoloNavKey;
  onNav: (nav: HoloNavKey) => void;
  signals: WorldIntelSignal[];
  source: "live" | "mixed" | "static";
  generatedAt: string | null;
  updatedLabel: string;
}) {
  const impactful = signals.filter((sg) => sg.impact !== "flat" && sg.sectorKeys.length > 0).slice(0, 2);
  const items = impactful.map((sg) => {
    const bp = (sg.impact === "up" ? 1 : -1) * SHIFT_BP_BY_STRENGTH[sg.strength];
    const sectors = sg.sectorKeys.slice(0, 3).map(sectorShort).join(" / ");
    return `${sg.region} ${sg.title} → ${sectors} 参考修正 ${formatSignedBp(bp)}`;
  });
  const tickerText =
    items.length > 0 ? `情报 → 决策｜${items.join("　·　")}` : "情报 → 决策｜当前无显著情报影响";
  const prefix = source === "static" ? "【静态兜底】" : "";

  return (
    <footer className={s.bottomDock}>
      <nav className={s.dockNav} aria-label="快捷视图">
        {DOCK_NAV.map((item) =>
          item.href ? (
            <Link key={item.key} href={item.href} className={s.dockBtn}>
              {item.label}
            </Link>
          ) : (
            <button
              key={item.key}
              type="button"
              onClick={() => onNav(item.key)}
              className={`${s.dockBtn} ${activeNav === item.key ? s.dockBtnActive : ""}`}
              aria-current={activeNav === item.key ? "true" : undefined}
            >
              {item.label}
            </button>
          ),
        )}
        <Link href="/world" className={s.dockBtn}>
          全球情报
        </Link>
      </nav>

      <Link href="/world" className={s.ticker} aria-label="查看全部全球情报与决策映射">
        <span className={s.tickerDot} aria-hidden />
        <span className={s.tickerViewport}>
          <span className={s.tickerTrack}>
            <span>{prefix}{tickerText}</span>
            <span aria-hidden>{prefix}{tickerText}</span>
          </span>
        </span>
      </Link>

      <p className={s.dockDisclaimer}>
        情报建议值不构成收益承诺 · 结算以平台口径为准
        <span className={s.dockTime}>{generatedAt ? `更新 ${updatedLabel}` : "等待情报同步"}</span>
      </p>
    </footer>
  );
}
