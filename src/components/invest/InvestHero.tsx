"use client";

import clsx from "clsx";
import { COPY } from "@/lib/copy";
import { deltaLabel, observedClock } from "./energy";
import type { EnergyIndex, HostingCard } from "./types";

/** 平台运营费率 → 激励发放比例（保留整数百分比） */
function payoutRatioOf(rakeRate: number): number {
  return Math.round((1 - Math.max(0, Math.min(1, rakeRate))) * 100);
}

/**
 * 首屏：深色 hero（灶具蓝火 = 港华的品牌实景）+ 一句话价值主张 + 三个关键指标
 *
 * 底图上压两层渐变：左侧近黑保证白字可读，底部再压一层让指标行落在地面，
 * 蓝火只作为「燃气 / 能源」的视觉锚点，不承载任何信息。
 */
export function InvestHero({
  index,
  countdown,
  phase,
  hosting,
  rakeRate,
}: {
  index: EnergyIndex | null;
  /** 距本期截止的 HH:mm */
  countdown: string;
  phase: string | null;
  hosting: HostingCard[];
  /** 平台运营费率（0.05），用于展示激励发放比例 */
  rakeRate: number;
}) {
  const open = phase === "betting";
  const funded = hosting.reduce((sum, item) => sum + item.raised, 0);
  const quota = hosting.reduce((sum, item) => sum + item.totalQuota, 0);
  const progress = quota > 0 ? Math.round((funded / quota) * 100) : 0;

  const deltaTone = index?.delta === null || index?.delta === undefined ? "text-white/60" : index.delta > 0 ? "text-[#7fe0a8]" : "text-white/80";

  return (
    <section className="relative isolate overflow-hidden rounded-[16px] border border-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/hero/blueflame.jpg"
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/92 via-black/72 to-black/25" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-transparent to-black/20" />

      <div className="px-5 py-7 sm:px-8 sm:py-9">
        <div className="flex items-center gap-2 text-[10px] font-medium tracking-[0.16em] text-white/55">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
          {COPY.platform.name} · {COPY.platform.product}
        </div>

        <h1 className="mt-3 max-w-2xl text-[22px] leading-snug font-semibold text-white sm:text-[28px]">
          {COPY.platform.tagline}
        </h1>
        <p className="mt-2 max-w-2xl text-[11px] leading-relaxed text-white/65 sm:text-[12px]">
          以综合能源指数（{COPY.entity.indexShort}）为标段依据：
          板块竞标模式——从 10 个能源板块中选 5 个提交可调负荷能力，中标按保证金 ×1.95 结算；
          节能托管模式——认购园区节能改造项目收益权，按真实节约电费月度计提分成，到期返还本金。
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/15 pt-4 sm:gap-6">
          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.06em] text-white/55">{COPY.entity.index}</div>
            <div className="num mt-1.5 text-xl font-semibold leading-none text-white sm:text-2xl">
              {index ? index.point.toFixed(1) : "--"}
              <span className="ml-1 text-[10px] font-normal text-white/45">{COPY.entity.indexUnit}</span>
            </div>
            <div className="mt-1.5 truncate text-[10px] text-white/45">
              {index ? `${observedClock(index.observedAt)} 采集` : "等待数据"}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.06em] text-white/55">较上一期</div>
            <div className={clsx("num mt-1.5 text-xl font-semibold leading-none sm:text-2xl", deltaTone)}>
              {index?.delta === null || index?.delta === undefined
                ? "--"
                : `${index.delta > 0 ? "+" : ""}${index.delta.toFixed(1)}`}
              <span className="ml-1 text-[10px] font-normal text-white/45">{COPY.entity.indexUnit}</span>
            </div>
            <div className="mt-1.5 truncate text-[10px] text-white/45">{deltaLabel(index?.delta ?? null)}</div>
          </div>

          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.06em] text-white/55">{open ? "距本期截止" : "本期状态"}</div>
            <div className="num mt-1.5 text-xl font-semibold leading-none text-white sm:text-2xl">
              {phase === null ? "--" : open ? countdown : "已截止"}
            </div>
            <div className="mt-1.5 truncate text-[10px] text-white/45">
              {hosting.length > 0 ? `节能托管 ${hosting.length} 个项目 · 募集 ${progress}%` : "节能托管筹备中"}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-white/45">
          <span>参与身份 · {COPY.role.user}</span>
          <span aria-hidden>·</span>
          <span>
            {COPY.action.payoutRatio} {payoutRatioOf(rakeRate)}%
          </span>
          <span aria-hidden>·</span>
          <span>数据源 · {COPY.entity.indexShort} 采集节点</span>
        </div>
      </div>
    </section>
  );
}
