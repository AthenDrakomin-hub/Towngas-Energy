"use client";

import { useEffect, useMemo, useState } from "react";
import type { ScreenOption } from "@/components/screen/ScreenChart";
import { roundPeriodNo } from "@/components/invest/labels";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import { Panel } from "@/components/screen/Panel";
import { ScreenChart, ensureChinaMap, PALETTE } from "@/components/screen/ScreenChart";
import { useAutoFit } from "@/components/screen/useAutoFit";
import { useScreenData } from "@/components/screen/useScreenData";
import styles from "@/components/screen/screen.module.css";

/** 三个托管项目 + 香港总部，用于地图打点（lon/lat） */
const SITES = [
  { name: "杭州", value: [120.26, 30.18] as [number, number], full: "杭州萧山 · 3 号厂房 · 中央空调群控", label: { position: "top" } },
  { name: "成都", value: [104.07, 30.57] as [number, number], full: "成都天府 · 2 号厂区 · 屋顶光伏+储能", label: { position: "left" } },
  { name: "深圳", value: [113.89, 22.53] as [number, number], full: "深圳前海 · 能源站 · 冷冻站变频", label: { position: "bottom" } },
  { name: "香港", value: [114.17, 22.28] as [number, number], full: "香港 · 总部运营中心", label: { position: "right" } },
];

const fmt = (n: number) => n.toLocaleString("en-US");

