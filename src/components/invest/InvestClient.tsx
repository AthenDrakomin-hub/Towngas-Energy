"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { COPY } from "@/lib/copy";
import { countdown } from "@/lib/format";
import { errorMessage, isUnauthorized } from "./api";
import { useCatalog, useCountdown, useCarHistory, useCurrentRound, useEnergyIndex, useOverview } from "./hooks";
import { ErrorNote, LoadingNote, Note } from "./shared";
import { InvestMasthead } from "./InvestMasthead";
import { InvestHero } from "./InvestHero";
import { EnergyIndexPanel } from "./EnergyIndexPanel";
import { SectorBoard } from "./SectorBoard";
import { HostingList } from "./HostingList";
import { MyAccount } from "./MyAccount";
import { ModeStrip } from "./ModeStrip";
import { OperationsStrip } from "./OperationsStrip";
import { Resources } from "./Resources";
import { IntelProvider, useIntel } from "./world-intel-context";
import { DecisionLogProvider, useDecisionLog } from "./decision-log-context";
import { HoloSandbox } from "./HoloSandbox";
import { DecisionLogPanel, type DecisionLogEntry } from "./DecisionLogPanel";

/** 沙盘摘要卡：在 /invest 首屏展示当前情报 + CTA，点击展开完整沙盘 */
function SandboxSummaryCard() {
  const { signals, source } = useIntel();
  const [expanded, setExpanded] = useState(false);

  if (!expanded) {
    const top = signals.find((s) => s.impact !== "flat") ?? signals[0];
    return (
      <div className="rounded-[14px] border border-line bg-bg-1 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-medium tracking-[0.08em] text-text-3">
              {source !== "static" ? "全球情报 · 在线" : "全球情报 · 静态兜底"}
            </div>
            <div className="mt-1 truncate text-[12px] font-medium text-text-1">
              {top ? `${top.region}：${top.summary}` : "暂无情报信号"}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-md bg-primary px-3 py-1.5 text-[11px] font-medium text-white transition hover:opacity-90"
            >
              进入全息沙盘 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setExpanded(false)}
        className="rounded-md border border-line px-3 py-1.5 text-[11px] text-text-2 transition hover:bg-bg-2"
      >
        收起沙盘
      </button>
      <HoloSandbox />
    </div>
  );
}

