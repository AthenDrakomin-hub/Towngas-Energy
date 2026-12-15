"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import s from "./holo.module.css";
import { Pill, StrengthDots, formatClock } from "./ui";
import { useIntel } from "@/components/invest/world-intel-context";
import {
  SOURCE_LABEL,
  adjustHostingScenario,
  contributesToHosting,
} from "@/lib/world-intel";
import { fmtInt } from "@/lib/format";
import { HOSTING_STATUS_TEXT, findParkByHostingCode } from "./scene-data";
import { useHoloDeckStore } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import type { HostingCard } from "@/components/invest/types";
import { coverOf } from "@/components/invest/ProjectCover";

/** 全息舱右侧抽屉：只保留节能托管项目详情（推演画布已移除） */
export function HoloDrawer({ hosting }: { hosting: HostingCard[] }) {
  const drawer = useHoloDeckStore((st) => st.drawer);
  const drawerHostingCode = useHoloDeckStore((st) => st.drawerHostingCode);
  const closeDrawer = useHoloDeckStore((st) => st.closeDrawer);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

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

  const hostingProduct = hosting.find((p) => p.code === drawerHostingCode) ?? null;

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
        aria-label="节能托管项目详情"
        tabIndex={-1}
      >
        <header className={s.drawerHead}>
          <div>
            <span className={s.drawerEyebrow}>ENERGY HOSTING</span>
            <h2 className={s.drawerTitle}>节能托管项目详情</h2>
          </div>
          <button ref={closeBtnRef} type="button" className={s.calloutClose} onClick={closeDrawer} aria-label="关闭抽屉">
            ✕
          </button>
        </header>

        <div className={s.drawerBody}>
          {hostingProduct ? (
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
        <h3 className={s.simBlockTitle}>情报参考提示（仅展示，不影响开奖与结算）</h3>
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
