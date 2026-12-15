"use client";

import Link from "next/link";
import s from "./holo.module.css";
import { HoloPanel, Pill, SkeletonRows } from "./ui";
import { useIntel } from "@/components/invest/world-intel-context";
import { contributesToHosting } from "@/lib/world-intel";
import { HOSTING_STATUS_TEXT, findParkByHostingCode } from "./scene-data";
import { useHoloDeckStore } from "./store";
import type { HostingCard } from "@/components/invest/types";

function hostingBadge(code: string, name: string): string {
  const hay = `${code} ${name}`;
  if (/HZ|空调|冷站|群控/i.test(hay)) return "空调";
  if (/PUMP|泵|变频/i.test(hay)) return "水泵";
  if (/ROOF|光伏|储能/i.test(hay)) return "光储";
  return "节能";
}

export function HostingRadarPanel({
  hosting,
  loading,
  error,
  onRetry,
}: {
  hosting: HostingCard[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const { signals } = useIntel();
  const focusedNodeId = useHoloDeckStore((st) => st.focusedNodeId);
  const focusNode = useHoloDeckStore((st) => st.focusNode);
  const openDrawer = useHoloDeckStore((st) => st.openDrawer);

  const open = (p: HostingCard) => {
    const park = findParkByHostingCode(p.code);
    if (park) focusNode(park.id);
    openDrawer("hosting", p.code);
  };

  return (
    <HoloPanel
      id="holo-hosting"
      title="节能托管项目雷达"
      en="EMC"
      className="panelHosting"
      right={<span className={s.tradeCount}>{hosting.length} 个项目</span>}
      bodyClassName={s.hostingBody}
    >
      {loading && hosting.length === 0 ? (
        <SkeletonRows rows={3} />
      ) : error && hosting.length === 0 ? (
        <div className={s.panelState}>
          <p>托管项目读取失败</p>
          <button type="button" className={s.ghostBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : hosting.length === 0 ? (
        <div className={s.panelState}>
          <p>暂无募集中或运行中的托管项目</p>
        </div>
      ) : (
        <div className={s.hostingList} role="list">
          {hosting.slice(0, 4).map((p) => {
            const park = findParkByHostingCode(p.code);
            const active = Boolean(park && focusedNodeId === park.id);
            const rel = signals.filter((sg) => contributesToHosting(sg, p.code));
            const hasDown = rel.some((sg) => sg.impact === "down");
            const hasUp = rel.some((sg) => sg.impact === "up");
            return (
              <button
                key={p.code}
                type="button"
                role="listitem"
                onClick={() => open(p)}
                className={`${s.hostingRow} ${active ? s.hostingRowActive : ""}`}
                title={`${p.name} · 点击查看详情与认购入口`}
              >
                <span className={`${s.hostingThumb} ${s.hostingThumbBadge}`} aria-hidden>
                  {hostingBadge(p.code, p.name)}
                </span>
                <span className={s.hostingMain}>
                  <span className={s.hostingTop}>
                    <span className={s.hostingName}>{p.name}</span>
                    <span className={`${s.hostingPct} num`}>{Math.round(p.progressBp) / 100}%</span>
                  </span>
                  <span className={s.progressTrack}>
                    <span
                      className={s.progressFill}
                      style={{ width: `${Math.max(2, Math.min(100, p.progressBp / 100))}%` }}
                    />
                  </span>
                  <span className={s.hostingMeta}>
                    <span>目标 {p.targetRatePct}%</span>
                    <span>分成 {p.investorSharePct}%</span>
                    <span>{p.termDays} 天</span>
                    <span className={s.hostingStatus}>{HOSTING_STATUS_TEXT[p.status] ?? p.status}</span>
                    {hasDown ? <span className={s.hostRisk}>情报风险</span> : null}
                    {!hasDown && hasUp ? <span className={s.hostUp}>情报利好</span> : null}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className={s.hostingFoot}>
        {error && hosting.length > 0 ? (
          <button type="button" className={`${s.textLinkBtn} ${s.txtWarn}`} onClick={onRetry}>
            托管数据可能过期 · 重试
          </button>
        ) : (
          <span>点击项目查看详情 / 认购入口</span>
        )}
        <Link href="/invest?tab=hosting" className={s.textLink}>
          完整交易台 →
        </Link>
      </div>
    </HoloPanel>
  );
}
