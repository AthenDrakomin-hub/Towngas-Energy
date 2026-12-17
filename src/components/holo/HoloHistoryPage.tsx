"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { HoloPageShell } from "./HoloPageShell";
import { HoloPanel, Pill } from "./ui";

const EChart = dynamic(() => import("@/components/EChart").then((mod) => mod.EChart), {
  ssr: false,
  loading: () => (
    <div style={{ height: 280, display: "grid", placeItems: "center", fontSize: 12, color: "var(--text3)" }}>
      图表加载中…
    </div>
  ),
});
import { AppIcon } from "@/components/AppIcon";
import { fmtInt } from "@/lib/format";
import { sectorLabel } from "./scene-data";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";

type Frequency = {
  key: string;
  label: string;
  short: string;
  count: number;
  rate: number;
  lastWonAt: string | null;
  missStreak: number;
};

type HistoryRow = {
  id: number;
  code: string;
  settleTime: string;
  winners: string[];
  participants: number;
};

type TrendPoint = { code: string; time: string } & Record<string, string | number>;

type MetricsData = {
  summary: {
    totalRounds: number;
    hot: Frequency | null;
    cold: Frequency | null;
    avgParticipants: number;
    avgStake: number;
    trendWindow: number;
    generatedAt: string;
  };
  frequency: Frequency[];
  topKeys: string[];
  trend: TrendPoint[];
  history: HistoryRow[];
};

const COLORS = ["#38bdf8", "#34d399", "#f59e0b", "#a78bfa", "#fb7185", "#60a5fa"];

const AXIS = {
  axisLine: { lineStyle: { color: "rgba(108,142,176,0.28)" } },
  axisTick: { show: false },
  axisLabel: { color: "#7f9ab3", fontSize: 10 },
  splitLine: { lineStyle: { color: "rgba(108,142,176,0.12)" } },
} as const;