const TABS = [
  { key: "judge", label: "板块竞标" },
  { key: "hosting", label: "节能托管" },
  { key: "account", label: "我的竞标与持仓" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/**
 * 能源运营 · 负荷竞标与节能托管（/invest）
 *
 * 三个数据来源，各自的失败面互不影响：
 *   /api/invest/products   公开目录（周期、托管项目）—— 未登录也要能看；
 *   /api/invest/overview   登录态账户视图（额度、研判记录、托管持仓）；
 *   /api/rounds/current + /api/car/history   本期指数与历史序列（公开）。
 * 401 只影响第二项，所以未登录时页面是「可浏览 + 登录引导」，不是白屏。
 */
export function InvestClient() {
  return (
    <IntelProvider>
      <DecisionLogProvider>
        <InvestClientInner />
      </DecisionLogProvider>
    </IntelProvider>
  );
}

function InvestClientInner() {
  const [tab, setTab] = useState<TabKey>("judge");
  const [period, setPeriod] = useState("5m");
  const { entries: decisionLogEntries } = useDecisionLog();

  // 支持从全息舱等入口带 tab 参数直达：/invest?tab=hosting 或 /invest?tab=account
  useEffect(() => {
    try {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "hosting" || tabParam === "account" || tabParam === "judge") setTab(tabParam);
    } catch {
      /* 忽略参数读取异常 */
    }
  }, []);

  const catalog = useCatalog();
  const overview = useOverview(period);
  const current = useCurrentRound(period);
  const energy = useEnergyIndex(period);
  const carHistory = useCarHistory();

  const unauthorized = isUnauthorized(overview.error);
  const overviewError = overview.error && !unauthorized ? errorMessage(overview.error) : null;

  const round = current.data?.round ?? overview.data?.currentRound ?? null;
  const roundCode = round?.code ?? "";
  const phase = round?.phase ?? null;
  const left = useCountdown(round?.secondsToLock ?? 0, roundCode || "none");

  const rakeRate = catalog.data?.riskProfile.rakeRate ?? 0.05;
  const payoutRatio = Math.round((1 - Math.max(0, Math.min(1, rakeRate))) * 100);

  return (
    <div className="-mx-4 -mt-6 bg-bg-0 px-4 pb-6 pt-5 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-4">
        <InvestMasthead
          meta={
            <>
              <span>
                本期 <span className="num text-text-2">{roundCode || "待开盘"}</span>
              </span>
              <span className="text-text-4" aria-hidden>
                ·
              </span>
              <span>
                {COPY.action.payoutRatio} <span className="num text-text-2">{payoutRatio}%</span>
              </span>
              <span className="text-text-4" aria-hidden>
                ·
              </span>
              <span className="hidden sm:inline">
                {phase === null
                  ? "本期状态读取中"
                  : phase === "betting"
                    ? `距本期截止 ${countdown(left)}`
                    : COPY.action.windowClosed}
              </span>
            </>
          }
        />

        <InvestHero
          index={energy.index}
          countdown={countdown(left)}
          phase={phase}
          hosting={catalog.data?.hosting ?? []}
          rakeRate={rakeRate}
        />

        {/* 沙盘摘要卡：全球情报 → 投资决策联动入口 */}
        <SandboxSummaryCard />

        {/* 三层期限导览：快频 / 追号 / 托管，与 docs/投资模式重构-v2.md 对齐 */}
        <ModeStrip />

        {/* 分区导航：报告式下划线页签 */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={clsx(
                "-mb-px border-b-2 pb-2.5 text-[12.5px] font-medium transition-colors",
                tab === item.key
                  ? "border-primary text-text-1"
                  : "border-transparent text-text-3 hover:text-text-1",
              )}
            >
              {item.label}
              {item.key === "hosting" && (catalog.data?.hosting.length ?? 0) > 0 ? (
                <span className="num ml-1.5 text-[10px] text-text-4">{catalog.data?.hosting.length}</span>
              ) : null}
            </button>
          ))}
          <span className="num ml-auto pb-2.5 text-[10px] text-text-3">
            {catalog.data
              ? `${catalog.data.periods.length} 个周期 · 竞价标段 · ${catalog.data.hosting.length} 个托管项目`
              : "目录读取中"}
          </span>
        </div>

        {overviewError ? <ErrorNote message={overviewError} onRetry={() => void overview.refetch()} /> : null}

        {catalog.isLoading ? (
          <LoadingNote text="读取运营目录…" />
        ) : catalog.error ? (
          <ErrorNote message={errorMessage(catalog.error)} onRetry={() => void catalog.refetch()} />
        ) : catalog.data ? (
          <>
            {tab === "judge" ? (
              <div className="space-y-4">
                <EnergyIndexPanel
                  index={energy.index}
                  isLoading={energy.isLoading}
                  error={energy.error}
                  onRetry={energy.refetch}
                  history={carHistory.data?.rows}
                />
                <SectorBoard
                  period={period}
                  unauthorized={unauthorized}
                  sectorHitRate={overview.data?.sector?.hitRate}
                  sectorBets={overview.data?.sector?.bets}
                />
              </div>
            ) : tab === "hosting" ? (
              <HostingList
                hosting={catalog.data.hosting}
                catalogProducts={catalog.data.hosting}
              />
            ) : (
              <>
                <MyAccount
                  overview={overview.data}
                  unauthorized={unauthorized}
                  loading={overview.isLoading}
                  plays={catalog.data.plays}
                  onGoJudge={() => setTab("judge")}
                />
                <DecisionLogPanel entries={decisionLogEntries} />
              </>
            )}

            <OperationsStrip />
            <Resources />

            <footer className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-4 text-[10px] text-text-3">
              <span className="font-medium text-text-2">
                {COPY.platform.name} · {COPY.platform.product}
              </span>
              <span aria-hidden>·</span>
              <span>数据来源：{COPY.entity.indexShort} 采集节点</span>
              <span aria-hidden>·</span>
              <Note className="w-full border-0 bg-transparent px-0 py-0">{COPY.platform.disclaimer}</Note>
            </footer>
          </>
        ) : (
          <LoadingNote text="目录为空" />
        )}
      </div>
    </div>
  );
}
