"use client";

import { useState } from "react";
import Link from "next/link";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";
import styles from "./hosting-list.module.css";
import { HoloPageShell } from "./HoloPageShell";
import { HoloPanel, Pill, SkeletonRows } from "./ui";
import { useCatalog } from "@/components/invest/hooks";
import { HOSTING_STATUS_TEXT } from "./scene-data";
import { fmtInt } from "@/lib/format";
import type { HostingCard } from "@/components/invest/types";
import { AppIcon } from "@/components/AppIcon";
import { coverOf } from "@/components/invest/ProjectCover";

function badgeOf(code: string, name: string): string {
  const hay = `${code} ${name}`;
  if (/HZ|空调|冷站|群控/i.test(hay)) return "空调";
  if (/PUMP|泵|变频/i.test(hay)) return "水泵";
  if (/ROOF|光伏|储能/i.test(hay)) return "光储";
  return "节能";
}

const RISK_TEXT: Record<string, string> = { low: "低风险", mid: "中风险", high: "高风险" };

function statusTone(status: string): "green" | "cyan" | "amber" | "mute" {
  if (status === "funding") return "green";
  if (status === "running") return "cyan";
  if (status === "terminated") return "amber";
  return "mute";
}

function sortProjects(list: HostingCard[]): HostingCard[] {
  const order: Record<string, number> = { funding: 0, running: 1, matured: 2, terminated: 3 };
  return [...list].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.id - b.id);
}

const STATUS_TABS = [
  { key: "all", label: "全部" },
  { key: "funding", label: "募集中" },
  { key: "running", label: "运行中" },
  { key: "ended", label: "已到期/终止" },
] as const;

type StatusTab = (typeof STATUS_TABS)[number]["key"];
type SortKey = "default" | "annual" | "progress" | "term";

