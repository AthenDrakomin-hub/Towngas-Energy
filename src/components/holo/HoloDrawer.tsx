"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import s from "./holo.module.css";
import { Pill, StrengthDots, formatClock, formatSignedBp } from "./ui";
import { EChart, type EChartsOption } from "@/components/EChart";
import { useIntel } from "@/components/invest/world-intel-context";
import {
  SOURCE_LABEL,
  adjustHostingScenario,
  contributesToHosting,
  sectorIntelShiftBp,
} from "@/lib/world-intel";
import { fmtInt } from "@/lib/format";
import {
  HOSTING_STATUS_TEXT,
  findParkByHostingCode,
  sectorLabel,
  sectorShort,
} from "./scene-data";
import { useHoloDeckStore } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import type { HoloSectorSnapshot } from "./useHoloInvestData";
import type { HostingCard, Overview } from "@/components/invest/types";
import { coverOf } from "@/components/invest/ProjectCover";

export function HoloDrawer({
  snapshot,
  hosting,
  overview,
  loggedIn,
}: {
  snapshot: HoloSectorSnapshot | null;
  hosting: HostingCard[];
  overview?: Overview;
  loggedIn: boolean;
}) {
  const drawer = useHoloDeckStore((st) => st.drawer);
  const drawerHostingCode = useHoloDeckStore((st) => st.drawerHostingCode);
  const closeDrawer = useHoloDeckStore((st) => st.closeDrawer);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  // 抽屉打开期间锁定背景滚动；ESC/焦点循环/焦点归还由 useFocusTrap 处理
  useEffect(() => {
    if (drawer === "none") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [drawer]);

  useFocusTrap(drawer !== "none", drawerRef, {
    initialFocusRef: closeBtnRef,
    onEscape: closeDrawer,
  });

  if (drawer === "none") return null;

  const hostingProduct = drawer === "hosting" ? hosting.find((p) => p.code === drawerHostingCode) ?? null : null;

  const locateOnStage = () => {
    const park = findParkByHostingCode(drawerHostingCode);
    if (park) useHoloDeckStore.getState().focusNode(park.id);
    closeDrawer();
    useHoloDeckStore
      .getState()
      .showToast(park ? `已在沙盘中定位：${park.shortName}` : "已关闭项目详情", "info");
    window.setTimeout(() => {
      const scrollable = document.documentElement.scrollHeight > window.innerHeight + 40;
      if (scrollable) {
        document.getElementById("holo-stage")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 80);
  };

  return (
    <div className={s.drawerLayer}>
      <div className={s.drawerBackdrop} onClick={closeDrawer} role="presentation" />
      <aside
        ref={drawerRef}
        className={s.drawer}
        role="dialog"
        aria-modal="true"
        aria-label={drawer === "simulate" ? "推演画布" : "节能托管项目详情"}
        tabIndex={-1}
      >
        <header className={s.drawerHead}>
          <div>
            <span className={s.drawerEyebrow}>{drawer === "simulate" ? "SIMULATION" : "ENERGY HOSTING"}</span>
            <h2 className={s.drawerTitle}>{drawer === "simulate" ? "推演画布 · 参考模拟" : "节能托管项目详情"}</h2>
          </div>
          <button ref={closeBtnRef} type="button" className={s.calloutClose} onClick={closeDrawer} aria-label="关闭抽屉">
            ✕
          </button>
        </header>

        <div className={s.drawerBody}>
          {drawer === "simulate" ? (
            <SimulateContent snapshot={snapshot} overview={overview} loggedIn={loggedIn} />
          ) : hostingProduct ? (
            <HostingContent product={hostingProduct} onLocate={locateOnStage} />
          ) : (
            <div className={s.panelState}>
              <p>未找到该托管项目</p>
              <button type="button" className={s.ghostBtn} onClick={closeDrawer}>
                关闭
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function SimulateContent({
  snapshot,
  overview,
  loggedIn,
}: {
  snapshot: HoloSectorSnapshot | null;
  overview?: Overview;
  loggedIn: boolean;
}) {
  const { signals } = useIntel();
  const selected = useHoloDeckStore((st) => st.selectedSectorKeys);
  const stake = useHoloDeckStore((st) => st.stake);
  const closeDrawer = useHoloDeckStore((st) => st.closeDrawer);

  const odds = snapshot?.odds ?? 1.95;
  const minStake = snapshot?.minStake ?? 100;
  const maxStake = snapshot?.maxStake ?? 50000;
  const stakeSafe = Math.max(minStake, Math.min(maxStake, Number.isFinite(stake) ? stake : minStake));

  // 真实历史基准：仅当已登录、存在已结算记录且历史命中率可用时才计算概率与预期数值
  const settledBets = overview?.sector.settledBets ?? 0;
  const hasHistory = Boolean(overview && settledBets > 0 && Number.isFinite(overview.sector.hitRate));
  const baseRate = hasHistory && overview ? overview.sector.hitRate : null;
  const baseBp = baseRate !== null ? Math.round(baseRate * 10_000) : null;

  const perSector = useMemo(
    () =>
      selected.map((key) => {
        const { shiftBp, contributions } = sectorIntelShiftBp(signals, key);
        return {
          key,
          shiftBp,
          contributions,
          winRateBp: baseBp !== null ? Math.max(0, Math.min(10_000, baseBp + shiftBp)) : null,
        };
      }),
    [selected, signals, baseBp],
  );

  const avgBp =
    baseBp !== null && perSector.length
      ? Math.round(
          perSector.reduce((sum, item) => sum + (item.winRateBp ?? baseBp), 0) / perSector.length,
        )
      : null;
  const p: number | null = avgBp !== null ? Math.max(0, Math.min(1, avgBp / 10_000)) : null;
  const deltaBp = avgBp !== null && baseBp !== null ? avgBp - baseBp : 0;

  const totalStake = selected.length * stakeSafe;
  const winReturn = Math.floor(totalStake * odds);
  const usable = selected.length > 0 && stakeSafe >= minStake;

  const expectedReturn = p !== null ? winReturn * p : null;
  const expectedNet = expectedReturn !== null ? expectedReturn - totalStake : null;

  const grouped = useMemo(() => {
    const signalById = new Map(signals.map((sg) => [sg.id, sg]));
    const map = new Map<
      string,
      {
        id: string;
        title: string;
        impact: "up" | "down" | "flat";
        strength: 1 | 2 | 3;
        shiftBp: number;
        sectors: string[];
        source: string;
        observedAt: string;
      }
    >();
    for (const item of perSector) {
      for (const c of item.contributions) {
        const existing = map.get(c.signalId);
        if (existing) {
          if (!existing.sectors.includes(item.key)) existing.sectors.push(item.key);
          if (Math.abs(c.shiftBp) > Math.abs(existing.shiftBp)) existing.shiftBp = c.shiftBp;
        } else {
          const sg = signalById.get(c.signalId);
          map.set(c.signalId, {
            id: c.signalId,
            title: c.title,
            impact: c.impact,
            strength: c.strength,
            shiftBp: c.shiftBp,
            sectors: [item.key],
            source: SOURCE_LABEL[sg?.source ?? "operator"] ?? "运营情报",
            observedAt: sg?.observedAt ?? "",
          });
        }
      }
    }
    return [...map.values()];
  }, [perSector, signals]);

  const sankeyOption = useMemo<EChartsOption | null>(() => {
    if (p === null || totalStake <= 0) return null;
    const winLabel = `命中返还 ${fmtInt(winReturn)}`;
    const loseLabel = "未中标 0";
    return {
      animation: false,
      series: [
        {
          type: "sankey",
          left: 8,
          right: 8,
          top: 8,
          bottom: 8,
          nodeWidth: 12,
          nodeGap: 16,
          layoutIterations: 0,
          emphasis: { focus: "adjacency" },
          label: { color: "#cfe6ff", fontSize: 10 },
          lineStyle: { color: "gradient", curveness: 0.5, opacity: 0.32 },
          data: [
            { name: "合计保证金", itemStyle: { color: "#38bdf8" } },
            { name: winLabel, itemStyle: { color: "#34d399" } },
            { name: loseLabel, itemStyle: { color: "#f43f5e" } },
          ],
          links: [
            { source: "合计保证金", target: winLabel, value: Math.max(1, Math.round(winReturn * p)) },
            { source: "合计保证金", target: loseLabel, value: Math.max(1, Math.round(totalStake * (1 - p))) },
          ],
        },
      ],
    };
  }, [p, totalStake, winReturn]);

  const sectorCorrectionList = (
    <section className={s.simBlock}>
      <h3 className={s.simBlockTitle}>所选板块 · 情报参考修正（聚合）</h3>
      <ul className={s.simSectorList}>
        {perSector.map((item) => (
          <li key={item.key}>
            <span>{sectorLabel(item.key)}</span>
            <span className={`num ${item.shiftBp >= 0 ? s.txtUp : s.txtDown}`}>
              {item.shiftBp === 0 ? "无修正" : `参考 ${formatSignedBp(item.shiftBp)}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );

  const intelDetailList = (
    <section className={s.simBlock}>
      <h3 className={s.simBlockTitle}>情报贡献明细（含强度 / 来源 / 观测时间）</h3>
      {grouped.length === 0 ? (
        <p className={s.calloutMuted}>所选板块暂无关联情报，未产生情报参考修正。</p>
      ) : (
        <ul className={s.simIntelList}>
          {grouped.map((c) => (
            <li key={c.id} className={s.simIntelItem}>
              <div className={s.simIntelRow}>
                <span className={`${s.impactDot} ${c.impact === "up" ? s.bgUp : s.bgDown}`} aria-hidden />
                <span className={s.simIntelTitle}>{c.title}</span>
                <span className={s.simIntelSectors}>{c.sectors.map(sectorShort).join(" / ")}</span>
                <span className={`num ${c.shiftBp >= 0 ? s.txtUp : s.txtDown}`}>{formatSignedBp(c.shiftBp)}</span>
              </div>
              <div className={s.simIntelMeta}>
                <StrengthDots strength={c.strength} impact={c.impact} />
                <span>强度 {c.strength}/3</span>
                <span>来源 {c.source}</span>
                <span>观测 {formatClock(c.observedAt)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className={s.simWrap}>
      {!usable ? (
        <div className={s.simEmpty}>
          <p className={s.simEmptyTitle}>先在行动台选择板块并填写份额</p>
          <p className={s.simEmptySub}>
            选择 1–5 个板块后，可在这里查看情报参考修正；若账户已有历史命中记录，还会给出基于真实历史的参考概率与预期结果。
          </p>
          <button type="button" className={`${s.primaryBtn} ${s.primaryBtnWide}`} onClick={closeDrawer}>
            回到行动台
          </button>
        </div>
      ) : p === null || avgBp === null ? (
        <>
          <div className={s.simNoBase} role="note">
            <span className={s.simNoBaseTag}>暂无历史命中基准</span>
            <p className={s.simNoBaseTitle}>概率与收益预期暂不展示</p>
            <p className={s.simNoBaseText}>
              参考中标概率 = 本人历史命中率 + 情报参考修正。当前账户暂无已结算的历史命中记录，平台不使用假设概率替代真实数据。
              {loggedIn ? "参与本期竞标并结算后，下一期可查看您的历史命中基准。" : "登录并参与竞标后，系统会按真实历史记录计算。"}
            </p>
          </div>

          <div className={s.simMetrics}>
            <div>
              <span>合计保证金</span>
              <b className="num">{fmtInt(totalStake)}</b>
              <em>
                {selected.length} 个板块 × {fmtInt(stakeSafe)}
              </em>
            </div>
            <div>
              <span>若全部命中可返还</span>
              <b className="num">{fmtInt(winReturn)}</b>
              <em>每份 ×{odds.toFixed(2)}（含本金）</em>
            </div>
            <div>
              <span>关联情报</span>
              <b className="num">{grouped.length}</b>
              <em>条（仅作参考修正）</em>
            </div>
          </div>

          {sectorCorrectionList}
          {intelDetailList}

          <p className={s.simNote}>
            未中标板块的保证金将没收；回报倍数与出清规则由平台统一口径决定，信息仅作展示，不构成收益承诺。
          </p>
          <div className={s.drawerActions}>
            {loggedIn ? (
              <button type="button" className={`${s.primaryBtn} ${s.primaryBtnWide}`} onClick={closeDrawer}>
                去行动台参与竞标
              </button>
            ) : (
              <Link href="/login?next=%2Fsignal" className={`${s.primaryBtn} ${s.primaryBtnWide}`}>
                登录 / 注册后参与竞标
              </Link>
            )}
            <Link href="/invest" className={s.secondaryBtn}>
              前往完整交易台 →
            </Link>
          </div>
        </>
      ) : (
        <>
          <div className={s.simHero}>
            <div>
              <span className={s.simLabel}>参考中标概率</span>
              <span className={`${s.simProb} num`}>{Math.round(p * 100)}%</span>
              <span className={s.simProbSub}>
                本人历史命中率 {Math.round((baseRate ?? 0) * 100)}%（已结算 {settledBets} 笔记录）
                {deltaBp !== 0 ? (
                  <em className={deltaBp > 0 ? s.txtUp : s.txtDown}> · 情报参考 {formatSignedBp(deltaBp)}</em>
                ) : null}
              </span>
            </div>
            <div className={s.simProbRing} style={{ ["--p" as string]: `${Math.round(p * 100)}%` }}>
              <span className="num">{Math.round(p * 100)}</span>
              <i>%</i>
            </div>
          </div>

          <div className={s.simSplit}>
            <div className={`${s.simOutcome} ${s.simWin}`}>
              <span className={s.simOutcomeLabel}>命中 · 返还（含本金）</span>
              <b className="num">{fmtInt(winReturn)} 积分</b>
              <span className={s.simOutcomeSub}>概率 {Math.round(p * 100)}% · 每份 ×{odds.toFixed(2)}</span>
            </div>
            <div className={`${s.simOutcome} ${s.simLose}`}>
              <span className={s.simOutcomeLabel}>未中标</span>
              <b className="num">0 积分</b>
              <span className={s.simOutcomeSub}>概率 {Math.round((1 - p) * 100)}% · 保证金没收</span>
            </div>
          </div>

          <div className={s.simMetrics}>
            <div>
              <span>合计保证金</span>
              <b className="num">{fmtInt(totalStake)}</b>
              <em>
                {selected.length} 个板块 × {fmtInt(stakeSafe)}
              </em>
            </div>
            <div>
              <span>预期返还</span>
              <b className="num">{fmtInt(Math.round(expectedReturn ?? 0))}</b>
              <em>命中返还 × 参考概率</em>
            </div>
            <div>
              <span>预期净收益</span>
              <b className={`num ${(expectedNet ?? 0) >= 0 ? s.txtUp : s.txtDown}`}>
                {(expectedNet ?? 0) >= 0 ? "+" : ""}
                {fmtInt(Math.round(expectedNet ?? 0))}
              </b>
              <em>预期返还 − 合计保证金</em>
            </div>
          </div>

          {sankeyOption ? (
            <section className={s.simBlock}>
              <h3 className={s.simBlockTitle}>资金结果分流（按参考概率加权示意）</h3>
              <div className={s.simFlowWrap}>
                <EChart option={sankeyOption} height={132} />
              </div>
            </section>
          ) : null}

          {sectorCorrectionList}
          {intelDetailList}

          <p className={s.simNote}>
            口径：参考中标概率 = 本人历史命中率（{Math.round((baseRate ?? 0) * 100)}%）+ 情报参考修正（单板块封顶
            ±15%）；预期净收益 = 命中返还 × 参考概率 − 合计保证金。以上为参考模拟，实际结算由平台出清引擎决定。
          </p>
          <div className={s.drawerActions}>
            <button type="button" className={`${s.primaryBtn} ${s.primaryBtnWide}`} onClick={closeDrawer}>
              回到行动台继续提交
            </button>
            <Link href="/invest" className={s.secondaryBtn}>
              前往完整交易台 →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

function HostingContent({ product: p, onLocate }: { product: HostingCard; onLocate: () => void }) {
  const { signals } = useIntel();
  const closeDrawer = useHoloDeckStore((st) => st.closeDrawer);
  const related = useMemo(
    () => signals.filter((sg) => contributesToHosting(sg, p.code) && sg.impact !== "flat"),
    [signals, p.code],
  );
  const scenario = useMemo(
    () => adjustHostingScenario(signals, { scenario: "met" }, { hostingCode: p.code }),
    [signals, p.code],
  );
  const downNotes = related.filter((sg) => sg.impact === "down");

  return (
    <div className={s.hostingDrawer}>
      <div className={s.hostingDrawerHero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={coverOf(p.code, p.name)} alt={`${p.name} 项目示意图`} className={s.hostingDrawerCover} />
        <div className={s.hostingDrawerHeroText}>
          <Pill tone={p.status === "funding" ? "green" : "cyan"}>{HOSTING_STATUS_TEXT[p.status] ?? p.status}</Pill>
          <h3>{p.name}</h3>
          <p>{p.siteName}</p>
        </div>
      </div>

      {p.tagline ? <p className={s.hostingDrawerTagline}>{p.tagline}</p> : null}

      <div className={s.hostingDrawerStats}>
        <div>
          <span>目标节能率</span>
          <b className="num">{p.targetRatePct}%</b>
        </div>
        <div>
          <span>投资人分成</span>
          <b className="num">{p.investorSharePct}%</b>
        </div>
        <div>
          <span>托管期限</span>
          <b className="num">{p.termDays} 天</b>
        </div>
        <div>
          <span>起投金额</span>
          <b className="num">{fmtInt(p.minAmount)}</b>
        </div>
        <div>
          <span>理论年化</span>
          <b className={`num ${s.txtGreen}`}>{p.estimatedAnnualPct}%</b>
        </div>
        <div>
          <span>剩余额度</span>
          <b className="num">{fmtInt(p.remaining)}</b>
        </div>
      </div>

      <div className={s.hostingDrawerProgress}>
        <div className={s.hostingDrawerProgressHead}>
          <span>募集进度</span>
          <span className="num">
            {fmtInt(p.raised)} / {fmtInt(p.totalQuota)} 积分（{Math.round(p.progressBp) / 100}%）
          </span>
        </div>
        <div className={s.progressTrack}>
          <span className={s.progressFill} style={{ width: `${Math.max(2, Math.min(100, p.progressBp / 100))}%` }} />
        </div>
      </div>

      <section className={s.simBlock}>
        <h3 className={s.simBlockTitle}>情报参考提示</h3>
        {related.length === 0 ? (
          <p className={s.calloutMuted}>该项目暂无关联情报；KPI 情景按平台考核口径为准。</p>
        ) : (
          <ul className={s.simIntelList}>
            {related.map((sg) => (
              <li key={sg.id} className={s.simIntelItem}>
                <div className={s.simIntelRow}>
                  <span className={`${s.impactDot} ${sg.impact === "up" ? s.bgUp : s.bgDown}`} aria-hidden />
                  <span className={s.simIntelTitle}>{sg.title}</span>
                  <StrengthDots strength={sg.strength} impact={sg.impact} />
                </div>
                <div className={s.simIntelMeta}>
                  <span>来源 {SOURCE_LABEL[sg.source] ?? "运营情报"}</span>
                  <span>观测 {formatClock(sg.observedAt)}</span>
                  <span>强度 {sg.strength}/3</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {scenario.scenario !== "met" ? (
          <p className={s.calloutWarn}>KPI 情景建议：100% 达标 → 接近达标（仅参考，实际以月度考核为准）</p>
        ) : null}
        {downNotes.length > 0 ? <p className={s.calloutMuted}>{scenario.costNote}</p> : null}
      </section>

      <p className={s.simNote}>
        预计年化为按目标节能率、投资人分成与期限的理论测算，不构成收益承诺；分红来自真实节约电费与月度 KPI
        考核，本金到期返还。
      </p>

      <div className={s.drawerActions}>
        <Link href={`/invest/hosting/${p.code}`} className={`${s.primaryBtn} ${s.primaryBtnWide}`}>
          查看并认购 →
        </Link>
        <button type="button" className={s.secondaryBtn} onClick={onLocate}>
          在沙盘中定位
        </button>
        <button type="button" className={s.secondaryBtn} onClick={closeDrawer}>
          关闭
        </button>
      </div>
    </div>
  );
}
