"use client";

import Link from "next/link";
import clsx from "clsx";
import { COPY } from "@/lib/copy";

/**
 * 两种在线模式导览：把 docs/投资模式重构-v2.md 的「两层在线 + 追号已退役」落到 UI
 *
 * 放位置：主视觉与 Tab 之间。
 * 目的：让用户在切换 Tab 之前就知道「平台提供哪两种节奏、各自适合谁、收益口径是什么」。
 *
 * 设计原则：
 *  - 卡片只承载「节奏 + 风险特征 + 入口」，不承载操作；操作留在 Tab 内。
 *  - 「连续研判」已于 2026-12-14 全通道退役（/api/chase 全部 410），不再出现在导览里。
 *  - 卡片与 Tab 一一对应：板块竞标 → 「板块竞标」Tab，节能托管 → 「节能托管」Tab。
 */

type ModeCard = {
  key: "sector" | "hosting";
  title: string;
  cadence: string;
  summary: string;
  riskLine: string;
  href: string;
  hint: string;
};

const CARDS: ModeCard[] = [
  {
    key: "sector",
    title: "板块竞标",
    cadence: "5 分钟一期",
    summary: "从 10 个能源板块中选 5 个提交可调负荷能力，出清后中标板块按保证金 ×1.95 结算。",
    riskLine: "中标 ×1.95 · 未中标保证金没收",
    href: "/invest",
    hint: "适合对园区负荷有把握的运营方",
  },
  {
    key: "hosting",
    title: "节能托管",
    cadence: "月级",
    summary: "认购园区节能改造项目收益权，按真实节约电费 × 投资人分成 × KPI 系数月度计提，到期返还本金。",
    riskLine: "KPI 三档 100/80/50% · 不承诺保本保息",
    href: "/invest#hosting",
    hint: "适合长期持有、关注真实节能成效",
  },
];

export function ModeStrip() {
  return (
    <section aria-label="投资模式导览" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {CARDS.map((card) => (
        <Link
          key={card.key}
          href={card.href}
          className="rounded-[14px] border border-line bg-bg-1 p-3.5 transition-colors hover:border-primary/40 hover:bg-bg-2 sm:p-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-3.5 w-[3px] rounded-full bg-primary" aria-hidden />
              <span className="text-[12.5px] font-semibold text-text-1">{card.title}</span>
            </div>
            <span className="num rounded border border-line bg-bg-2 px-1.5 py-0.5 text-[10px] text-text-3">
              {card.cadence}
            </span>
          </div>
          <p className="mt-2 min-h-[38px] text-[11px] leading-relaxed text-text-3">{card.summary}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="num text-[10px] text-text-2">{card.riskLine}</span>
            <span className="text-[10px] text-text-3">{card.hint}</span>
          </div>
        </Link>
      ))}
      <p className="col-span-full text-[9px] text-text-4">
        {COPY.platform.disclaimer}
      </p>
    </section>
  );
}
