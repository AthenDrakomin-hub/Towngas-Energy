"use client";

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import { Meter, Note, Panel, Pill, SectionHeading } from "./shared";
import { HOSTING_STATUS_LABEL, RISK_LABEL, hostingStatusTone, riskTone } from "./labels";
import { ProjectCover } from "./ProjectCover";
import { IntelImpactBadge } from "./IntelImpact";
import { HostingSimulator } from "./HostingSimulator";
import type { HostingCard, HostingDetailProduct } from "./types";

const FILTERS = [
  { key: "all", label: "全部" },
  { key: "funding", label: "募集中" },
  { key: "running", label: "运行中" },
  { key: "matured", label: "已到期" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

/**
 * 节能托管（EMC）项目区
 *
 * 一张卡回答五个问题：目标节能率（要做到多少）、投资人分成（省下的钱怎么分）、
 * 托管期限（锁多久）、募集进度（还差多少）、预计年化（满额达成的理论上限）。
 * 收益只来自真实节约电费，所以卡上不出现「保本保息 / 固定利息」这类说法。
 */
export function HostingList({
  hosting,
  catalogProducts,
}: {
  hosting: HostingCard[];
  catalogProducts?: HostingCard[];
}) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);

  const detailProducts: HostingDetailProduct[] = (catalogProducts ?? hosting).map((p) => ({
    ...p,
    baselineKwhMonth: 100_000,
    unitPriceFen: 60,
    targetRateBp: Math.round((p.targetRatePct * 100)),
    investorShareBp: Math.round((p.investorSharePct * 100)),
    hddRef: 0,
    cddRef: 0,
    alpha: 0.55,
    beta: 0.35,
    startAt: null,
    endAt: null,
    createdAt: new Date().toISOString(),
  }));

  const toggleCode = (code: string) => {
    setSelectedCodes((prev) => {
      if (prev.includes(code)) return prev.filter((c) => c !== code);
      if (prev.length >= 3) return prev;
      return [...prev, code];
    });
  };


  const rows = filter === "all" ? hosting : hosting.filter((item) => item.status === filter);
  const funding = hosting.filter((item) => item.status === "funding").length;

  return (
    <div className="space-y-4">
      {/* 区域氛围：园区航拍森林（压暗后只做背景，不承载信息） */}
      <div className="relative overflow-hidden rounded-[16px] border border-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/invest/banner-hosting.jpg"
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/20" />
        <div className="relative px-5 py-6 sm:px-7 sm:py-7">
          <div className="flex items-center gap-2 text-[10px] font-medium tracking-[0.16em] text-white/55">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
            园区节能托管 · 合同能源管理（EMC）
          </div>
          <h2 className="mt-2.5 text-lg font-semibold text-white sm:text-xl">认购节能收益权，按真实节约分成</h2>
          <p className="mt-1.5 max-w-2xl text-[11px] leading-relaxed text-white/65">
            能耗基准线经 HDD/CDD 回归修正后与实际用电比对：节约电费 × 投资人分成 × 节能考核系数 = 当期分成，
            本金在托管期满后全额返还，不承诺固定利息。
          </p>
          <div className="num mt-3 rounded border border-white/15 bg-white/5 px-3 py-2 text-[10px] leading-relaxed text-white/60">
            收益上限 = 目标节能率 × 投资人分成 × 12 / 托管期限（按满额达成且考核达标推算）。
            考核分三档：达标 100% / 接近 80% / 未达标 50%。
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading title="托管项目" hint="按月度节能考核结算分成，项目状态由募集进度与运行周期决定。" />
        <div className="flex flex-wrap items-center gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={clsx(
                "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                filter === item.key
                  ? "border-primary bg-primary/[0.06] text-primary-dark"
                  : "border-line text-text-3 hover:border-primary/40 hover:text-text-1",
              )}
            >
              {item.label}
              {item.key === "funding" && funding > 0 ? <span className="num ml-1 text-[10px] text-text-3">{funding}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <div className="py-10 text-center text-[11px] text-text-3">
            {hosting.length === 0 ? "暂无托管项目，运营上线后这里会出现认购入口" : "该状态下没有项目"}
          </div>
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((item) => {
            const progressPct = item.progressBp / 100;
            return (
              <Link
                key={item.id}
                href={`/invest/hosting/${item.code}`}
                className="group flex flex-col overflow-hidden rounded-[14px] border border-line bg-bg-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-shadow hover:shadow-[0_4px_14px_rgba(16,24,40,0.07)]"
              >
                {/* 16:9 封面：工程示意图（非实景照片） */}
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-bg-3">
                  <ProjectCover
                    code={item.code}
                    name={item.name}
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/5 to-transparent" />
                  <div className="absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1">
                    <Pill tone={hostingStatusTone(item.status)}>{HOSTING_STATUS_LABEL[item.status] ?? item.status}</Pill>
                    <Pill tone={riskTone(item.riskLevel)}>{RISK_LABEL[item.riskLevel] ?? item.riskLevel}</Pill>
                  </div>
                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between">
                    <span className="num text-[10px] font-medium text-white/80">{item.code}</span>
                    <span className="text-[9px] text-white/60">工程示意图 · 非实景</span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <h3 className="truncate text-[13px] font-semibold text-text-1">
                    {item.name}
                    <IntelImpactBadge hostingCode={item.code} className="ml-1.5 inline-flex" />
                  </h3>
                  <div className="mt-0.5 truncate text-[10px] text-text-3">{item.siteName}</div>
                  <p className="mt-2 line-clamp-2 min-h-[28px] text-[11px] leading-relaxed text-text-3">
                    {item.tagline || "园区节能改造项目，按真实节约电费分成。"}
                  </p>

                  <dl className="mt-3 grid grid-cols-3 gap-2 border-y border-line py-2.5">
                    <div>
                      <dt className="text-[10px] text-text-3">目标节能率</dt>
                      <dd className="num mt-0.5 text-[13px] font-semibold text-primary-dark">
                        {item.targetRatePct.toFixed(1)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-text-3">投资人分成</dt>
                      <dd className="num mt-0.5 text-[13px] font-semibold text-text-1">
                        {item.investorSharePct.toFixed(0)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-text-3">托管期限</dt>
                      <dd className="num mt-0.5 text-[13px] font-semibold text-text-1">
                        {item.termDays}
                        <span className="ml-0.5 text-[10px] font-normal text-text-3">天</span>
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between text-[10px] text-text-3">
                      <span>
                        {COPY.hosting.progress}
                        <span className="num ml-1 text-text-2">{progressPct.toFixed(0)}%</span>
                      </span>
                      <span className="num">
                        {fmtInt(item.raised)} / {fmtInt(item.totalQuota)}
                      </span>
                    </div>
                    <Meter pct={progressPct} tone={progressPct >= 100 ? "mute" : "green"} height={5} />
                    <div className="num mt-1 flex items-center justify-between text-[10px] text-text-3">
                      <span>剩余 {fmtInt(item.remaining)}</span>
                      <span>起投 {fmtInt(item.minAmount)}</span>
                    </div>
                  </div>

                  <footer className="mt-auto flex items-end justify-between gap-2 pt-3">
                    <div>
                      <div className="text-[10px] text-text-3">预计年化（满额达成口径）</div>
                      <div className="num mt-0.5 text-[15px] font-semibold text-text-1">
                        {item.estimatedAnnualPct.toFixed(2)}
                        <span className="ml-0.5 text-[10px] font-normal text-text-3">%</span>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-primary transition-transform group-hover:translate-x-0.5">
                      查看项目 →
                    </span>
                  </footer>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <Note>
        预计年化 = 目标节能率 × 投资人分成 × 12 / 托管期限，是按「满额达成且节能考核达标」推算的理论上限，
        不含 80% / 50% 计提折扣，也不构成收益承诺。{COPY.platform.disclaimer}
      </Note>

      {detailProducts.length >= 2 ? (
        <HostingSimulator
          products={detailProducts}
          currentProduct={detailProducts[0]}
          amount={0}
          onAmountChange={() => {}}
          selectedCodes={selectedCodes}
          onToggleCode={toggleCode}
        />
      ) : null}
    </div>
  );
}