export function HostingListPage() {
  const catalog = useCatalog();
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [sortBy, setSortBy] = useState<SortKey>("default");
  const products = sortProjects(catalog.data?.hosting ?? []);
  const funding = products.filter((p) => p.status === "funding").length;
  const raised = products.reduce((sum, p) => sum + (Number(p.raised) || 0), 0);
  const quota = products.reduce((sum, p) => sum + (Number(p.totalQuota) || 0), 0);
  const visibleProducts = products
    .filter((p) => {
      if (statusTab === "all") return true;
      if (statusTab === "ended") return p.status === "matured" || p.status === "terminated";
      return p.status === statusTab;
    })
    .sort((a, b) => {
      if (sortBy === "annual") return Number(b.estimatedAnnualPct) - Number(a.estimatedAnnualPct);
      if (sortBy === "progress") return Number(b.progressBp) - Number(a.progressBp);
      if (sortBy === "term") return Number(a.termDays) - Number(b.termDays);
      return 0;
    });

  return (
    <HoloPageShell active="hosting">
      <div className={`${sub.pageHead} ${styles.pageHead}`}>
        <div>
          <span className={sub.eyebrow}>ENERGY HOSTING · EMC PROJECTS</span>
          <h1 className={sub.pageTitle}>节能托管</h1>
          <p className={sub.pageDesc}>
            港华能源面向零碳智慧工业园区与低碳工厂的合同能源管理（EMC）及能源费用托管项目：按计划逐日推进募集，到期按规则返还认购本金，节能效益按月度考核分享。
          </p>
        </div>
        <div className={sub.headActions}>
          <Link href="/me" className={holo.secondaryBtn}>
            <AppIcon name="wallet" size={14} />
            我的托管持仓
          </Link>
        </div>
      </div>

      <div className={sub.statGrid}>
        <div className={sub.statCard}>
          <div className={sub.statLabel}><AppIcon name="hosting" size={13} />托管项目</div>
          <div className={`${sub.statValue} num`}>{catalog.isLoading ? "—" : products.length}</div>
          <div className={sub.statSub}>零碳智慧工业园区与低碳工厂节能改造项目</div>
        </div>
        <div className={sub.statCard}>
          <div className={sub.statLabel}><AppIcon name="leaf" size={13} />募集中</div>
          <div className={`${sub.statValue} num`}>{catalog.isLoading ? "—" : funding}</div>
          <div className={sub.statSub}>当前可参与认购</div>
        </div>
        <div className={sub.statCard}>
          <div className={sub.statLabel}><AppIcon name="coin" size={13} />累计已募集</div>
          <div className={`${sub.statValue} num`}>{catalog.isLoading ? "—" : fmtInt(raised)}</div>
          <div className={sub.statSub}>额度</div>
        </div>
        <div className={sub.statCard}>
          <div className={sub.statLabel}><AppIcon name="trend" size={13} />项目总规模</div>
          <div className={`${sub.statValue} num`}>{catalog.isLoading ? "—" : fmtInt(quota)}</div>
          <div className={sub.statSub}>
            {catalog.isLoading || quota <= 0 ? "—" : `整体进度 ${((raised / quota) * 100).toFixed(1)}%`}
          </div>
        </div>
      </div>

      <HoloPanel
        title="托管项目列表"
        en="EMC PROJECTS"
        right={<Pill tone="cyan">{visibleProducts.length} / {products.length} 个项目</Pill>}
      >
        <div className={styles.filterBar}>
          <div className={styles.filterTabs} role="group" aria-label="项目状态筛选">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`${styles.filterTab} ${statusTab === tab.key ? styles.filterTabActive : ""}`}
                aria-pressed={statusTab === tab.key}
                onClick={() => setStatusTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <select
            aria-label="项目排序"
            className={styles.sortSelect}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <option value="default">默认排序</option>
            <option value="annual">年效益参考最高</option>
            <option value="progress">募集进度最高</option>
            <option value="term">托管期限最短</option>
          </select>
        </div>

        {catalog.isLoading && products.length === 0 ? (
          <SkeletonRows rows={4} />
        ) : catalog.error && products.length === 0 ? (
          <div className={styles.emptyState}>
            托管项目读取失败
            <br />
            <button type="button" className={holo.textLinkBtn} onClick={() => void catalog.refetch()}>
              重试
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className={styles.emptyState}>暂无节能托管项目，敬请期待。</div>
        ) : visibleProducts.length === 0 ? (
          <div className={styles.emptyState}>
            当前筛选条件下暂无项目。
            <br />
            <button type="button" className={holo.textLinkBtn} onClick={() => setStatusTab("all")}>
              查看全部项目
            </button>
          </div>
        ) : (
          <div className={styles.grid}>
            {visibleProducts.map((p) => {
              const pct = Math.max(2, Math.min(100, (Number(p.progressBp) || 0) / 100));
              return (
                <Link key={p.id} href={`/invest/hosting/${p.code}`} className={styles.card}>
                  <div className={styles.cardMedia}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className={styles.cardMediaImg}
                      src={coverOf(p.code, p.name)}
                      alt={`${p.name} 项目实景`}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className={styles.cardTop}>
                    <span className={styles.badge} aria-hidden>
                      {badgeOf(p.code, p.name)}
                    </span>
                    <span className={styles.cardTitleWrap}>
                      <h2 className={styles.cardTitle} title={p.name}>
                        {p.name}
                      </h2>
                      <div className={styles.cardSite}>
                        {p.siteName} · {p.code}
                      </div>
                    </span>
                    <span className={styles.cardStatus}>
                      <Pill tone={statusTone(p.status)}>{HOSTING_STATUS_TEXT[p.status] ?? p.status}</Pill>
                    </span>
                  </div>

                  <p className={styles.tagline}>{p.tagline}</p>

                  <div className={styles.progressBlock}>
                    <div className={styles.progressHead}>
                      <span>
                        已募集 {fmtInt(p.raised)} / {fmtInt(p.totalQuota)} 额度
                      </span>
                      <span className={`${styles.progressPct} num`}>{(Number(p.progressBp) / 100).toFixed(2)}%</span>
                    </div>
                    <div className={styles.progressTrack}>
                      <span className={styles.progressFill} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className={styles.metrics}>
                    <div className={styles.metric}>
                      <span className={styles.metricLabel}>目标节能率</span>
                      <span className={`${styles.metricValue} num`}>{p.targetRatePct}%</span>
                    </div>
                    <div className={styles.metric}>
                      <span className={styles.metricLabel}>效益分享</span>
                      <span className={`${styles.metricValue} num`}>{p.investorSharePct}%</span>
                    </div>
                    <div className={styles.metric}>
                      <span className={styles.metricLabel}>托管期限</span>
                      <span className={`${styles.metricValue} num`}>{p.termDays} 天</span>
                    </div>
                    <div className={styles.metric}>
                      <span className={styles.metricLabel}>年效益参考</span>
                      <span className={`${styles.metricValue} ${styles.metricUp} num`}>{p.estimatedAnnualPct}%</span>
                    </div>
                  </div>

                  <div className={styles.cardFoot}>
                    <span>
                      起投 {fmtInt(p.minAmount)} 额度 · 剩余额度 {fmtInt(p.remaining)} 额度 · {RISK_TEXT[p.riskLevel] ?? "中风险"}
                    </span>
                    <span className={styles.cardCta}><AppIcon name="arrowRight" size={13} />查看项目详情</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </HoloPanel>

      <HoloPanel title="参与说明" en="HOW IT WORKS">
        <div className={styles.rules}>
          <div className={styles.ruleItem}>
            <div className={styles.ruleTitle}>合同能源管理（EMC）</div>
            <p className={styles.ruleDesc}>面向零碳智慧工业园区与低碳工厂的节能改造、能源费用托管项目，按项目份额参与，募集满额后转入运行。</p>
          </div>
          <div className={styles.ruleItem}>
            <div className={styles.ruleTitle}>月度节能考核</div>
            <p className={styles.ruleDesc}>按目标节能率与实际节能率对应的考核档位，计算当月节能效益分享。</p>
          </div>
          <div className={styles.ruleItem}>
            <div className={styles.ruleTitle}>到期与额度说明</div>
            <p className={styles.ruleDesc}>认购本金到期按项目规则返还至账户额度，节能效益按月度考核结果分享。</p>
          </div>
        </div>
        <p className={styles.note}>
          年效益参考按目标节能率、约定分享比例与托管期限测算；实际效益分享以月度考核结果为准。
        </p>
      </HoloPanel>
    </HoloPageShell>
  );
}
