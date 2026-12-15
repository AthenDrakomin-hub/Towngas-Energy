"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { EChart } from "@/components/EChart";
import { useIntel } from "./world-intel-context";
import { Note, Panel, Pill, SectionHeading } from "./shared";
import { fmtInt } from "@/lib/format";
import type { WorldIntelSignal } from "@/lib/world-intel";

/**
 * 全息数字沙盘（全国园区与项目分布）
 *
 * 数据源：public/geo/world.json（阿里 DataV 100000_full，中国省级）
 * 节点：4 个托管园区 + 2 个航运/电网枢纽 + 2 个市场信号点
 * 连线：园区 → 枢纽的能源流/资金流
 * 降级：地图未加载或数据缺失时，仍显示静态节点卡片，不留白屏
 */

type SandboxNode = {
  id: string;
  name: string;
  type: "park" | "hub" | "market";
  coords: [number, number];
  status: "normal" | "watch" | "risk";
  region: string;
  description: string;
};

type SandboxLink = {
  from: string;
  to: string;
  kind: "energy" | "capital";
};

const GEO_NODES: SandboxNode[] = [
  {
    id: "park-hz",
    name: "杭州萧山 · 零碳园区",
    type: "park",
    coords: [120.26, 30.19],
    status: "normal",
    region: "华东",
    description: "光伏 + 储能 + 磁悬浮空调群控",
  },
  {
    id: "park-sz",
    name: "深圳前海 · 楼宇群",
    type: "park",
    coords: [114.07, 22.53],
    status: "normal",
    region: "华南",
    description: "屋顶光伏 + 水泵变频 + 虚拟电厂",
  },
  {
    id: "park-cd",
    name: "成都天府 · 产业园",
    type: "park",
    coords: [104.07, 30.57],
    status: "watch",
    region: "西南",
    description: "多能联供 + 集中供热改造",
  },
  {
    id: "hub-sh",
    name: "上海洋山港",
    type: "hub",
    coords: [121.85, 30.65],
    status: "normal",
    region: "航运枢纽",
    description: "液化天然气与设备进口通道",
  },
  {
    id: "hub-hk",
    name: "香港电网枢纽",
    type: "hub",
    coords: [114.17, 22.32],
    status: "normal",
    region: "电网枢纽",
    description: "跨境电力与碳交易结算节点",
  },
  {
    id: "mkt-carbon",
    name: "全国碳市场",
    type: "market",
    coords: [116.41, 39.9],
    status: "normal",
    region: "市场",
    description: "碳配额与 CCER 价格信号",
  },
  {
    id: "mkt-power",
    name: "电力现货市场",
    type: "market",
    coords: [106.55, 29.56],
    status: "watch",
    region: "市场",
    description: "分时电价与需求响应信号",
  },
];

const GEO_LINKS: SandboxLink[] = [
  { from: "park-hz", to: "hub-sh", kind: "energy" },
  { from: "park-sz", to: "hub-hk", kind: "energy" },
  { from: "park-cd", to: "mkt-power", kind: "energy" },
  { from: "park-hz", to: "mkt-carbon", kind: "capital" },
  { from: "park-sz", to: "mkt-carbon", kind: "capital" },
];

type NodeDetail = {
  node: SandboxNode;
  intel: WorldIntelSignal | null;
};

const STATUS_TONE: Record<SandboxNode["status"], "green" | "gold" | "red"> = {
  normal: "green",
  watch: "gold",
  risk: "red",
};

function matchSignal(node: SandboxNode, signals: WorldIntelSignal[]): WorldIntelSignal | null {
  return (
    signals.find(
      (s) =>
        s.region.toLowerCase().includes(node.region.toLowerCase()) ||
        s.region.toLowerCase().includes(node.name.toLowerCase()) ||
        (node.type === "park" && (s.sectorKeys?.includes("pv") || s.sector === "pv") && s.impact !== "flat"),
    ) ?? null
  );
}

