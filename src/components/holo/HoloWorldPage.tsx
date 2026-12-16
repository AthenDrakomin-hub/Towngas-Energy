"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";
import { HoloPageShell } from "./HoloPageShell";
import { HoloPanel, Pill, StrengthDots, formatClock } from "./ui";
import { GlobeCanvas } from "./GlobeCanvas";
import { IntelProvider, useIntel } from "@/components/invest/world-intel-context";
import { useCatalog } from "@/components/invest/hooks";
import { AppIcon } from "@/components/AppIcon";
import {
  CATEGORY_LABEL,
  IMPACT_LABEL,
  SOURCE_LABEL,
  type WorldIntelSignal,
} from "@/lib/world-intel";
import {
  HOLO_HUBS,
  HOLO_SECTORS,
  HOSTING_STATUS_TEXT,
  mergeParks,
  sectorShort,
} from "./scene-data";
import { fmtInt } from "@/lib/format";

type Layers = { flow: boolean; capital: boolean; risk: boolean; parks: boolean };

const LAYER_ITEMS: { key: keyof Layers; label: string }[] = [
  { key: "flow", label: "能源流" },
  { key: "capital", label: "资金流" },
  { key: "risk", label: "风险热力" },
  { key: "parks", label: "园区节点" },
];

function toneClass(impact: WorldIntelSignal["impact"]): string {
  return impact === "up" ? sub.up : impact === "down" ? sub.down : sub.muted;
}

