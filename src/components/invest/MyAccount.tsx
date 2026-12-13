"use client";

import Link from "next/link";
import clsx from "clsx";
import { Button } from "@/components/ui/form/Button";
import { COPY } from "@/lib/copy";
import { fmtInt, fmtPct, fmtSigned } from "@/lib/format";
import { DataTable, DisclaimerLine, LoginGate, LoadingNote, Meter, Panel, Pill, SectionHeading } from "./shared";
import { SUB_STATUS_LABEL, playTypeLabel, roundPeriodNo, betStatusLabel, betStatusTone, fmtDate, fmtMultiple, optionLabel } from "./labels";
import type { CatalogPlay, HostingSubscription, Overview, RecentBet } from "./types";

/**
 * 我的竞标与持仓
 *
 * 两块内容：短周期竞标的战绩（投标量 / 中标量 / 补偿）与长周期托管的持仓（在营本金 / 累计分成）。
 * 状态列取的是记录状态（待结算 / 研判命中 / 研判偏差 / 本期无效），不是周期状态，
 * 这样「本期截止但还没结算」与「已偏差」不会混成一个词。
 */
export function MyAccount({
  overview,
  unauthorized,
  loading,
  plays,
  onGoJudge,
}: {
  overview?: Overview;
  unauthorized: boolean;
  loading: boolean;
  plays: CatalogPlay[];
  onGoJudge: () => void;
}) {
  if (unauthorized) {
    return (
      <LoginGate
        title="请先接入平台账号"
        hint="登录后这里会显示累计投标量、中标量与补偿、托管在营本金与累计分成，以及最近 20 条投标记录。"
      />
    );
  }
  if (loading || !overview) return <LoadingNote text="读取账户数据…" />;

  const { sector, hosting, budget, recentBets } = overview;
  // 存量 DR 竞标（playType='auction'）记录已随模型下线，列表里过滤掉；托管持仓与板块竞标不受影响
  const visibleBets = recentBets.filter((row) => row.playType !== "auction");
  const usedPct = budget.limit > 0 ? (budget.used / budget.limit) * 100 : 0;
  const budgetTone = usedPct >= 85 ? "red" : usedPct >= 60 ? "gold" : "green";
  const playOf = (type: string) => plays.find((play) => play.type === type);

  const stats: { label: string; value: string; unit?: string; sub: string; tone: "ink" | "green" | "red" | "gold" | "blue" }[] = [
    { label: "累计投标", value: fmtInt(sector.staked), unit: COPY.entity.pointUnit, sub: `${fmtInt(sector.bets)} 笔板块竞标`, tone: "ink" as const },
    { label: "累计激励", value: fmtInt(sector.payout), unit: COPY.entity.pointUnit, sub: "中标按保证金 ×1.95", tone: "blue" as const },
    {
      label: "净盈亏",
      value: sector.net >= 0 ? `+${fmtInt(sector.net)}` : fmtInt(sector.net),
      unit: COPY.entity.pointUnit,
      sub: "激励 − 保证金",
      tone: sector.net >= 0 ? ("green" as const) : ("red" as const),
    },
    { label: "命中率", value: fmtPct(sector.hitRate), sub: `${fmtInt(sector.hits)} 命中 / ${fmtInt(sector.bets)} 笔`, tone: "gold" as const },
    { label: "托管在营本金", value: fmtInt(hosting.principalLocked), unit: COPY.entity.pointUnit, sub: `${hosting.activeCount} 笔锁定期内`, tone: "ink" as const },
    { label: "今日额度已用", value: fmtInt(budget.used), unit: COPY.entity.pointUnit, sub: `上限 ${fmtInt(budget.limit)}`, tone: budgetTone },
  ];

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeading
          title="账户概览"
          hint="投标保证金与节能托管认购共用同一份每日额度，统一记入平台碳积分账本。"
          right={<span className="num">{COPY.role.user}</span>}
        />
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
          {stats.map((item) => (
            <div key={item.label}>
              <div className="text-[10px] font-medium tracking-[0.06em] text-text-3">{item.label}</div>
              <div
                className={clsx(
                  "num mt-1 text-lg font-semibold leading-none",
                  item.tone === "green"
                    ? "text-primary-dark"
                    : item.tone === "red"
                      ? "text-danger"
                      : item.tone === "gold"
                        ? "text-warning"
                        : item.tone === "blue"
                          ? "text-info"
                          : "text-text-1",
                )}
              >
                {item.value}
                {item.unit ? <span className="ml-1 text-[10px] font-normal text-text-3">{item.unit}</span> : null}
              </div>
              <div className="mt-1.5 text-[10px] text-text-3">{item.sub}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel>
        <SectionHeading
          title={COPY.risk.dailyLimit}
          hint="每日额度按自然日重置，提交研判与认购节能收益权都会占用。"
          right={<span className="num">上限 {fmtInt(budget.limit)}</span>}
        />
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-[220px] flex-1">
            <div className="mb-1.5 flex items-center justify-between text-[10px] text-text-3">
              <span>
                已占用 <span className="num text-text-2">{fmtInt(budget.used)}</span>
              </span>
              <span>
                剩余 <span className="num text-text-2">{fmtInt(budget.remaining)}</span>
              </span>
            </div>
            <Meter pct={usedPct} tone={budgetTone} height={6} />
            <div className="num mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-text-3">
              <span>研判 {fmtInt(budget.staked)}</span>
              <span>认购 {fmtInt(budget.subscribed)}</span>
              <span className={clsx(budgetTone === "red" ? "text-danger" : "text-primary-dark")}>
                使用率 {usedPct.toFixed(1)}%
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={onGoJudge}>
              去研判台
            </Button>
            <Link href="/history">
              <Button size="sm" variant="ghost">
                全部流水
              </Button>
            </Link>
          </div>
        </div>
      </Panel>

      <Panel>
        <SectionHeading
          title={COPY.action.records}
          hint="按提交时间倒序，最多 20 条。命中激励在周期结算后入账。"
          right={<span className="num">{visibleBets.length} / {recentBets.length}</span>}
        />
        <div className="mt-3">
          <DataTable<RecentBet>
            columns={[
              { key: "code", title: "期次", render: (row) => <span className="num font-medium text-text-1">{roundPeriodNo(row.code)}</span> },
              { key: "playType", title: "类型", render: (row) => <span>{playTypeLabel(row.playType, playOf(row.playType)?.label)}</span> },
              {
                key: "playKey",
                title: "竞标口径",
                render: (row) => (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="font-medium text-text-1">{optionLabel(playOf(row.playType), row.playKey)}</span>
                    <span className="num text-[10px] text-text-3">激励 {fmtMultiple(row.odds)}</span>
                  </span>
                ),
              },
              {
                key: "amount",
                title: "保证金",
                align: "right",
                render: (row) => <span className="num font-semibold text-text-1">{fmtInt(row.amount)}</span>,
              },
              {
                key: "settleTime",
                title: "结算时间",
                align: "right",
                render: (row) => <span className="num text-text-3">{row.settleTime ? row.settleTime.slice(11, 16) : "—"}</span>,
              },
              {
                key: "status",
                title: "状态",
                align: "right",
                render: (row) => <Pill tone={betStatusTone(row.status)}>{betStatusLabel(row.status)}</Pill>,
              },
            ]}
            rows={visibleBets}
            rowKey={(row) => row.id}
            empty="还没有投标记录，先去竞标台提交第一条"
          />
        </div>
        <p className="mt-2.5 border-t border-line pt-2.5 text-[10px] leading-relaxed text-text-3">
          「{COPY.action.hit}」= 该维度在结算期命中判定口径，激励按{COPY.action.rewardMultiple}
          入账；「{COPY.action.miss}」= 未中标或履约不足，保证金按缺口比例扣罚；「本期无效」= 数据缺口，
          份额原路退回。
        </p>
      </Panel>

      <Panel>
        <SectionHeading
          title={COPY.hosting.name}
          hint="认购份额在锁定期内冻结，到期返还本金；分成按月度考核期结算。"
          right={<span className="num">{hosting.subscriptions.length} 笔</span>}
        />
        <div className="mt-3">
          {hosting.subscriptions.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 py-8 text-center">
              <p className="text-[11px] text-text-3">还没有托管认购记录</p>
              <span className="text-[11px] text-primary">去「节能托管」挑一个园区项目 →</span>
            </div>
          ) : (
            <DataTable<HostingSubscription>
              columns={[
                {
                  key: "productName",
                  title: "项目",
                  render: (row) => (
                    <div className="min-w-0">
                      <div className="truncate font-medium text-text-1">{row.productName}</div>
                      <div className="truncate text-[10px] text-text-3">{row.siteName}</div>
                    </div>
                  ),
                },
                {
                  key: "amount",
                  title: "认购本金",
                  align: "right",
                  render: (row) => <span className="num font-semibold text-text-1">{fmtInt(row.amount)}</span>,
                },
                {
                  key: "share",
                  title: "分成 / 目标",
                  align: "right",
                  render: (row) => (
                    <span className="num text-text-2">
                      {(row.investorShareBp / 100).toFixed(0)}% / {(row.targetRateBp / 100).toFixed(1)}%
                    </span>
                  ),
                },
                {
                  key: "termDays",
                  title: COPY.hosting.term,
                  align: "right",
                  render: (row) => <span className="num text-text-2">{row.termDays} 天</span>,
                },
                {
                  key: "lockedUntil",
                  title: "到期日",
                  align: "right",
                  render: (row) => <span className="num text-text-2">{fmtDate(row.lockedUntil)}</span>,
                },
                {
                  key: "status",
                  title: "状态",
                  align: "right",
                  render: (row) => (
                    <Pill tone={row.status === "active" ? "blue" : row.status === "matured" ? "green" : "mute"}>
                      {SUB_STATUS_LABEL[row.status] ?? row.status}
                    </Pill>
                  ),
                },
              ]}
              rows={hosting.subscriptions}
              rowKey={(row) => row.id}
              empty="暂无托管持仓"
            />
          )}
        </div>
        <p className="mt-2.5 border-t border-line pt-2.5 text-[10px] leading-relaxed text-text-3">
          本金在锁定期到期后由系统幂等返还（重跑不会二次入账）；分成按月度节能考核期结算，考核未达标按 80% / 50% 计提。
        </p>
      </Panel>

      <DisclaimerLine />
    </div>
  );
}