export function HoloSandbox() {
  const { signals, source } = useIntel();
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);

  // 注册 GeoJSON 地图（fetch 完成后注册）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/geo/world.json");
        const geo = await res.json();
        if (!cancelled) {
          echarts.registerMap("china", geo as never);
          setMapReady(true);
        }
      } catch {
        // 地图加载失败时保持静态降级
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const nodes = useMemo(
    () =>
      GEO_NODES.map((node) => ({
        node,
        intel: matchSignal(node, signals),
      })),
    [signals],
  );

  const detail = useMemo(
    () => nodes.find((n) => n.node.id === selectedNode) ?? null,
    [nodes, selectedNode],
  );

  const mapOption = useMemo(() => {
    if (!mapReady) return null;
    return {
      geo: {
        map: "china",
        roam: true,
        zoom: 1.1,
        center: [104, 36],
        itemStyle: {
          areaColor: "rgba(26, 111, 180, 0.12)",
          borderColor: "var(--color-primary, #1a6fb4)",
          borderWidth: 0.6,
        },
        emphasis: {
          itemStyle: { areaColor: "rgba(26, 111, 180, 0.25)" },
        },
      },
      tooltip: { show: true, trigger: "item" },
      series: [
        {
          type: "lines",
          coordinateSystem: "geo",
          geoIndex: 0,
          coords: GEO_LINKS.map((l) => [
            GEO_NODES.find((n) => n.id === l.from)?.coords ?? [0, 0],
            GEO_NODES.find((n) => n.id === l.to)?.coords ?? [0, 0],
          ]),
          lineStyle: {
            color: "var(--color-primary, #1a6fb4)",
            width: 1,
            opacity: 0.55,
            curveness: 0.25,
          },
          effect: { show: true, trailLength: 4, symbolSize: 3 },
        },
        {
          type: "effectScatter",
          coordinateSystem: "geo",
          geoIndex: 0,
          data: nodes.map(({ node }) => ({
            name: node.name,
            value: node.coords,
            itemStyle: {
              color:
                node.status === "normal"
                  ? "var(--color-success, #00a650)"
                  : node.status === "watch"
                    ? "var(--color-warning, #f5a623)"
                    : "var(--color-danger, #ff4d4f)",
              shadowBlur: 12,
              shadowColor: "rgba(26,111,180,0.45)",
            },
          })),
          symbolSize: 10,
          label: {
            show: true,
            position: "right",
            color: "var(--color-text-2, #4b5563)",
            fontSize: 10,
            formatter: (p: { name?: string }) => p.name ?? "",
          },
          emphasis: { focus: "self" },
        },
      ],
    };
  }, [mapReady, nodes, selectedNode]);

  return (
    <Panel variant="holographic" className="animate-holo-float-in">
      <SectionHeading
        title="全息数字沙盘"
        hint="全国园区、枢纽与市场信号叠加实时情报，点击节点查看对投资决策的影响。"
        right={
          <div className="flex items-center gap-2">
            <Pill tone={source !== "static" ? "green" : "mute"}>
              {source !== "static" ? "情报在线" : "静态兜底"}
            </Pill>
            <button
              type="button"
              onClick={() => setFullScreen((f) => !f)}
              className="rounded-md border border-line px-2.5 py-1 text-[10px] font-medium text-text-2 transition hover:border-primary/50 hover:text-primary"
            >
              {fullScreen ? "退出全屏" : "全屏"}
            </button>
          </div>
        }
      />

      <div className={`mt-4 grid gap-4 ${fullScreen ? "h-[calc(100vh-220px)]" : ""} md:grid-cols-[minmax(220px,1fr)_2fr]`}>
        {/* 左侧：节点列表 + 情报摘要 */}
        <div className="space-y-3 overflow-y-auto pr-1">
          <div>
            <div className="mb-2 text-[10px] font-medium tracking-[0.08em] text-text-3">园区 / 枢纽 / 市场</div>
            <ul className="space-y-1.5">
              {nodes.map(({ node, intel }) => (
                <li key={node.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedNode(node.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition ${
                      selectedNode === node.id
                        ? "border-primary bg-primary/8"
                        : "border-line bg-bg-2 hover:border-primary/40"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        node.status === "normal"
                          ? "bg-success"
                          : node.status === "watch"
                            ? "bg-warning"
                            : "bg-danger animate-holo-node-pulse"
                      }`}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11.5px] font-medium text-text-1">{node.name}</span>
                      <span className="block truncate text-[10px] text-text-3">
                        {node.type === "park" ? "园区" : node.type === "hub" ? "枢纽" : "市场"} · {node.region}
                      </span>
                    </span>
                    {intel && intel.impact !== "flat" ? (
                      <Pill tone={intel.impact === "up" ? "green" : intel.impact === "down" ? "red" : "mute"}>
                        {intel.impact === "up" ? "利好" : intel.impact === "down" ? "风险" : "持平"}
                      </Pill>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="mb-2 text-[10px] font-medium tracking-[0.08em] text-text-3">情报摘要</div>
            <ul className="space-y-1.5">
              {signals.slice(0, 4).map((s) => (
                <li key={s.id} className="rounded-lg border border-line bg-bg-2 px-3 py-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-text-3">
                    <Pill tone={s.impact === "up" ? "green" : s.impact === "down" ? "red" : "mute"}>
                      {s.category}
                    </Pill>
                    <span>{s.region}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-text-2">{s.summary}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 右侧：地图 / 静态降级 */}
        <div
          className="relative min-h-[320px] overflow-hidden rounded-[12px] border border-line bg-bg-0 md:min-h-0"
          style={{ height: fullScreen ? "100%" : 420 }}
        >
          {mapReady && mapOption ? (
            <EChart
              option={mapOption as never}
              height={fullScreen ? 560 : 420}
              className="absolute inset-0 w-full"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-bg-2 text-text-3">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.5-2.5V5L9 7.5m0 12.5L9 7.5m0 12.5l5.5-2.5m-5.5 2.5V5m5.5 15l5.5-2.5V5L14.5 7.5m0 12.5V5m5.5 12.5L14.5 7.5" />
                </svg>
              </div>
              <div className="text-center">
                <div className="text-[12px] font-medium text-text-2">沙盘数据加载失败</div>
                <p className="mt-1 text-[11px] text-text-3">地图文件未载入，已降级为静态节点列表。</p>
              </div>
            </div>
          )}

          {/* 节点详情卡 */}
          {detail ? (
            <div className="animate-modal-in absolute bottom-3 right-3 left-3 z-10 rounded-[12px] border border-line bg-bg-1/95 p-3 shadow-lg backdrop-blur sm:left-auto sm:w-[340px]">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold text-text-1">{detail.node.name}</span>
                <Pill tone={STATUS_TONE[detail.node.status]}>{detail.node.status === "normal" ? "运行" : detail.node.status === "watch" ? "关注" : "风险"}</Pill>
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-text-3">
                {detail.node.description}
              </p>
              {detail.intel ? (
                <div className="mt-2 rounded-lg bg-bg-2 p-2">
                  <div className="text-[10px] font-medium text-text-2">关联情报</div>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-text-3">{detail.intel.summary}</p>
                </div>
              ) : null}
              <div className="mt-2.5 flex items-center gap-2 text-[10px]">
                <span className="text-text-3">对板块竞标：</span>
                <span className={detail.intel?.impact === "up" ? "text-success" : detail.intel?.impact === "down" ? "text-danger" : "text-text-2"}>
                  {detail.intel?.impact === "up" ? "建议关注" : detail.intel?.impact === "down" ? "建议谨慎" : "无显著影响"}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px]">
                <span className="text-text-3">对托管项目：</span>
                <span className={detail.intel?.impact === "down" ? "text-danger" : "text-text-2"}>
                  {detail.intel?.impact === "down" ? "KPI 情景建议降档" : "维持当前情景"}
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedNode(null)}
                  className="rounded-md border border-line px-2.5 py-1 text-[10px] text-text-2 transition hover:bg-bg-2"
                >
                  关闭
                </button>
                <a
                  href="/invest"
                  className="rounded-md bg-primary px-2.5 py-1 text-[10px] font-medium text-white transition hover:opacity-90"
                >
                  进入投资决策 →
                </a>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <Note className="mt-4">
        沙盘仅作外部环境情报与决策参考，节点状态来自静态配置或 World Monitor 降级数据；所有「建议值」不代表收益承诺，结算仍以平台口径为准。
      </Note>
    </Panel>
  );
}