const TOOLTIP = {
  backgroundColor: "rgba(4,16,31,0.95)",
  borderColor: "rgba(56,189,248,0.35)",
  borderWidth: 1,
  textStyle: { color: "#dbeafe", fontSize: 11 },
} as const;

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function HoloHistoryPage() {
  const [limit, setLimit] = useState("30");
  const [historyPage, setHistoryPage] = useState(1);
  const query = useQuery<MetricsData>({
    queryKey: ["holo-sector-metrics", limit],
    queryFn: async () => {
      const res = await fetch(`/api/sector/metrics?limit=${limit}`, { cache: "no-store" });
      const json = (await res.json()) as { ok: boolean; data?: MetricsData; message?: string };
      if (!json.ok || !json.data) throw new Error(json.message ?? "读取失败");
      return json.data;
    },
    refetchInterval: 30000,
    retry: 1,
  });
  const data = query.data;
  const latestRound = data?.history[0] ?? null;
  const HISTORY_PAGE_SIZE = 10;
  const historyPageCount = Math.max(1, Math.ceil((data?.history.length ?? 0) / HISTORY_PAGE_SIZE));
  const safeHistoryPage = Math.min(historyPage, historyPageCount);
  const pagedHistory = (data?.history ?? []).slice(
    (safeHistoryPage - 1) * HISTORY_PAGE_SIZE,
    safeHistoryPage * HISTORY_PAGE_SIZE,
  );

  const barOption = useMemo<EChartsOption | null>(() => {
    if (!data) return null;
    return {
      backgroundColor: "transparent",
      grid: { left: 38, right: 14, top: 26, bottom: 52 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, ...TOOLTIP },
      xAxis: {
        type: "category",
        data: data.frequency.map((f) => f.short),
        ...AXIS,
        axisLabel: { color: "#9db7d2", fontSize: 11, interval: 0, rotate: 30 },
      },
      yAxis: { type: "value", ...AXIS, minInterval: 1, axisLabel: { color: "#9db7d2", fontSize: 11 } },
      series: [
        {
          type: "bar",
          data: data.frequency.map((f) => f.count),
          barWidth: 16,
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "#67e8f9" },
                { offset: 1, color: "rgba(56,189,248,0.28)" },
              ],
            },
          },
          label: { show: true, position: "top", color: "#b7d7ef", fontSize: 10 },
        },
      ],
    };
  }, [data]);

  const trendOption = useMemo<EChartsOption | null>(() => {
    if (!data || data.trend.length === 0) return null;
    const labelByKey = new Map(data.frequency.map((f) => [f.key, f.label]));
    return {
      backgroundColor: "transparent",
      grid: { left: 38, right: 14, top: 48, bottom: 28 },
      legend: {
        top: 2,
        textStyle: { color: "#a9c2d9", fontSize: 11 },
        data: data.topKeys.map((k) => labelByKey.get(k) ?? k),
      },
      tooltip: { trigger: "axis", ...TOOLTIP },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: data.trend.map((t) => t.code.replace(/^5m-\d+-/, "")),
        ...AXIS,
        axisLabel: { color: "#8faac6", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        ...AXIS,
        minInterval: 1,
        name: `近 ${data.summary.trendWindow} 期中标次数`,
        nameTextStyle: { fontSize: 10, color: "#93aec9" },
        axisLabel: { color: "#9db7d2", fontSize: 11 },
      },
      series: data.topKeys.map((key, index) => ({
        name: labelByKey.get(key) ?? key,
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { width: 2, color: COLORS[index % COLORS.length] },
        itemStyle: { color: COLORS[index % COLORS.length] },
        data: data.trend.map((t) => Number(t[key] ?? 0)),
      })),
    };
  }, [data]);

  return (
    <HoloPageShell active="sector">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>SECTOR HISTORY</span>
          <h1 className={sub.pageTitle}>历史指标</h1>
          <p className={sub.pageDesc}>
            港华能源能源板块竞标历史统计：中标次数、连续未中标期数、板块走势与历史结果。
          </p>
        </div>
        <div className={sub.headActions}>
          <div className={sub.segmentGroup} role="group" aria-label="统计窗口">
            {["30", "60", "100", "200"].map((v) => (
              <button
                key={v}
                type="button"
                className={`${sub.segmentBtn} ${limit === v ? sub.segmentActive : ""}`}
                aria-pressed={limit === v}
                onClick={() => {
                  setLimit(v);
                  setHistoryPage(1);
                }}
              >
                近 {v} 期
              </button>
            ))}
          </div>
          <button
            type="button"
            className={holo.secondaryBtn}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <AppIcon name="refresh" size={13} />
            {query.isFetching ? "刷新中…" : "刷新"}
          </button>
          <Link href="/signal?view=sector" className={holo.secondaryBtn}>
            <AppIcon name="arrowLeft" size={13} />
            返回板块竞标
          </Link>
        </div>
      </div>

      {query.isLoading ? (
        <HoloPanel title="历史指标" en="LOADING">
          <div className={sub.emptyState}>正在读取历史指标…</div>
        </HoloPanel>
      ) : query.isError || !data ? (
        <HoloPanel title="历史指标" en="ERROR">
          <div className={sub.emptyState}>
            历史指标读取失败。
            <button
              type="button"
              className={holo.textLinkBtn}
              style={{ marginLeft: 8 }}
              onClick={() => void query.refetch()}
            >
              重试
            </button>
          </div>
        </HoloPanel>
      ) : data.summary.totalRounds === 0 ? (
        <HoloPanel title="历史指标" en="NO DATA">
          <div className={sub.emptyState}>暂无已结算的历史竞标数据。</div>
        </HoloPanel>
      ) : (
        <>
          <div className={sub.statGrid}>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>
                <AppIcon name="history" size={13} />
                统计期数
              </div>
              <div className={`${sub.statValue} num`}>{fmtInt(data.summary.totalRounds)}</div>
              <div className={sub.statSub}>走势统计窗口 {data.summary.trendWindow} 期</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>
                <AppIcon name="trend" size={13} />
                中标最多板块
              </div>
              <div className={`${sub.statValue} num`}>{data.summary.hot?.short ?? "—"}</div>
              <div className={sub.statSub}>
                {data.summary.hot
                  ? `${data.summary.hot.count} 次 · 出现率 ${(data.summary.hot.rate * 100).toFixed(1)}%`
                  : "暂无数据"}
              </div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>
                <AppIcon name="target" size={13} />
                中标最少板块
              </div>
              <div className={`${sub.statValue} num`}>{data.summary.cold?.short ?? "—"}</div>
              <div className={sub.statSub}>
                {data.summary.cold
                  ? `${data.summary.cold.count} 次 · 连续未中标 ${data.summary.cold.missStreak} 期`
                  : "暂无数据"}
              </div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>
                <AppIcon name="points" size={13} />
                平均每期参与额度
              </div>
              <div className={`${sub.statValue} num`}>{fmtInt(data.summary.avgStake)}</div>
              <div className={sub.statSub}>额度 / 期</div>
            </div>
          </div>

          {latestRound ? (
            <div className={sub.latestCard}>
              <div className={sub.latestInfo}>
                <span className={sub.latestLabel}>最近一期中标</span>
                <div className={sub.latestRound}>
                  <span className={sub.mono}>{latestRound.code}</span>
                  <span className={`${sub.tag} ${sub.tagRed}`}>
                    {latestRound.winners.length ? sectorLabel(latestRound.winners[0]) : "—"}
                  </span>
                </div>
                <div className={sub.latestMeta}>公布时间 {fmtTime(latestRound.settleTime)}</div>
              </div>
              <Pill tone="cyan">最新结果</Pill>
            </div>
          ) : null}

          <div className={sub.twoColEven}>
            <HoloPanel
              title="板块中标次数"
              en="WIN COUNT"
              right={<Pill tone="cyan">最近 {data.summary.totalRounds} 期</Pill>}
            >
              {barOption ? (
                <EChart option={barOption} height={280} />
              ) : (
                <div className={sub.emptyState}>暂无数据</div>
              )}
            </HoloPanel>
            <HoloPanel
              title="板块中标走势"
              en="WIN TREND"
              right={<Pill tone="cyan">前 6 板块 · {data.summary.trendWindow} 期滚动</Pill>}
            >
              {trendOption ? (
                <EChart option={trendOption} height={280} />
              ) : (
                <div className={sub.emptyState}>暂无趋势数据</div>
              )}
            </HoloPanel>
          </div>

          <div className={sub.twoCol}>
            <HoloPanel title="板块数据明细" en="SECTOR METRICS">
              <div className={`${sub.scrollX} ${sub.desktopOnly}`}>
                <table className={sub.dataTable} style={{ minWidth: 480 }}>
                  <thead>
                    <tr>
                      <th>排名</th>
                      <th>板块</th>
                      <th className={sub.r}>中标次数</th>
                      <th className={sub.r}>出现率</th>
                      <th className={sub.r}>连续未中标</th>
                      <th>最近中标</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.frequency.map((f, i) => (
                      <tr key={f.key}>
                        <td className={`${sub.mono} ${sub.muted}`}>#{i + 1}</td>
                        <td>{f.label}</td>
                        <td className={`${sub.r} ${sub.mono}`}>{f.count}</td>
                        <td className={`${sub.r} ${sub.mono}`}>{(f.rate * 100).toFixed(1)}%</td>
                        <td className={`${sub.r} ${sub.mono} ${f.missStreak >= 6 ? sub.amber : ""}`}>
                          {f.missStreak} 期
                        </td>
                        <td className={`${sub.mono} ${sub.muted}`}>{fmtTime(f.lastWonAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={`${sub.mobileOnly} ${sub.mobileCardList}`}>
                {data.frequency.map((f, i) => (
                  <div key={f.key} className={sub.mobileCard}>
                    <div className={sub.mobileCardHead}>
                      <span>
                        <span className={`${sub.mono} ${sub.muted}`}>#{i + 1}</span> {f.label}
                      </span>
                      <span className={`${sub.mono}`}>{(f.rate * 100).toFixed(1)}%</span>
                    </div>
                    <div className={sub.mobileCardStats}>
                      <div>
                        <span>中标次数</span>
                        <b className="num">{f.count}</b>
                      </div>
                      <div>
                        <span>连续未中标</span>
                        <b className={`num ${f.missStreak >= 6 ? sub.amber : ""}`}>{f.missStreak} 期</b>
                      </div>
                      <div>
                        <span>最近中标</span>
                        <b className={sub.mono}>{fmtTime(f.lastWonAt)}</b>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </HoloPanel>

            <HoloPanel
              title="历史中标记录"
              en="RECENT RESULTS"
              right={<Pill tone="cyan">最近 {data.history.length} 期</Pill>}
            >
              <div className={`${sub.scrollX} ${sub.scrollY} ${sub.desktopOnly}`}>
                <table className={sub.dataTable} style={{ minWidth: 360 }}>
                  <thead>
                    <tr>
                      <th>期号</th>
                      <th>公布时间</th>
                      <th>中标板块</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedHistory.map((r) => (
                      <tr key={r.id}>
                        <td className={sub.mono}>{r.code}</td>
                        <td className={`${sub.mono} ${sub.muted}`}>{fmtTime(r.settleTime)}</td>
                        <td>
                          <span className={`${sub.tag} ${sub.tagRed}`}>
                            {r.winners.length ? sectorLabel(r.winners[0]) : "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={`${sub.mobileOnly} ${sub.mobileCardList}`}>
                {pagedHistory.map((r) => (
                  <div key={r.id} className={sub.mobileCard}>
                    <div className={sub.mobileCardHead}>
                      <span className={sub.mono}>{r.code}</span>
                      <span className={`${sub.tag} ${sub.tagRed}`}>
                        {r.winners.length ? sectorLabel(r.winners[0]) : "—"}
                      </span>
                    </div>
                    <div className={sub.mobileCardMeta}>
                      <span>{fmtTime(r.settleTime)}</span>
                    </div>
                  </div>
                ))}
              </div>
              {historyPageCount > 1 ? (
                <div className={sub.pager} aria-label="历史中标记录分页">
                  <button
                    type="button"
                    className={sub.pagerBtn}
                    disabled={safeHistoryPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  >
                    上一页
                  </button>
                  <span className={sub.pagerInfo}>
                    第 {safeHistoryPage} / {historyPageCount} 页
                  </span>
                  <button
                    type="button"
                    className={sub.pagerBtn}
                    disabled={safeHistoryPage >= historyPageCount}
                    onClick={() => setHistoryPage((p) => Math.min(historyPageCount, p + 1))}
                  >
                    下一页
                  </button>
                </div>
              ) : null}
            </HoloPanel>
          </div>


        </>
      )}
    </HoloPageShell>
  );
}
