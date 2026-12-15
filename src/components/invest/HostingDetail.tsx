"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Button } from "@/components/ui/form/Button";
import { useToast } from "@/components/ui/feedback/Toast";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import { EChart, type EChartsOption } from "@/components/EChart";
import { errorMessage, isUnauthorized } from "./api";
import { useHostingDetail, useOverview, useSubscribe } from "./hooks";
import {
  DataTable,
  DisclaimerLine,
  ErrorNote,
  LoginGate,
  LoadingNote,
  Meter,
  Note,
  Panel,
  Pill,
  SectionHeading,
  ShareInput,
} from "./shared";
import { InvestMasthead } from "./InvestMasthead";
import { IntelShiftNote } from "./IntelImpact";
import { useDecisionLog } from "./decision-log-context";
import { useIntel } from "./world-intel-context";
import {
  HOSTING_STATUS_LABEL,
  KPI_FACTOR_BP,
  KPI_LABEL,
  RISK_LABEL,
  SUB_STATUS_LABEL,
  fmtDate,
  hostingStatusTone,
  riskTone,
  tierTone,
} from "./labels";
import type { HostingPeriod } from "./types";

type KpiRow = { tier: string; rule: string };

const KPI_ROWS: KpiRow[] = [
  { tier: "met", rule: "实际节能率 ≥ 目标节能率，按 100% 计提" },
  { tier: "near", rule: "实际节能率 ≥ 目标节能率 × 80%，按 80% 计提" },
  { tier: "miss", rule: "实际节能率 < 目标节能率 × 80%，按 50% 计提" },
];

/**
 * 节能托管项目详情（/invest/hosting/[code]）
 *
 * 页面回答四个问题：项目在改什么、募集到哪一步、已经考核了几期、认购后钱怎么走。
 * 所有金额单位都是碳积分，所有分成只来自真实节约电费 —— 页面上不出现任何固定收益承诺。
 */
