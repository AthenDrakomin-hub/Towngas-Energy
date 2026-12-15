"use client";

import { useRef } from "react";
import Link from "next/link";
import s from "./holo.module.css";
import { Pill, StrengthDots, formatClock, formatSignedBp } from "./ui";
import {
  CATEGORY_LABEL,
  SHIFT_BP_BY_STRENGTH,
  SOURCE_LABEL,
  adjustHostingScenario,
  type WorldIntelSignal,
} from "@/lib/world-intel";
import {
  HOLO_HUBS,
  HOLO_SECTORS,
  HOSTING_STATUS_TEXT,
  type ParkLive,
} from "./scene-data";
import { useHoloDeckStore } from "./store";
import { useFocusTrap } from "./useFocusTrap";

function scrollIfFlow(id: string) {
  if (typeof document === "undefined") return;
  const scrollable = document.documentElement.scrollHeight > window.innerHeight + 40;
  if (!scrollable) return;
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function NodeCallout({
  signals,
  parks,
  maxPicks,
}: {
  signals: WorldIntelSignal[];
  parks: ParkLive[];
  maxPicks: number;
}) {
  const focusedSignalId = useHoloDeckStore((st) => st.focusedSignalId);
  const focusedNodeId = useHoloDeckStore((st) => st.focusedNodeId);
  const clearFocus = useHoloDeckStore((st) => st.clearFocus);
  const addSector = useHoloDeckStore((st) => st.addSector);
  const selectedSectorKeys = useHoloDeckStore((st) => st.selectedSectorKeys);
  const showToast = useHoloDeckStore((st) => st.showToast);
  const drawer = useHoloDeckStore((st) => st.drawer);
  const calloutRef = useRef<HTMLDivElement | null>(null);

  // 抽屉打开时暂停浮卡及其焦点陷阱，避免双 dialog / 双 trap 并发
  const open = Boolean(focusedSignalId || focusedNodeId) && drawer === "none";
  useFocusTrap(open, calloutRef, { onEscape: clearFocus });

  if (!open) return null;

  if (focusedSignalId) {
    const sg = signals.find((x) => x.id === focusedSignalId);
    if (!sg) return null;
    const bp = (sg.impact === "up" ? 1 : -1) * SHIFT_BP_BY_STRENGTH[sg.strength];
    const relatedKeys = HOLO_SECTORS.filter(
      (x) => sg.sectorKeys.includes(x.key) || sg.sectorKeys.includes("all"),
    );
    const hostingDetails = (sg.hostingCodes ?? [])
      .map((code) => {
        const park = parks.find((p) => p.hostingCode === code);
        if (!park?.product) return null;
        const scenario = adjustHostingScenario(signals, { scenario: "met" }, { hostingCode: code });
        return { park, product: park.product, scenario };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const addRelated = () => {
      let added = 0;
      for (const item of relatedKeys) {
        if (selectedSectorKeys.includes(item.key)) continue;
        if (addSector(item.key, maxPicks)) added += 1;
        else break;
      }
      if (added > 0) {
        showToast(`已将 ${added} 个相关板块加入行动台`, "success");
      } else if (relatedKeys.every((x) => selectedSectorKeys.includes(x.key))) {
        showToast("相关板块已在行动台选中", "info");
      } else {
        showToast(`每期最多选 ${maxPicks} 个板块，已满`, "warning");
      }
      scrollIfFlow("holo-tradedock");
    };

    const goDock = () => {
      scrollIfFlow("holo-tradedock");
    };

    return (
      <div ref={calloutRef} tabIndex={-1} className={s.callout} role="dialog" aria-label="情报详情">
        <div className={s.calloutTop}>
          <span className={s.calloutEyebrow}>
            <span className={`${s.catChip} ${s[`cat_${sg.category}`] ?? s.cat_energy}`}>{CATEGORY_LABEL[sg.category]}</span>
            情报详情 · {SOURCE_LABEL[sg.source]}
          </span>
          <button type="button" className={s.calloutClose} onClick={clearFocus} aria-label="关闭情报详情">
            ✕
          </button>
        </div>
        <h3 className={s.calloutTitle}>{sg.title}</h3>
        <div className={s.calloutMeta}>
          <span>{sg.region}</span>
          <StrengthDots strength={sg.strength} impact={sg.impact} />
          <span className={s.calloutTime}>观测 {formatClock(sg.observedAt)}</span>
        </div>
        <p className={s.calloutSummary}>{sg.summary}</p>

        {sg.impact !== "flat" ? (
          <div className={s.calloutBlock}>
            <div className={s.calloutBlockTitle}>
              对板块竞标 · 参考修正（强度 {sg.strength}/3 · 来源 {SOURCE_LABEL[sg.source]} · 观测{" "}
              {formatClock(sg.observedAt)}）
            </div>
            {relatedKeys.length > 0 ? (
              relatedKeys.map((item) => (
                <div key={item.key} className={s.calloutRow}>
                  <span className={s.calloutRowLabel}>{item.label}</span>
                  <span className={`${s.calloutRowVal} ${bp >= 0 ? s.txtUp : s.txtDown}`}>
                    {formatSignedBp(bp)}
                    <span className={s.calloutRowHint}>仅参考</span>
                  </span>
                </div>
              ))
            ) : (
              <p className={s.calloutMuted}>该情报未关联具体板块</p>
            )}
          </div>
        ) : null}

        {hostingDetails.length > 0 ? (
          <div className={s.calloutBlock}>
            <div className={s.calloutBlockTitle}>关联节能托管</div>
            {hostingDetails.slice(0, 2).map(({ park, product, scenario }) => (
              <div key={product.code} className={s.calloutHosting}>
                <div className={s.calloutRow}>
                  <span className={s.calloutRowLabel}>{park.name}</span>
                  <span className={s.calloutRowVal}>
                    {adjustScenarioText(scenario.scenario)}
                  </span>
                </div>
                {scenario.costNote ? <p className={s.calloutMuted}>{scenario.costNote}</p> : null}
              </div>
            ))}
          </div>
        ) : null}

        <p className={s.calloutNote}>
          来源：{SOURCE_LABEL[sg.source]} · {formatClock(sg.observedAt)} 观测 · 参考建议，不影响实际结算与考核
        </p>

        <div className={s.calloutActions}>
          {relatedKeys.length > 0 ? (
            <button type="button" className={s.primaryBtn} onClick={addRelated}>
              将相关板块加入选择
            </button>
          ) : null}
          <button type="button" className={s.ghostBtn} onClick={goDock}>
            在行动台查看
          </button>
          <Link href="/world" className={s.ghostBtn}>
            更多情报 →
          </Link>
        </div>
      </div>
    );
  }

  if (focusedNodeId) {
    const park = parks.find((p) => p.id === focusedNodeId);
    if (park) {
      const product = park.product;
      const related = product
        ? signals.filter((sg) => (sg.hostingCodes ?? []).includes(product.code) && sg.impact !== "flat")
        : [];
      const scenario = product
        ? adjustHostingScenario(signals, { scenario: "met" }, { hostingCode: product.code })
        : null;
      return (
        <div ref={calloutRef} tabIndex={-1} className={s.callout} role="dialog" aria-label="园区节点详情">
          <div className={s.calloutTop}>
            <span className={s.calloutEyebrow}>
              <Pill tone={park.kind === "hq" ? "cyan" : product?.status === "funding" ? "green" : "cyan"}>
                {park.kind === "hq" ? "总部节点" : product ? HOSTING_STATUS_TEXT[product.status] ?? product.status : "园区节点"}
              </Pill>
              {park.region}
            </span>
            <button type="button" className={s.calloutClose} onClick={clearFocus} aria-label="关闭节点详情">
              ✕
            </button>
          </div>
          <h3 className={s.calloutTitle}>{park.name}</h3>
          <p className={s.calloutSummary}>{park.description}</p>

          {product ? (
            <>
              <div className={s.calloutProductName}>{product.name}</div>
              <div className={s.calloutStats}>
                <div>
                  <span>目标节能率</span>
                  <b className="num">{product.targetRatePct}%</b>
                </div>
                <div>
                  <span>投资人分成</span>
                  <b className="num">{product.investorSharePct}%</b>
                </div>
                <div>
                  <span>托管期限</span>
                  <b className="num">{product.termDays} 天</b>
                </div>
                <div>
                  <span>理论年化</span>
                  <b className="num">{product.estimatedAnnualPct}%</b>
                </div>
              </div>
              <div className={s.calloutProgress}>
                <div className={s.calloutProgressHead}>
                  <span>募集进度</span>
                  <span className="num">{Math.round(product.progressBp) / 100}%</span>
                </div>
                <div className={s.progressTrack}>
                  <span
                    className={s.progressFill}
                    style={{ width: `${Math.max(2, Math.min(100, product.progressBp / 100))}%` }}
                  />
                </div>
              </div>
              {scenario && scenario.scenario !== "met" ? (
                <p className={s.calloutWarn}>情报情景建议：100% 达标 → 接近达标（仅参考）</p>
              ) : null}
              {related.length > 0 ? (
                <div className={s.calloutBlock}>
                  <div className={s.calloutBlockTitle}>关联情报</div>
                  {related.slice(0, 2).map((sg) => (
                    <div key={sg.id} className={s.calloutIntelLine}>
                      <span className={`${s.impactDot} ${sg.impact === "up" ? s.bgUp : s.bgDown}`} aria-hidden />
                      <span>{sg.title}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              <p className={s.calloutNote}>预计年化为理论测算，不构成收益承诺；实际分成以月度考核为准。</p>
              <div className={s.calloutActions}>
                <Link href={`/invest/hosting/${product.code}`} className={s.primaryBtn}>
                  查看并认购 →
                </Link>
                <button type="button" className={s.ghostBtn} onClick={clearFocus}>
                  关闭
                </button>
              </div>
            </>
          ) : (
            <>
              <p className={s.calloutMuted}>香港总部为全球能源投资与交易结算节点，可前往完整交易台查看全部托管项目。</p>
              <div className={s.calloutActions}>
                <Link href="/invest" className={s.primaryBtn}>
                  查看全部托管 →
                </Link>
                <button type="button" className={s.ghostBtn} onClick={clearFocus}>
                  关闭
                </button>
              </div>
            </>
          )}
        </div>
      );
    }

    const hub = focusedNodeId ? findHub(focusedNodeId) : null;
    if (!hub) return null;
    return (
      <div ref={calloutRef} tabIndex={-1} className={s.callout} role="dialog" aria-label="枢纽节点详情">
        <div className={s.calloutTop}>
          <span className={s.calloutEyebrow}>
            <Pill tone="cyan">{hub.region ?? "全球枢纽"}</Pill>
            节点详情
          </span>
          <button type="button" className={s.calloutClose} onClick={clearFocus} aria-label="关闭节点详情">
            ✕
          </button>
        </div>
        <h3 className={s.calloutTitle}>{hub.name}</h3>
        <p className={s.calloutSummary}>{hub.description}</p>
        <p className={s.calloutMuted}>枢纽节点用于展示全球能源与资本流向；点击左侧情报或地球热点查看对板块的参考影响。</p>
        <div className={s.calloutActions}>
          <button type="button" className={s.ghostBtn} onClick={clearFocus}>
            关闭
          </button>
        </div>
      </div>
    );
  }

  return null;
}

function adjustScenarioText(scenario: "met" | "near" | "miss"): string {
  if (scenario === "met") return "100% 达标情景";
  if (scenario === "near") return "建议 ≥80% 达标";
  return "关注未达标风险";
}

function findHub(id: string) {
  return HOLO_HUBS.find((h) => h.id === id) ?? null;
}