export function ScreenClient() {
  const stageStyle = useAutoFit(1920, 1080);
  const { series, signal, factors, hosting, board, round, sector, sectorHistory, announcements, isLoading, stats } = useScreenData();
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  const [mapReady, setMapReady] = useState(false);

  // 关键：地图必须等 GeoJSON 注册完成后再 setOption，否则容器/数据未就绪会空白
  useEffect(() => {
    let alive = true;
    void ensureChinaMap().then(() => {
      if (alive) setMapReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const point = series.length ? series[series.length - 1].v : null;
  const prev = series.length > 1 ? series[series.length - 2].v : null;
  const delta = point !== null && prev !== null ? Number((point - prev).toFixed(1)) : null;

  const trendOption = useMemo<ScreenOption>(() => {
    const labels = series.map((s) => s.t.toLocaleTimeString("zh-CN", { hour12: false }).slice(0, 5));
    const values = series.map((s) => s.v);
    return {
      grid: { left: 34, right: 14, top: 16, bottom: 24 },
      xAxis: { type: "category", data: labels, boundaryGap: false, axisLabel: { interval: 11, fontSize: 10 } },
      yAxis: { type: "value", min: 1, max: 10, splitNumber: 3, axisLabel: { fontSize: 10 } },
      tooltip: { trigger: "axis" },
      series: [
        {
          type: "line",
          data: values,
          smooth: true,
          symbol: "none",
          lineStyle: { width: 2, color: PALETTE.primary, shadowColor: PALETTE.primary, shadowBlur: 12 },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(56,189,248,0.42)" },
                { offset: 1, color: "rgba(56,189,248,0.02)" },
              ],
            },
          },
        },
      ],
    };
  }, [series]);

  const leaderRow = sector?.ranking.find((s) => s.key === sector.leader) ?? sector?.ranking[0] ?? null;
  // 真實倒計時：拿絕對時間在本地每 250ms 跳一次
  const lockLeft = useServerCountdown(sector?.lockAt, sector?.serverTime);
  const drawLeft = useServerCountdown(sector?.drawAt, sector?.serverTime);
  const sectorRemaining = sector?.phase === "locked" || sector?.phase === "drawing" ? drawLeft : lockLeft;


  const mapOption = useMemo<ScreenOption>(
    () => ({
      geo: {
        map: "china",
        roam: false,
        zoom: 1.15,
        itemStyle: {
          areaColor: "#0B1626",
          borderColor: "rgba(56,189,248,0.38)",
          borderWidth: 1,
          shadowColor: "rgba(56,189,248,0.45)",
          shadowBlur: 18,
        },
        emphasis: { itemStyle: { areaColor: "#12243D" }, label: { show: false } },
      },
      tooltip: {
        trigger: "item",
        formatter: (p: { name?: string; value?: number[] }) =>
          p.value && p.value.length > 1 ? `${p.name}<br/>经度 ${p.value[0]} · 纬度 ${p.value[1]}` : String(p.name ?? ""),
      },
      series: [
        {
          type: "effectScatter",
          coordinateSystem: "geo",
          data: SITES,
          symbolSize: 9,
          rippleEffect: { scale: 3.6, brushType: "stroke" },
          itemStyle: { color: PALETTE.primary, shadowBlur: 14, shadowColor: PALETTE.primary },
          label: {
            show: true,
            formatter: "{b}",
            position: "right",
            color: "#F8FAFC",
            fontSize: 11,
            distance: 6,
          },
        },
      ],
    }),
    [],
  );

  const dirLabel = signal ? (signal.direction === "up" ? "上行预期" : signal.direction === "down" ? "下行预期" : "中性") : "—";
  const dirColor = signal?.direction === "up" ? PALETTE.ok : signal?.direction === "down" ? PALETTE.bad : PALETTE.sub;
  const hostingRaised = hosting.reduce((a, h) => a + h.raised, 0);

  return (
    <div className={styles.screen}>
      <div className={styles.stage} style={{ transform: stageStyle.transform, left: stageStyle.left, top: stageStyle.top }}>
        <div className={styles.scanline} />

        {/* ── 顶栏 ── */}
        <header
          style={{
            height: 72,
            display: "flex",
            alignItems: "center",
            gap: 16,
            padding: "0 28px",
            borderBottom: "1px solid rgba(56,189,248,0.18)",
            background: "linear-gradient(180deg, rgba(11,20,35,0.9), transparent)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: "linear-gradient(135deg,#22C55E,#0EA5E9)",
                boxShadow: "0 0 18px rgba(56,189,248,0.55)",
              }}
            />
            <div>
              <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: "0.06em" }} className={styles.glowText}>
                港华智慧能源 · 零碳园区能源运营驾驶舱
              </div>
              <div style={{ fontSize: 11, color: PALETTE.sub, letterSpacing: "0.18em" }}>
                TOWNGAS SMART ENERGY · ZERO-CARBON PARK OPERATION CENTER
              </div>
            </div>
          </div>

          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 22, fontSize: 12, color: PALETTE.sub }}>
            <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <i className={styles.dot} style={{ background: PALETTE.ok, color: PALETTE.ok }} />
              数据源 ES-77 在线
            </span>
            <span>
              采集记录 <b className={styles.num} style={{ color: PALETTE.text }}>{fmt(stats?.total ?? 0)}</b> 条
            </span>
            <span className={styles.num}>{clock || "--:--:--"}</span>
          </div>
        </header>

        {/* ── 主体三栏 ── */}
        <main style={{ display: "grid", gridTemplateColumns: "440px 1fr 420px", gap: 18, padding: "18px 28px 0", height: 866 }}>
          {/* 左栏 */}
          <div style={{ display: "grid", gridTemplateRows: "300px 1fr", gap: 18 }}>
            <Panel title="综合能源指数" hint="EEI · 近 60 期">
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "0 2px" }}>
                <span className={styles.num} style={{ fontSize: 38, fontWeight: 700, color: PALETTE.primary }}>
                  {point !== null ? point.toFixed(1) : "--"}
                </span>
                <span style={{ fontSize: 12, color: PALETTE.sub }}>点</span>
                {delta !== null ? (
                  <span className={styles.num} style={{ fontSize: 13, color: delta >= 0 ? PALETTE.ok : PALETTE.bad }}>
                    {delta >= 0 ? "+" : ""}
                    {delta.toFixed(1)} 较上期
                  </span>
                ) : null}
              </div>
              <ScreenChart option={trendOption} height={196} />
            </Panel>

            <Panel title="板块榜单 · 10 选 5" hint={sector ? `${roundPeriodNo(sector.round.code)} · ${sector.phase === "betting" ? "竞标中" : sector.phase === "locked" ? "封盘中" : sector.phase === "drawing" ? "出清中" : "已出清"}` : "等待数据"}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 10, color: PALETTE.sub }}>本期龙头</div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: PALETTE.warn }}>{leaderRow?.label ?? "—"}</div>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: PALETTE.sub }}>出清耗时</div>
                  <div className={styles.num} style={{ fontSize: 14, color: PALETTE.primary }}>
                    {sector?.drawMs ? `${sector.drawMs} ms` : "—"}
                  </div>
                </div>
                <div style={{ marginLeft: "auto", textAlign: "right" }}>
                  <div style={{ fontSize: 10, color: PALETTE.sub }}>{sector?.phase === "locked" ? "距出清" : "距封盘"}</div>
                  <div className={styles.num} style={{ fontSize: 20, fontWeight: 700, color: PALETTE.text }}>
                    {fmtCountdown(sectorRemaining)}
                  </div>
                </div>
              </div>
              <div style={{ display: "grid", gap: 4 }}>
                {(sector?.ranking ?? []).map((s) => {
                  const hit = (sector?.winners ?? []).includes(s.key);
                  return (
                    <div key={s.key} style={{ display: "grid", gridTemplateColumns: "18px 1fr 56px 44px", alignItems: "center", fontSize: 11 }}>
                      <span className={styles.num} style={{ color: s.rank <= 5 ? PALETTE.ok : PALETTE.sub }}>{s.rank}</span>
                      <span style={{ color: hit ? PALETTE.text : PALETTE.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {s.short}
                      </span>
                      <span className={styles.num} style={{ textAlign: "right", color: PALETTE.text }}>{s.value.toFixed(1)}</span>
                      <span className={styles.num} style={{ textAlign: "right", color: s.delta >= 0 ? PALETTE.ok : PALETTE.bad }}>
                        {s.delta >= 0 ? "+" : ""}
                        {s.delta.toFixed(1)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: 10, color: PALETTE.sub, lineHeight: 1.7, marginTop: 8 }}>
                前 5 名即中标板块，中标按保证金 ×{sector?.odds ?? 1.95} 结算；最后 30 秒封盘，归零后 0–3 秒出清。
              </div>
            </Panel>
          </div>

          {/* 中栏 */}
          <div style={{ display: "grid", gridTemplateRows: "1fr 168px", gap: 18 }}>
            <Panel title="全国园区与项目分布" hint="板块竞标 · 节能托管标的">
              {mapReady ? (
                <ScreenChart option={mapOption} height={596} />
              ) : (
                <div style={{ height: 596, display: "flex", alignItems: "center", justifyContent: "center", color: PALETTE.sub, fontSize: 12 }}>
                  正在加载行政区划底图…
                </div>
              )}
            </Panel>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 18 }}>
              {[
                {
                  k: "本期龙头板块",
                  v: leaderRow?.label ?? "—",
                  s: leaderRow ? `${leaderRow.value.toFixed(1)} 点 · ${leaderRow.delta >= 0 ? "+" : ""}${leaderRow.delta.toFixed(1)}` : "等待数据",
                  color: PALETTE.warn,
                },
                {
                  k: "中标板块",
                  v: sector?.phase === "settled" ? `${sector?.winners.length ?? 0} / 10` : "待出清",
                  s: sector?.phase === "settled" ? "本期已出清" : "出清后前 5 名",
                  color: PALETTE.ok,
                },
                {
                  k: "节能托管募集",
                  v: fmt(hostingRaised),
                  s: `${hosting.filter((h) => h.status === "funding").length} 个项目募集中`,
                  color: PALETTE.primary,
                },
              ].map((item) => (
                <Panel key={item.k} style={{ padding: 0 }}>
                  <div style={{ padding: "14px 16px" }}>
                    <div style={{ fontSize: 11, color: PALETTE.sub, letterSpacing: "0.12em" }}>{item.k}</div>
                    <div className={styles.num} style={{ fontSize: 26, fontWeight: 700, color: item.color, marginTop: 6 }}>
                      {item.v}
                    </div>
                    <div style={{ fontSize: 11, color: PALETTE.sub, marginTop: 4 }}>{item.s}</div>
                  </div>
                </Panel>
              ))}
            </div>
          </div>

          {/* 右栏 */}
          <div style={{ display: "grid", gridTemplateRows: "1fr 340px", gap: 18 }}>
            <Panel title="节能托管项目" hint={`${hosting.length} 个项目`}>
              <div style={{ display: "grid", gap: 14 }}>
                {hosting.slice(0, 3).map((h) => {
                  const pct = Math.min(100, h.progressBp / 100);
                  return (
                    <div key={h.id}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                        <span style={{ color: PALETTE.text }}>{h.siteName}</span>
                        <span className={styles.num} style={{ color: PALETTE.primary }}>{pct.toFixed(1)}%</span>
                      </div>
                      <div style={{ height: 6, background: "rgba(56,189,248,0.12)", borderRadius: 99, marginTop: 6, overflow: "hidden" }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            background: "linear-gradient(90deg, rgba(56,189,248,0.4), #38BDF8)",
                            boxShadow: "0 0 10px rgba(56,189,248,0.7)",
                          }}
                        />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: PALETTE.sub, marginTop: 5 }}>
                        <span>目标节能 {h.targetRatePct.toFixed(0)}% · 分成 {h.investorSharePct.toFixed(0)}%</span>
                        <span className={styles.num}>
                          {fmt(h.raised)} / {fmt(h.totalQuota)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {hosting.length === 0 ? <div style={{ fontSize: 12, color: PALETTE.sub }}>暂无托管项目</div> : null}
              </div>
            </Panel>

            <Panel title="出清记录" hint="近 6 期">
              <div style={{ display: "grid", gap: 8 }}>
                {sectorHistory.map((r) => (
                  <div key={r.code} style={{ display: "grid", gridTemplateColumns: "1fr 62px 52px", fontSize: 11 }}>
                    <span style={{ color: PALETTE.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{roundPeriodNo(r.code)}</span>
                    <span style={{ color: PALETTE.warn, textAlign: "right" }}>{r.leaderLabel ?? "—"}</span>
                    <span className={styles.num} style={{ color: PALETTE.sub, textAlign: "right" }}>{r.drawMs ?? "—"}ms</span>
                  </div>
                ))}
                {sectorHistory.length === 0 ? <div style={{ fontSize: 11, color: PALETTE.sub }}>暂无出清记录</div> : null}
              </div>
            </Panel>
          </div>
        </main>

        {/* ── 底部公告条 ── */}
        <footer
          style={{
            position: "absolute",
            left: 28,
            right: 28,
            bottom: 18,
            height: 44,
            display: "flex",
            alignItems: "center",
            gap: 16,
            border: "1px solid rgba(56,189,248,0.18)",
            borderRadius: 6,
            padding: "0 16px",
            overflow: "hidden",
            background: "rgba(11,15,26,0.9)",
          }}
        >
          <span style={{ fontSize: 11, color: PALETTE.primary, letterSpacing: "0.2em", flexShrink: 0 }}>运营播报</span>
          <div style={{ overflow: "hidden", flex: 1 }}>
            <div className={styles.marquee}>
              {[...announcements, ...announcements].map((a, i) => (
                <span key={`${a.title}-${i}`} style={{ fontSize: 12, color: PALETTE.sub }}>
                  <b style={{ color: PALETTE.text }}>{a.title}</b> · {a.content.slice(0, 42)}
                </span>
              ))}
            </div>
          </div>
          <span className={styles.num} style={{ fontSize: 11, color: PALETTE.sub, flexShrink: 0 }}>
            {isLoading ? "同步中…" : "15s 自动刷新"}
          </span>
        </footer>
      </div>
    </div>
  );
}



