"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { EChart, AXIS_STYLE } from "@/components/EChart";
import type { EChartsOption } from "echarts";
import { fmtInt } from "@/lib/format";
import { RESULT_SOURCE_LABEL, labelOf } from "@/lib/admin-labels";
import { sectorLabel } from "@/components/holo/scene-data";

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
  resultSource: string;
  preset: boolean;
  bets: number;
  stake: number;
  participants: number;
};

type HistoryData = {
  summary: {
    totalRounds: number;
    hot: Frequency | null;
    cold: Frequency | null;
    avgParticipants: number;
    avgStake: number;
    presetCount: number;
    trendWindow: number;
  };
  frequency: Frequency[];
  topKeys: string[];
  trend: ({ code: string; time: string } & Record<string, string | number>)[];
  history: HistoryRow[];
};

const COLORS = ["#38bdf8", "#34d399", "#f59e0b", "#a78bfa", "#fb7185", "#60a5fa"];

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function AdminSectorHistoryPage() {
  const [limit, setLimit] = useState("60");
  const query = useQuery({
    queryKey: ["admin-sector-history", limit],
    queryFn: async () => {
      const res = await fetch(`/api/admin/sector-history?limit=${limit}`, { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: HistoryData; message?: string };
    },
    refetchInterval: 15000,
  });
  const data = query.data?.data;

  const barOption = useMemo<EChartsOption | null>(() => {
    if (!data) return null;
    return {
      backgroundColor: "transparent",
      grid: { left: 44, right: 16, top: 20, bottom: 46 },
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: {
        type: "category",
        data: data.frequency.map((f) => f.short),
        ...AXIS_STYLE,
        axisLabel: { color: "#6b7280", fontSize: 10, interval: 0, rotate: 24 },
      },
      yAxis: { type: "value", ...AXIS_STYLE, minInterval: 1 },
      series: [
        {
          type: "bar",
          data: data.frequency.map((f) => f.count),
          barWidth: 16,
          itemStyle: { color: "#38bdf8", borderRadius: [4, 4, 0, 0] },
          label: { show: true, position: "top", color: "#475569", fontSize: 10 },
        },
      ],
    };
  }, [data]);

  const trendOption = useMemo<EChartsOption | null>(() => {
    if (!data || data.trend.length === 0) return null;
    const labelByKey = new Map(data.frequency.map((f) => [f.key, f.label]));
    return {
      backgroundColor: "transparent",
      grid: { left: 40, right: 14, top: 42, bottom: 30 },
      legend: {
        top: 4,
        textStyle: { color: "#6b7280", fontSize: 10 },
        data: data.topKeys.map((k) => labelByKey.get(k) ?? k),
      },
      tooltip: { trigger: "axis" },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: data.trend.map((t) => t.code.replace(/^5m-\d+-/, "")),
        ...AXIS_STYLE,
        axisLabel: { color: "#9ca3af", fontSize: 9 },
      },
      yAxis: { type: "value", ...AXIS_STYLE, minInterval: 1, name: "滚动中标次数", nameTextStyle: { fontSize: 9, color: "#9ca3af" } },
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">历史中标与趋势</h1>
        <Badge tone="success">10 选 5 · 5 分钟一期</Badge>
        {data?.summary ? (
          <Badge tone="primary">
            统计 {data.summary.totalRounds} 期 · 滚动窗口 {data.summary.trendWindow} 期
          </Badge>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          <select
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-xs text-gray-700"
          >
            <option value="30">最近 30 期</option>
            <option value="60">最近 60 期</option>
            <option value="100">最近 100 期</option>
            <option value="200">最近 200 期</option>
          </select>
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            刷新
          </Button>
        </div>
      </div>

      {query.isLoading ? (
        <Card title="历史中标">正在读取历史中标数据…</Card>
      ) : query.isError || !data ? (
        <Card title="历史中标">
          <div className="flex items-center gap-3 text-xs text-red-500">
            历史中标数据读取失败
            <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
              重试
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { label: "统计期数", value: fmtInt(data.summary.totalRounds), sub: `预设中标 ${data.summary.presetCount} 期` },
              { label: "最热板块", value: data.summary.hot?.label ?? "—", sub: data.summary.hot ? `${data.summary.hot.count} 次 / 出现率 ${(data.summary.hot.rate * 100).toFixed(1)}%` : "暂无" },
              { label: "最冷板块", value: data.summary.cold?.label ?? "—", sub: data.summary.cold ? `${data.summary.cold.count} 次 / 当前遗漏 ${data.summary.cold.missStreak} 期` : "暂无" },
              { label: "平均参与人数", value: fmtInt(data.summary.avgParticipants), sub: "每期竞标人数" },
              { label: "平均每期份额", value: fmtInt(data.summary.avgStake), sub: "积分" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="text-[11px] text-gray-400">{item.label}</div>
                <div className="num mt-1 truncate text-lg font-bold text-gray-800">{item.value}</div>
                <div className="mt-1 truncate text-[10px] text-gray-400">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="板块中标频次" status="live" stamp="统计窗口内中标次数">
              {barOption ? <EChart option={barOption} height={300} /> : <div className="py-10 text-center text-xs text-gray-400">暂无数据</div>}
            </Card>
            <Card title="热门板块滚动趋势" status="live" stamp={`最近 ${data.summary.trendWindow} 期滚动中标次数（TOP 6）`}>
              {trendOption ? <EChart option={trendOption} height={300} /> : <div className="py-10 text-center text-xs text-gray-400">暂无趋势数据</div>}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
            <Card title="板块数据明细" status="idle">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="text-gray-400">
                  <tr>
                    <th className="py-2 pr-3">排名</th>
                    <th className="py-2 pr-3">板块</th>
                    <th className="py-2 pr-3">中标次数</th>
                    <th className="py-2 pr-3">出现率</th>
                    <th className="py-2 pr-3">当前遗漏</th>
                    <th className="py-2">最近中标</th>
                  </tr>
                </thead>
                <tbody>
                  {data.frequency.map((f, i) => (
                    <tr key={f.key} className="border-t border-gray-100 text-gray-600">
                      <td className="num py-2 pr-3 text-gray-400">#{i + 1}</td>
                      <td className="py-2 pr-3 font-medium text-gray-800">{f.label}</td>
                      <td className="num py-2 pr-3">{f.count}</td>
                      <td className="num py-2 pr-3">{(f.rate * 100).toFixed(1)}%</td>
                      <td className="num py-2 pr-3">
                        <span className={f.missStreak >= 6 ? "text-amber-600" : ""}>{f.missStreak} 期</span>
                      </td>
                      <td className="whitespace-nowrap py-2 text-[11px] text-gray-400">{f.lastWonAt ? fmtTime(f.lastWonAt) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </Card>

            <Card title="历史中标记录" status="live" stamp={`最近 ${data.history.length} 期`}>
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="sticky top-0 bg-white text-gray-400">
                    <tr>
                      <th className="py-2 pr-3">期号</th>
                      <th className="py-2 pr-3">公布时间</th>
                      <th className="py-2 pr-3">来源</th>
                      <th className="py-2 pr-3">中标板块</th>
                      <th className="py-2 pr-3">参与</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.history.map((r) => (
                      <tr key={r.id} className="border-t border-gray-100 align-top text-gray-600">
                        <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px]">{r.code}</td>
                        <td className="whitespace-nowrap py-2 pr-3 text-[11px] text-gray-400">{fmtTime(r.settleTime)}</td>
                        <td className="whitespace-nowrap py-2 pr-3">
                          <Badge tone={r.preset ? "warning" : "primary"}>{labelOf(RESULT_SOURCE_LABEL, r.resultSource || "sector_random")}</Badge>
                        </td>
                        <td className="py-2 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {r.winners.map((key) => (
                              <span key={key} className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600">
                                {sectorLabel(key)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3 text-[11px] text-gray-400">
                          {r.participants} 人 / {r.bets} 笔
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