function WorldContent() {
  const { signals, source, degraded, generatedAt } = useIntel();
  const catalog = useCatalog();
  const hosting = catalog.data?.hosting;
  const parks = useMemo(() => mergeParks(hosting), [hosting]);

  const [focusedSignalId, setFocusedSignalId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [layers, setLayers] = useState<Layers>({ flow: true, capital: true, risk: true, parks: true });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || window.innerWidth < 1200) setAutoRotate(false);
  }, []);

  const focusedSignal = focusedSignalId ? signals.find((x) => x.id === focusedSignalId) ?? null : null;
  const focusedNode = focusedNodeId
    ? [...parks, ...HOLO_HUBS].find((n) => n.id === focusedNodeId) ?? null
    : null;
  const focusedPark = focusedNodeId ? parks.find((p) => p.id === focusedNodeId) ?? null : null;

  const stats = useMemo(() => {
    const up = signals.filter((x) => x.impact === "up").length;
    const down = signals.filter((x) => x.impact === "down").length;
    const sectorSet = new Set<string>();
    for (const s of signals) {
      for (const key of s.sectorKeys) if (key !== "all") sectorSet.add(key);
    }
    return { total: signals.length, up, down, sectors: sectorSet.size };
  }, [signals]);

  const linkedHosting = useMemo(() => {
    if (!focusedSignal) return [];
    return (focusedSignal.hostingCodes ?? [])
      .map((code) => hosting?.find((p) => p.code === code) ?? null)
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [focusedSignal, hosting]);

  const selectSignal = (id: string) => {
    setFocusedSignalId((prev) => (prev === id ? null : id));
    setFocusedNodeId(null);
  };

  const selectNode = (id: string) => {
    setFocusedNodeId((prev) => (prev === id ? null : id));
    setFocusedSignalId(null);
  };

  const sourceLabel = source === "static" || degraded ? "行业情报" : source === "mixed" ? "综合情报" : "实时情报";

  return (
    <HoloPageShell active="world">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>WORLD INTELLIGENCE · INDUSTRY INSIGHTS</span>
          <h1 className={sub.pageTitle}>全球情报</h1>
          <p className={sub.pageDesc}>
            港华能源全球能源与政策情报：航运、地缘、能源与政策信息叠加全球能源地图；点击情报或节点查看详情。
            情报仅作零碳智慧园区能源运营与行业研究背景参考，不参与 10 选 5 竞标结果判定，也不改变节能托管考核结算。
          </p>
        </div>
        <div className={sub.headActions}>
          <Pill tone={source === "static" || degraded ? "amber" : "green"}>{sourceLabel}</Pill>
          <span className={`${sub.muted} ${sub.mono}`} style={{ fontSize: 10 }}>
            更新 {generatedAt ? formatClock(generatedAt) : "--:--"}
          </span>
          <Link href="/signal" className={holo.secondaryBtn}>
            <AppIcon name="arrowLeft" size={13} />
            返回运营总览
          </Link>
        </div>
      </div>

      <div className={sub.statGrid}>
        <div className={sub.statCard}>
          <div className={sub.statLabel}>有效情报</div>
          <div className={`${sub.statValue} num`}>{stats.total}</div>
          <div className={sub.statSub}>情报实时汇总</div>
        </div>
        <div className={sub.statCard}>
          <div className={sub.statLabel}>利好情报</div>
          <div className={`${sub.statValue} num ${sub.up}`}>{stats.up}</div>
          <div className={sub.statSub}>偏正面 / 关注机会</div>
        </div>
        <div className={sub.statCard}>
          <div className={sub.statLabel}>风险情报</div>
          <div className={`${sub.statValue} num ${sub.down}`}>{stats.down}</div>
          <div className={sub.statSub}>偏负面 / 关注风险</div>
        </div>
        <div className={sub.statCard}>
          <div className={sub.statLabel}>覆盖板块</div>
          <div className={`${sub.statValue} num`}>{stats.sectors}</div>
          <div className={sub.statSub}>10 选 5 概念板块关联</div>
        </div>
      </div>

      <div className={sub.worldGrid}>
        {/* 左：情报流 */}
        <HoloPanel
          title="全球情报流"
          en="ENERGY INTELLIGENCE"
          right={<Pill tone={source === "static" || degraded ? "amber" : "green"}>{sourceLabel}</Pill>}
          className={sub.worldPanel}
          bodyClassName={sub.worldPanelBody}
        >
          <div className={sub.worldList}>
            {signals.map((sg) => {
              const active = focusedSignalId === sg.id;
              return (
                <button
                  key={sg.id}
                  type="button"
                  onClick={() => selectSignal(sg.id)}
                  className={`${sub.intelRow} ${active ? sub.intelRowActive : ""}`}
                  aria-pressed={active}
                >
                  <span className={sub.intelRowTop}>
                    <span className={`${sub.tag} ${sg.impact === "up" ? sub.tagRed : sg.impact === "down" ? sub.tagGreen : ""}`}>
                      {CATEGORY_LABEL[sg.category]}
                    </span>
                    <span className={sub.intelTitle}>{sg.title}</span>
                    <StrengthDots strength={sg.strength} impact={sg.impact} />
                  </span>
                  <span className={sub.intelMeta}>
                    <span>{sg.region}</span>
                    <span className={toneClass(sg.impact)}>{IMPACT_LABEL[sg.impact]}</span>
                    <span>
                      关联 {sg.sectorKeys.slice(0, 3).map(sectorShort).join(" / ") || "—"}
                    </span>
                    <span className={sub.mono}>{formatClock(sg.observedAt)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </HoloPanel>

        {/* 中：全息地球 */}
        <HoloPanel
          title="全球能源情报沙盘"
          en="ENERGY INTELLIGENCE"
          className={`${sub.worldPanel} ${sub.worldGlobePanel}`}
          bodyClassName={`${sub.worldPanelBody} ${sub.worldGlobeBody}`}
          right={
            <span className={`${sub.muted} ${sub.worldGlobeHint}`} style={{ fontSize: 9.5 }}>
              可拖拽旋转 · 点击节点/热点
            </span>
          }
        >
          <div className={sub.globeWrap}>
            <div className={sub.globeTools}>
              {LAYER_ITEMS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`${sub.layerBtn} ${layers[item.key] ? sub.layerBtnOn : ""}`}
                  aria-pressed={layers[item.key]}
                  onClick={() => setLayers((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                className={`${sub.layerBtn} ${autoRotate ? sub.layerBtnOn : ""}`}
                aria-pressed={autoRotate}
                onClick={() => setAutoRotate((v) => !v)}
              >
                {autoRotate ? "自转中" : "已暂停"}
              </button>
            </div>
            <GlobeCanvas
              signals={signals}
              parks={parks}
              hubs={HOLO_HUBS}
              layers={layers}
              selectedSectorKeys={[]}
              focusedSignalId={focusedSignalId}
              focusedNodeId={focusedNodeId}
              autoRotate={autoRotate}
              onSelectSignal={selectSignal}
              onSelectNode={selectNode}
              onClearFocus={() => {
                setFocusedSignalId(null);
                setFocusedNodeId(null);
              }}
            />
            <span className={sub.globeHint}>点击情报热点或园区节点查看详情 · 拖拽旋转地图</span>
          </div>
        </HoloPanel>

        {/* 右：详情 */}
        <HoloPanel title="情报详情" en="SIGNAL DETAIL" className={sub.worldPanel} bodyClassName={sub.worldPanelBody}>
          <div className={sub.detailWrap}>
            {focusedSignal ? (
              <>
                <div className={sub.chipRow}>
                  <span className={`${sub.tag} ${focusedSignal.impact === "up" ? sub.tagRed : focusedSignal.impact === "down" ? sub.tagGreen : ""}`}>
                    {CATEGORY_LABEL[focusedSignal.category]} · {IMPACT_LABEL[focusedSignal.impact]}
                  </span>
                  <span className={sub.tag}>{SOURCE_LABEL[focusedSignal.source] ?? "行业情报"}</span>
                </div>
                <h2 className={sub.detailTitle}>{focusedSignal.title}</h2>
                <p className={sub.detailSummary}>{focusedSignal.summary}</p>

                <div className={sub.detailBlock}>
                  <div className={sub.detailBlockTitle}>情报属性</div>
                  <div className={sub.detailRow}>
                    <span className={sub.detailLabel}>区域</span>
                    <span className={sub.detailValue}>{focusedSignal.region}</span>
                  </div>
                  <div className={sub.detailRow}>
                    <span className={sub.detailLabel}>强度 / 方向</span>
                    <span className={sub.detailValue}>
                      <StrengthDots strength={focusedSignal.strength} impact={focusedSignal.impact} />{" "}
                      {focusedSignal.strength}/3 · {IMPACT_LABEL[focusedSignal.impact]}
                    </span>
                  </div>
                  <div className={sub.detailRow}>
                    <span className={sub.detailLabel}>观测 / 失效</span>
                    <span className={`${sub.detailValue} num`}>
                      {formatClock(focusedSignal.observedAt)} / {formatClock(focusedSignal.expiresAt)}
                    </span>
                  </div>
                </div>

                <div className={sub.detailBlock}>
                  <div className={sub.detailBlockTitle}>关联板块（仅展示，不影响竞标结果）</div>
                  <div className={sub.chipRow}>
                    {HOLO_SECTORS.filter(
                      (item) =>
                        focusedSignal.sectorKeys.includes(item.key) || focusedSignal.sectorKeys.includes("all"),
                    ).map((item) => (
                      <span key={item.key} className={sub.tag}>
                        {item.label}
                      </span>
                    ))}
                  </div>
                </div>

                {linkedHosting.length > 0 ? (
                  <div className={sub.detailBlock}>
                    <div className={sub.detailBlockTitle}>关联节能托管</div>
                    {linkedHosting.map((p) => (
                      <div key={p.code} className={sub.hostingMini}>
                        <div>
                          <div className={sub.hostingMiniName}>{p.name}</div>
                          <div className={`${sub.muted} ${sub.mono}`} style={{ fontSize: 9 }}>
                            {HOSTING_STATUS_TEXT[p.status] ?? p.status} · 已募 {fmtInt(p.raised)} /{" "}
                            {fmtInt(p.totalQuota)}（{(p.progressBp / 100).toFixed(2)}%）
                          </div>
                        </div>
                        <Link href={`/invest/hosting/${p.code}`} className={sub.hostingMiniLink}>
                          查看托管 →
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className={sub.actionRow}>
                  <Link href="/signal?view=sector" className={holo.primaryBtn}>
                    前往 10 选 5 竞标 →
                  </Link>
                  <button
                    type="button"
                    className={holo.ghostBtn}
                    onClick={() => setFocusedSignalId(null)}
                  >
                    关闭详情
                  </button>
                </div>
              </>
            ) : focusedNode ? (
              <>
                <div className={sub.chipRow}>
                  <span className={sub.tagGold}>
                    {focusedNode.kind === "hq" ? "总部节点" : focusedNode.kind === "hub" ? "能源枢纽" : "园区节点"}
                  </span>
                  {focusedNode.region ? <span className={sub.tag}>{focusedNode.region}</span> : null}
                </div>
                <h2 className={sub.detailTitle}>{focusedNode.name}</h2>
                <p className={sub.detailSummary}>{focusedNode.description}</p>

                {focusedPark?.product ? (
                  <div className={sub.detailBlock}>
                    <div className={sub.detailBlockTitle}>关联节能托管项目</div>
                    <div className={sub.detailRow}>
                      <span className={sub.detailLabel}>项目</span>
                      <span className={sub.detailValue}>{focusedPark.product.name}</span>
                    </div>
                    <div className={sub.detailRow}>
                      <span className={sub.detailLabel}>状态</span>
                      <span className={sub.detailValue}>
                        {HOSTING_STATUS_TEXT[focusedPark.product.status] ?? focusedPark.product.status}
                      </span>
                    </div>
                    <div className={sub.detailRow}>
                      <span className={sub.detailLabel}>募集进度</span>
                      <span className={`${sub.detailValue} num`}>
                        {fmtInt(focusedPark.product.raised)} / {fmtInt(focusedPark.product.totalQuota)}（
                        {(focusedPark.product.progressBp / 100).toFixed(2)}%）
                      </span>
                    </div>
                    <div className={sub.detailRow}>
                      <span className={sub.detailLabel}>目标节能率 / 分享比例</span>
                      <span className={`${sub.detailValue} num`}>
                        {focusedPark.product.targetRatePct}% / {focusedPark.product.investorSharePct}%
                      </span>
                    </div>
                    <div className={sub.actionRow} style={{ marginTop: 8 }}>
                      <Link href={`/invest/hosting/${focusedPark.product.code}`} className={holo.primaryBtn}>
                        查看并认购 →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className={sub.detailBlock}>
                    <p className={sub.note}>
                      {focusedNode.kind === "hub"
                        ? "能源与资本流动枢纽节点，用于展示全球能源贸易与资金流向。"
                        : "零碳智慧工业园区 / 区域节点，用于展示港华能源零碳智慧工业园区与低碳工厂布局。"}
                    </p>
                  </div>
                )}

                <div className={sub.actionRow}>
                  <Link href="/signal" className={holo.secondaryBtn}>
                    <AppIcon name="arrowLeft" size={13} />
                    返回运营总览
                  </Link>
                  <button type="button" className={holo.ghostBtn} onClick={() => setFocusedNodeId(null)}>
                    关闭详情
                  </button>
                </div>
              </>
            ) : (
              <div className={sub.emptyState}>
                点击地图上的情报热点或园区节点查看详情。
                <br />
                当前共 {signals.length} 条情报，覆盖 {stats.sectors} 个板块。
              </div>
            )}
          </div>
        </HoloPanel>
      </div>
    </HoloPageShell>
  );
}

export function HoloWorldPage() {
  return (
    <IntelProvider>
      <WorldContent />
    </IntelProvider>
  );
}
