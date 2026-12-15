"use client";

import Link from "next/link";
import s from "./holo.module.css";
import { type WorldIntelSignal } from "@/lib/world-intel";
import { sectorShort } from "./scene-data";
import type { HoloNavKey } from "./store";
import { HOLO_NAV, isDeckView } from "./nav";
import { AppIcon } from "@/components/AppIcon";

const DOCK_NAV = HOLO_NAV.map((item) => ({
  ...item,
  label: item.key === "overview" ? "总览" : item.label,
}));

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
    const sectors = sg.sectorKeys.slice(0, 3).map(sectorShort).join(" / ");
    return `${sg.region} ${sg.title} → ${sectors}`;
  });
  const tickerText =
    items.length > 0 ? `情报 → 决策｜${items.join("　·　")}` : "情报 → 决策｜当前无显著情报影响";
  const prefix = source === "static" ? "【静态兜底】" : "";

  return (
    <footer className={s.bottomDock}>
      <nav className={s.dockNav} aria-label="快捷视图">
        {DOCK_NAV.map((item) => {
          const active = activeNav === item.key;
          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => {
                if (isDeckView(item.key)) onNav(item.key as HoloNavKey);
              }}
              className={`${s.dockBtn} ${active ? s.dockBtnActive : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <AppIcon name={item.icon} size={14} />
              <span>{item.label}</span>
            </Link>
          );
        })}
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
        情报仅作背景参考，不构成投资建议或收益承诺 · 结算以平台规则为准
        <span className={s.dockTime}>{generatedAt ? `更新 ${updatedLabel}` : "等待情报同步"}</span>
      </p>
    </footer>
  );
}
