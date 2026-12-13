"use client";

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Button } from "@/components/ui/form/Button";
import { useToast } from "@/components/ui/feedback/Toast";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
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
import {
  HOSTING_STATUS_LABEL,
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

  const product = detail.data?.product ?? null;
  // 项目加载完成后把份额默认填成起投额（换项目时重置）
  if (product && product.id !== seededFor) {
    setSeededFor(product.id);
    setAmount(product.minAmount);
  }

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
            </Panel>
          </div>

          {/* 右侧：认购卡（桌面端吸顶） */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
            <Panel>
              <SectionHeading
                title={COPY.hosting.subscribe}
                right={<span className="num">{fmtInt(product.minAmount)} 起投</span>}
              />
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
              </div>
            ) : null}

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