export function HostingDetail({ code }: { code: string }) {
  const { toast } = useToast();
  const detail = useHostingDetail(code);
  const overview = useOverview("5m", { live: false });
  const subscribe = useSubscribe();

  const [amount, setAmount] = useState(0);
  // 额度竞价模式下的溢价档位（0 / 2% / 5%），先到先得模式下恒为 0
  const [premiumBp, setPremiumBp] = useState(0);
  const [seededFor, setSeededFor] = useState<number | null>(null);
  // 情景压力测试：默认「100% 达标」，用户可切「≥80%」/「<80%」实时刷新现金流曲线
  const [kpiScenario, setKpiScenario] = useState<"met" | "near" | "miss">("met");
  const { log: logDecision } = useDecisionLog();
  const { signals } = useIntel();

  // 溢价成本：floor(份额 × premiumBp / 10000)，实时算
  const premiumCost = useMemo(
    () => Math.floor((amount * premiumBp) / 10_000),
    [amount, premiumBp],
  );

  const product = detail.data?.product ?? null;
  // 项目加载完成后把份额默认填成起投额（换项目时重置）
  if (product && product.id !== seededFor) {
    setSeededFor(product.id);
    setAmount(product.minAmount);
  }

  // ── 现金流 / 阶梯图（全部客户端计算，口径与后端 splitPeriodSaving / allocateByShare 一致）──

  // 我的份额比例：认购份额 / (当前已募集 + 本次认购)，避免 raised=0 时除零
  const myRatio = (() => {
    const total = (product?.raised ?? 0) + amount;
    return total > 0 ? amount / total : 1;
  })();

  // 指定 actualKwh 与 KPI 系数下的投资人池分成（碳积分）
  function monthlyPoolAt(actualKwh: number, factorBp: number): number {
    if (!product) return 0;
    const savingKwh = Math.max(0, product.baselineKwhMonth - actualKwh);
    const savingAmount = Math.floor(savingKwh * product.unitPriceFen);
    const grossInvestor = Math.floor((savingAmount * Math.min(10_000, Math.max(0, product.investorShareBp))) / 10_000);
    return Math.floor((grossInvestor * factorBp) / 10_000);
  }

  // 各情景单月我的分成（碳积分）
  function myMonthly(scenario: "met" | "near" | "miss"): number {
    if (!product) return 0;
    const targetActual = Math.floor(product.baselineKwhMonth * (1 - product.targetRateBp / 10_000));
    let scenarioActual: number;
    if (scenario === "met") scenarioActual = targetActual;
    else if (scenario === "near") {
      // 实际节能率 = 目标 × 80%
      const savingKwh = Math.floor((product.baselineKwhMonth * (product.targetRateBp / 10_000) * 0.8));
      scenarioActual = Math.max(0, product.baselineKwhMonth - savingKwh);
    } else {
      // 实际节能率 = 目标 × 50%（低于 80% 阈值，落入未达标档）
      const savingKwh = Math.floor((product.baselineKwhMonth * (product.targetRateBp / 10_000) * 0.5));
      scenarioActual = Math.max(0, product.baselineKwhMonth - savingKwh);
    }
    const factorBp = KPI_FACTOR_BP[scenario] ?? 10_000;
    const pool = monthlyPoolAt(scenarioActual, factorBp);
    return Math.floor(pool * myRatio);
  }

  // 现金流曲线（折线图）：x=0..termDays（按月 tick），y=累计我的分成
  // 主曲线 = 当前情景累计；灰色曲线 = 未达标情景累计（不画本金，直观表达「未达标收益打折」）
  const cashflowOption = useMemo<EChartsOption | null>(() => {
    if (!product || amount <= 0) return null;
    const termDays = product.termDays;
    const months = Math.max(1, Math.round(termDays / 30));

    const buildCurve = (scenario: "met" | "near" | "miss") => {
      const perMonth = myMonthly(scenario);
      const points: [number, number][] = [];
      for (let m = 0; m <= months; m++) {
        points.push([Math.round((m / months) * termDays), m * perMonth]);
      }
      return points;
    };

    const mainCurve = buildCurve(kpiScenario);
    const missCurve = buildCurve("miss");

    return {
      grid: { left: 46, right: 16, top: 30, bottom: 28, containLabel: false },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line" },
        formatter: (params: unknown) => {
          const arr = params as Array<{ marker?: string; seriesName: string; value: [number, number] }>;
          if (!Array.isArray(arr) || arr.length === 0) return "";
          const day = arr[0]?.value[0] ?? 0;
          const lines = arr
            .filter((p) => p.seriesName !== "本金返还（到期）")
            .map((p) => `${p.marker ?? ""}${p.seriesName}：${fmtInt(p.value[1])} 积分`);
          const principal = arr.find((p) => p.seriesName === "本金返还（到期）");
          if (principal && principal.value[1] > 0) lines.push(`${principal.marker ?? ""}本金返还：${fmtInt(principal.value[1])} 积分`);
          return `第 ${day} 天<br/>` + lines.join("<br/>");
        },
      },
      legend: {
        show: true,
        bottom: 0,
        left: "center",
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { fontSize: 10, color: "var(--color-text-3, #9ca3af)" },
      },
      xAxis: {
        type: "value",
        min: 0,
        max: termDays,
        name: "天",
        nameTextStyle: { fontSize: 9, color: "var(--color-text-4, #d1d5db)" },
        axisLine: { lineStyle: { color: "var(--color-line, #e5e7eb)" } },
        axisLabel: { color: "var(--color-text-4, #9ca3af)", fontSize: 9, fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "var(--color-line, #f3f4f6)" } },
      },
      yAxis: {
        type: "value",
        name: "累计积分",
        nameTextStyle: { fontSize: 9, color: "var(--color-text-4, #d1d5db)" },
        axisLine: { show: false },
        axisLabel: { color: "var(--color-text-4, #9ca3af)", fontSize: 9, fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "var(--color-line, #f3f4f6)" } },
      },
      series: [
        {
          name: `预期累计分成（${KPI_LABEL[kpiScenario] ?? kpiScenario}）`,
          type: "line",
          smooth: true,
          symbolSize: 4,
          lineStyle: { width: 2, color: "var(--color-success, #22C55E)" },
          itemStyle: { color: "var(--color-success, #22C55E)" },
          areaStyle: { opacity: 0.08, color: "var(--color-success, #22C55E)" },
          data: mainCurve,
        },
        {
          name: "本金返还（到期）",
          type: "line",
          step: "end",
          symbol: "none",
          lineStyle: { width: 1, type: "dashed", color: "var(--color-primary, #38BDF8)" },
          itemStyle: { color: "var(--color-primary, #38BDF8)" },
          data: [
            [0, 0],
            [termDays, amount],
          ],
        },
        {
          name: "未达标情景（50% 计提）",
          type: "line",
          smooth: true,
          symbolSize: 3,
          lineStyle: { width: 1.5, color: "var(--color-text-4, #9ca3af)" },
          itemStyle: { color: "var(--color-text-4, #9ca3af)" },
          data: missCurve,
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, kpiScenario, product?.termDays, product?.baselineKwhMonth, product?.unitPriceFen, product?.investorShareBp, product?.targetRateBp, product?.raised]);

  // 阶梯图（节能率 0–15% → 投资人当月分成，含 KPI 三档）
  // 横轴：实际节能率（%）；纵轴：投资人当月分成（碳积分，按当前认购份额折算）
  const stepChartOption = useMemo<EChartsOption | null>(() => {
    if (!product || amount <= 0) return null;
    const maxRatePct = 15;
    const targetPct = product.targetRatePct;
    const nearPct = targetPct * 0.8;

    // 单月投资人池分成（给定节能率百分比，含 KPI 三档）
    const poolAtRate = (ratePct: number): number => {
      const savingKwh = Math.floor((product.baselineKwhMonth * ratePct) / 100);
      const savingAmount = Math.floor(savingKwh * product.unitPriceFen);
      const grossInvestor = Math.floor((savingAmount * Math.min(10_000, Math.max(0, product.investorShareBp))) / 10_000);
      const factorBp = ratePct >= targetPct ? 10_000 : ratePct >= nearPct ? 8_000 : 5_000;
      return Math.floor((grossInvestor * factorBp) / 10_000);
    };

    const myShareAtRate = (ratePct: number): number => Math.floor(poolAtRate(ratePct) * myRatio);

    const data: [number, number][] = [];
    for (let pct = 0; pct <= maxRatePct; pct += 0.5) {
      data.push([pct, myShareAtRate(pct)]);
    }

    return {
      grid: { left: 52, right: 24, top: 20, bottom: 40, containLabel: false },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line" },
        formatter: (params: unknown) => {
          const arr = params as Array<{ marker?: string; value: [number, number] }>;
          if (!Array.isArray(arr) || arr.length === 0) return "";
          const p = arr[0];
          const rate = p.value[0];
          const tierLabel = rate >= targetPct ? "达标 · 100% 计提" : rate >= nearPct ? "接近 · 80% 计提" : "未达标 · 50% 计提";
          return `节能率 ${rate.toFixed(1)}%<br/>${tierLabel}<br/>投资人当月分成：<b>${fmtInt(p.value[1])}</b> 积分`;
        },
      },
      xAxis: {
        type: "value",
        min: 0,
        max: maxRatePct,
        name: "实际节能率（%）",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { fontSize: 9, color: "var(--color-text-4, #d1d5db)" },
        axisLine: { lineStyle: { color: "var(--color-line, #e5e7eb)" } },
        axisLabel: { color: "var(--color-text-4, #9ca3af)", fontSize: 9, fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "var(--color-line, #f3f4f6)" } },
      },
      yAxis: {
        type: "value",
        name: "当月分成（积分）",
        nameTextStyle: { fontSize: 9, color: "var(--color-text-4, #d1d5db)" },
        axisLine: { show: false },
        axisLabel: { color: "var(--color-text-4, #9ca3af)", fontSize: 9, fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "var(--color-line, #f3f4f6)" } },
      },
      series: [
        {
          name: "投资人当月分成",
          type: "line",
          step: "middle",
          symbol: "none",
          lineStyle: { width: 2, color: "var(--color-primary, #38BDF8)" },
          itemStyle: { color: "var(--color-primary, #38BDF8)" },
          data,
          markArea: {
            silent: true,
            data: [
              [
                { xAxis: 0, itemStyle: { color: "rgba(251,113,133,0.07)" } },
                { xAxis: nearPct },
              ],
              [
                { xAxis: nearPct, itemStyle: { color: "rgba(245,158,11,0.07)" } },
                { xAxis: targetPct },
              ],
              [
                { xAxis: targetPct, itemStyle: { color: "rgba(34,197,94,0.07)" } },
                { xAxis: maxRatePct },
              ],
            ] as never,
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { type: "dashed", color: "var(--color-text-3, #9ca3af)", width: 1 },
            data: [
              {
                xAxis: nearPct,
                label: { show: true, position: "end", formatter: "80% 阈值", fontSize: 8, color: "var(--color-text-3)" },
              },
              {
                xAxis: targetPct,
                label: { show: true, position: "end", formatter: "目标", fontSize: 8, color: "var(--color-success, #22C55E)" },
              },
            ],
          },
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, product?.termDays, product?.baselineKwhMonth, product?.unitPriceFen, product?.investorShareBp, product?.targetRateBp, product?.raised]);

  const unauthorized = isUnauthorized(overview.error);

  if (detail.isLoading) return <LoadingNote text="读取托管项目…" />;
  if (detail.error) {
    return <ErrorNote message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />;
  }
  if (!detail.data || !product) {
    return <ErrorNote message="项目不存在或已下架" />;
  }

  const periods = detail.data.periods;
  const progressPct = product.progressBp / 100;
  const budgetRemaining = overview.data?.budget.remaining;
  const maxAmount = Math.max(product.minAmount, Math.min(product.remaining, budgetRemaining ?? product.remaining));
  const belowMin = amount < product.minAmount;
  const overQuota = amount > product.remaining;
  const overBudget = budgetRemaining !== undefined && amount > budgetRemaining;
  const funding = product.status === "funding";
  const canSubmit = funding && !belowMin && !overQuota && !overBudget && !unauthorized && amount > 0;

  const submit = () => {
    if (!canSubmit) return;
    subscribe.mutate(
      { productId: product.id, code: product.code, amount, premiumBp },
      {
        onSuccess: (result) => {
          const intelText = signals.length
            ? signals
                .slice(0, 2)
                .map((s) => `${s.region} ${s.summary}`)
                .join("；")
            : "无情报信号";
          const suggested =
            kpiScenario === "met"
              ? "建议保持 100% 达标情景"
              : kpiScenario === "near"
                ? "建议切换至 ≥80% 达标情景"
                : "建议切换至 <80% 未达标情景";
          logDecision({
            type: "hosting",
            summary: `认购「${product.name}」${fmtInt(amount)} 积分`,
            intel: intelText,
            systemSuggestion: suggested,
          });
          toast(
            `已认购 ${fmtInt(amount)} 碳积分｜募集进度 ${fmtInt(result.raised)} / ${fmtInt(product.totalQuota)}｜锁定期至 ${fmtDate(result.lockedUntil)}`,
            "success",
          );
          setAmount(product.minAmount);
        },
        onError: (err) => {
          toast(errorMessage(err), isUnauthorized(err) ? "warning" : "danger");
        },
      },
    );
  };

  const facts: { label: string; value: string; unit?: string; sub: string }[] = [
    { label: "目标节能率", value: `${product.targetRatePct.toFixed(1)}%`, sub: "月度考核基准" },
    { label: "投资人分成", value: `${product.investorSharePct.toFixed(0)}%`, sub: "节约电费分成比例" },
    { label: COPY.hosting.term, value: `${product.termDays}`, unit: "天", sub: "到期返还本金" },
    {
      label: "已募集 / 总额度",
      value: fmtInt(product.raised),
      unit: `/ ${fmtInt(product.totalQuota)}`,
      sub: `剩余 ${fmtInt(product.remaining)}`,
    },
    { label: "累计节能量分成", value: fmtInt(detail.data.totalYield), unit: COPY.entity.pointUnit, sub: `${periods.length} 期考核记录` },
    { label: "认购节点", value: fmtInt(detail.data.subscriberCount), unit: "个", sub: "去重份额持有者" },
  ];

  return (
    <div className="-mx-4 -mt-6 bg-bg-0 px-4 pb-6 pt-5 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-4">
        <InvestMasthead
          title={`${COPY.hosting.name} · 项目详情`}
          breadcrumb={[
            { label: COPY.platform.name, href: "/" },
            { label: "能源运营", href: "/invest" },
            { label: "节能托管", href: "/invest" },
            { label: product.code },
          ]}
          meta={
            <>
              <span>{HOSTING_STATUS_LABEL[product.status] ?? product.status}</span>
              <span className="text-text-4" aria-hidden>
                ·
              </span>
              <span className="num">{product.code}</span>
            </>
          }
        />

        {/* 项目头图：场站现场（工业现场氛围，压暗后承载项目名与三项口径） */}
        <section className="relative overflow-hidden rounded-[16px] border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/invest/hero-hosting-detail.jpg"
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/55 to-black/10" />
          <div className="relative px-5 py-6 sm:px-7 sm:py-7">
            <div className="flex items-center gap-2 text-[10px] font-medium tracking-[0.16em] text-white/55">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
              {COPY.hosting.name} · {product.siteName}
            </div>
            <h1 className="mt-2.5 max-w-2xl text-xl font-semibold text-white sm:text-2xl">{product.name}</h1>
            <p className="mt-1.5 max-w-2xl text-[11px] leading-relaxed text-white/65">
              {product.tagline || "园区节能改造项目，基准线经气象修正后与实际用电比对，按约定比例分配节约电费。"}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-3.5 sm:gap-6">
              <div>
                <div className="text-[10px] text-white/55">{COPY.hosting.kpi}</div>
                <div className="num mt-1 text-lg font-semibold leading-none text-white">
                  {product.targetRatePct.toFixed(1)}
                  <span className="ml-0.5 text-[10px] font-normal text-white/45">%</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">{COPY.hosting.split}</div>
                <div className="num mt-1 text-lg font-semibold leading-none text-white">
                  {product.investorSharePct.toFixed(0)}
                  <span className="ml-0.5 text-[10px] font-normal text-white/45">%</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">{COPY.hosting.progress}</div>
                <div className="num mt-1 text-lg font-semibold leading-none text-white">
                  {progressPct.toFixed(0)}
                  <span className="ml-0.5 text-[10px] font-normal text-white/45">%</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 指标行 */}
        <Panel>
          <SectionHeading
            title="项目指标"
            hint={`${product.siteName} · ${product.code} · 备案电价 ${fmtInt(product.unitPriceFen)} 分/kWh`}
            right={
              <div className="flex items-center gap-1.5">
                <Pill tone={hostingStatusTone(product.status)}>
                  {HOSTING_STATUS_LABEL[product.status] ?? product.status}
                </Pill>
                <Pill tone={riskTone(product.riskLevel)}>{RISK_LABEL[product.riskLevel] ?? product.riskLevel}</Pill>
              </div>
            }
          />
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
            {facts.map((fact) => (
              <div key={fact.label}>
                <div className="text-[10px] font-medium tracking-[0.06em] text-text-3">{fact.label}</div>
                <div className="num mt-1 text-lg font-semibold leading-none text-text-1">
                  {fact.value}
                  {fact.unit ? <span className="ml-1 text-[10px] font-normal text-text-3">{fact.unit}</span> : null}
                </div>
                <div className="mt-1.5 text-[10px] text-text-3">{fact.sub}</div>
              </div>
            ))}
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-4">
            <Panel>
              <SectionHeading
                title={COPY.hosting.progress}
                hint="额度住满后项目自动转入运行期，月度节能考核随之启动。"
                right={<span className="num">{progressPct.toFixed(1)}%</span>}
              />
              <div className="mt-3">
                <Meter pct={progressPct} tone={progressPct >= 100 ? "mute" : "green"} height={8} />
              </div>
              <div className="num mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <div className="text-[10px] text-text-3">已募集</div>
                  <div className="mt-0.5 font-semibold text-text-1">{fmtInt(product.raised)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-text-3">剩余额度</div>
                  <div className="mt-0.5 font-semibold text-primary-dark">{fmtInt(product.remaining)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-text-3">总额度</div>
                  <div className="mt-0.5 font-semibold text-text-2">{fmtInt(product.totalQuota)}</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-line pt-2.5 text-[10px] text-text-3">
                <div>
                  基准月能耗 <span className="num text-text-2">{fmtInt(product.baselineKwhMonth)}</span> kWh
                </div>
                <div>
                  备案电价 <span className="num text-text-2">{fmtInt(product.unitPriceFen)}</span> 分/kWh
                </div>
                <div>
                  HDD 基准 <span className="num text-text-2">{fmtInt(product.hddRef)}</span> · CDD 基准{" "}
                  <span className="num text-text-2">{fmtInt(product.cddRef)}</span>
                </div>
                <div>
                  修正系数 α <span className="num text-text-2">{product.alpha.toFixed(2)}</span> · β{" "}
                  <span className="num text-text-2">{product.beta.toFixed(2)}</span>
                </div>
              </div>
            </Panel>

            <Panel>
              <SectionHeading
                title="月度节能考核"
                hint="每期由基线、实际用电与考核档位共同决定分成发放额。"
                right={<span className="num">最近 {periods.length} 期</span>}
              />
              <div className="mt-3">
                <DataTable<HostingPeriod>
                  columns={[
                    { key: "periodKey", title: "考核期", render: (row) => <span className="num font-medium text-text-1">{row.periodKey}</span> },
                    { key: "baselineKwh", title: "基线 kWh", align: "right", render: (row) => <span className="num">{fmtInt(row.baselineKwh)}</span> },
                    { key: "actualKwh", title: "实际 kWh", align: "right", render: (row) => <span className="num">{fmtInt(row.actualKwh)}</span> },
                    {
                      key: "savingRate",
                      title: "节能率",
                      align: "right",
                      render: (row) => (
                        <span className={clsx("num font-semibold", row.savingRateBp >= product.targetRateBp ? "text-primary-dark" : "text-warning")}>
                          {(row.savingRateBp / 100).toFixed(2)}%
                        </span>
                      ),
                    },
                    {
                      key: "kpiTier",
                      title: "考核档位",
                      align: "center",
                      render: (row) => <Pill tone={tierTone(row.kpiTier)}>{KPI_LABEL[row.kpiTier] ?? row.kpiTier}</Pill>,
                    },
                    {
                      key: "investorPool",
                      title: "分成发放额",
                      align: "right",
                      render: (row) => <span className="num text-primary-dark">{fmtInt(row.investorPool)}</span>,
                    },
                    { key: "payoutCount", title: "分成笔数", align: "right", render: (row) => <span className="num">{row.payoutCount}</span> },
                    {
                      key: "settledAt",
                      title: "结算时间",
                      align: "right",
                      render: (row) => <span className="num text-text-3">{row.settledAt ? fmtDate(row.settledAt) : "待结算"}</span>,
                    },
                  ]}
                  rows={periods}
                  rowKey={(row) => row.id}
                  empty="项目尚未进入考核期，首期结算后这里会出现基线 / 实际 / 节能率"
                />
              </div>
              <p className="mt-2.5 border-t border-line pt-2.5 text-[10px] leading-relaxed text-text-3">
                基线按 HDD/CDD 回归修正（修正基线 = 基线 × [1 + α·ΔHDD/HDD基准 + β·ΔCDD/CDD基准]），
                节约电量 = max(0, 修正基线 − 实际用电)；来源为 derived 表示本期用电为派生值，接入真实表计后改记 meter。
              </p>
            </Panel>

            <Panel>
              <SectionHeading
                title="考核档位与计提口径"
                hint="计提系数只作用于投资人分成，不作用于认购本金。"
                right={
                  <Pill tone={funding ? "blue" : "mute"}>
                    {HOSTING_STATUS_LABEL[product.status] ?? product.status}
                  </Pill>
                }
              />
              <ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-text-2">
                <li>
                  <span className="font-semibold text-text-1">考核计提：</span>
                  每月按实际节能率对照目标 {product.targetRatePct.toFixed(1)}% 计提 —— 达标按 100%，接近达标（≥ 目标 80%）按 80%，
                  未达标（&lt; 目标 80%）按 50%。计提系数只影响当期分成金额。
                </li>
                <li>
                  <span className="font-semibold text-text-1">本金返还：</span>
                  认购本金在锁定期（{product.termDays} 天，至 {fmtDate(product.endAt)}）满后全额返还，
                  返还按幂等键入账，重复结算不会二次返还。本金返还与节能率无关。
                </li>
                <li>
                  <span className="font-semibold text-text-1">分成来源：</span>
                  分成只来自真实节约电费 × 投资人分成 {product.investorSharePct.toFixed(0)}% × 考核系数；
                  改造未达预期时当期分成可能为 0，项目不做保底承诺。
                </li>
                <li>
                  <span className="font-semibold text-text-1">积分属性：</span>
                  {COPY.platform.disclaimer}
                </li>
              </ul>

              <div className="mt-3 rounded-[10px] border border-line bg-bg-2 p-2.5">
                <DataTable<KpiRow>
                  columns={[
                    { key: "tier", title: "考核档位", render: (row) => <Pill tone={tierTone(row.tier)}>{KPI_LABEL[row.tier]}</Pill> },
                    { key: "rule", title: "判定口径", render: (row) => <span className="text-text-2">{row.rule}</span> },
                  ]}
                  rows={KPI_ROWS}
                  rowKey={(row) => row.tier}
                  minWidth={300}
                />
              </div>

              {/* 阶梯图：节能率 0–15% → 投资人当月分成（按当前认购份额折算，悬停实时显示金额） */}
              {stepChartOption ? (
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-medium tracking-[0.08em] text-text-3">
                      节能率 → 当月分成阶梯（按当前认购 {fmtInt(amount)} 积分折算）
                    </span>
                    <span className="text-[9px] text-text-4">悬停查看任意节能率对应分成</span>
                  </div>
                  <EChart option={stepChartOption} height={190} />
                </div>
              ) : null}
            </Panel>
          </div>

          {/* 右侧：认购卡（桌面端吸顶） */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
            <Panel>
              <SectionHeading
                title={COPY.hosting.subscribe}
                right={<span className="num">{fmtInt(product.minAmount)} 起投</span>}
              />
              <IntelShiftNote hostingCode={product.code} />
              {unauthorized ? (
                <div className="mt-3">
                  <LoginGate
                    compact
                    title="请先接入平台账号"
                    hint="认购需要平台账号，登录后会自动带回今日研判额度并校验剩余募集额度。"
                  />
                </div>
              ) : !funding ? (
                <div className="mt-3 rounded-[10px] border border-line bg-bg-2 px-3 py-6 text-center text-[11px] text-text-3">
                  项目当前状态为「{HOSTING_STATUS_LABEL[product.status] ?? product.status}」，不再接受新的认购。
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <ShareInput
                    value={amount}
                    onChange={setAmount}
                    min={product.minAmount}
                    max={maxAmount}
                    disabled={subscribe.isPending}
                  />
            {product.allocationMode === "auction" ? (
              <div>
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-mute">
                  <span>额度溢价（热门项目按溢价优先分配，溢价全额计入项目募集）</span>
                  {detail.data?.auction?.maxPremiumBp != null ? (
                    <span className="num text-text-2">
                      当前最高 {(detail.data.auction.maxPremiumBp / 100).toFixed(1)}%
                      <span className="ml-1 text-text-3">· {detail.data.auction.pendingBidCount} 笔竞价中</span>
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 200, 500].map((bp) => (
                    <button
                      key={bp}
                      onClick={() => setPremiumBp(bp)}
                      className={`num rounded-md border px-2 py-2 text-xs font-semibold transition ${
                        premiumBp === bp
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-line text-text-2 hover:border-line-light"
                      }`}
                    >
                      {bp === 0 ? "不加价" : `+${(bp / 100).toFixed(0)}%`}
                    </button>
                  ))}
                </div>
                {/* 溢价动态反馈：成本 vs 优先分配权 */}
                {premiumBp > 0 ? (
                  <div className="mt-2 flex items-center gap-2 rounded-md border border-warning/25 bg-warning/8 px-2.5 py-1.5 text-[10px] leading-relaxed text-text-2">
                    <span className="shrink-0 font-semibold text-warning">{COPY.hosting.premiumCostHint}</span>
                    <span className="num font-semibold text-text-1">{fmtInt(premiumCost)} 积分</span>
                    <span className="text-text-3">（{COPY.hosting.premiumCostHintSub}）</span>
                  </div>
                ) : (
                  <div className="mt-2 text-[10px] text-text-3">
                    不加价：溢价成本 <span className="num text-text-2">0</span>；热门项目可能被更高溢价的竞单截断
                  </div>
                )}
              </div>
            ) : null}

            {/* 交互式现金流计算器 + 情景压力测试 */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-medium tracking-[0.08em] text-text-3">{COPY.hosting.cashflow}</span>
                <span className="text-[9px] text-text-4">{COPY.hosting.cashflowHint}</span>
              </div>

              {/* 情景切换按钮 */}
              <div className="mb-2 flex gap-1.5">
                {(
                  [
                    { key: "met", label: COPY.hosting.scenarioMet },
                    { key: "near", label: COPY.hosting.scenarioNear },
                    { key: "miss", label: COPY.hosting.scenarioMiss },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => setKpiScenario(sc.key)}
                    className={`rounded-md border px-2 py-1.5 text-[10px] font-medium transition ${
                      kpiScenario === sc.key
                        ? sc.key === "met"
                          ? "border-success bg-success/10 text-success"
                          : sc.key === "near"
                            ? "border-warning bg-warning/10 text-warning"
                            : "border-danger bg-danger/10 text-danger"
                        : "border-line text-text-3 hover:border-line-light"
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              {cashflowOption ? (
                <EChart option={cashflowOption} height={190} />
              ) : (
                <div className="flex h-[100px] items-center justify-center rounded-lg border border-dashed border-line bg-bg-2 text-[11px] text-text-3">
                  输入份额后显示预期现金流
                </div>
              )}
            </div>

            <div className="space-y-1.5 rounded-[10px] border border-line bg-bg-2 p-3 text-[11px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-text-3">起投份额</span>
                      <span className="num text-text-2">{fmtInt(product.minAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-text-3">剩余额度</span>
                      <span className="num text-text-2">{fmtInt(product.remaining)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-text-3">今日额度剩余</span>
                      <span className="num text-text-2">{budgetRemaining === undefined ? "--" : fmtInt(budgetRemaining)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-text-3">{COPY.hosting.maturity}日</span>
                      <span className="num text-text-2">{fmtDate(product.endAt) || `${product.termDays} 天后`}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-line pt-1.5">
                      <span className="text-text-3">持仓状态</span>
                      <Pill tone="blue">{SUB_STATUS_LABEL.active}</Pill>
                    </div>
                  </div>

                  {belowMin ? <p className="text-[10px] text-danger">低于起投份额 {fmtInt(product.minAmount)} 碳积分</p> : null}
                  {overQuota ? <p className="text-[10px] text-danger">超过剩余额度 {fmtInt(product.remaining)} 碳积分</p> : null}
                  {overBudget ? (
                    <p className="text-[10px] text-danger">超过今日额度剩余 {fmtInt(budgetRemaining ?? 0)} 碳积分</p>
                  ) : null}

                  <Button fullWidth onClick={submit} loading={subscribe.isPending} disabled={!canSubmit}>
                    {COPY.hosting.subscribe} {amount > 0 ? fmtInt(amount) : ""} 碳积分
                  </Button>

                  <DisclaimerLine />
                </div>
              )}
            </Panel>

            <Panel>
              <SectionHeading title="结算口径" />
              <div className="mt-2.5 space-y-2 text-[10px] leading-relaxed text-text-3">
                <p>
                  节约电费 = 节约电量 × 备案电价 {fmtInt(product.unitPriceFen)} 分/kWh；分成发放额 = 节约电费 × 分成{" "}
                  {product.investorSharePct.toFixed(0)}% × 考核系数，剩余部分归改造方。
                </p>
                <p>每期考核按 (项目, 考核期) 唯一入库，重算幂等；分成按认购份额比例分配，最大余数法补足整数积分。</p>
                <p>本金在锁定期满后自动返还；分成可多次结算，本金只返还一次。</p>
              </div>
            </Panel>

            <Note>
              认购与指数研判共用每日额度；提交后服务端会再校验起投、剩余额度与额度占用，任何一项不通过都会整体回滚，不会出现「扣了积分没份额」。
            </Note>

            <Link href="/invest" className="block text-center text-[11px] text-primary hover:underline">
              ← 返回能源运营首页
            </Link>
          </div>
        </div>

        <footer className="border-t border-line pt-4">
          <DisclaimerLine />
        </footer>
      </div>
    </div>
  );
}
