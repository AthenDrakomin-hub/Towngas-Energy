import type { HostingCard } from "@/components/invest/types";

/**
 * 全息沙盘静态场景数据（节点 / 弧线 / 板块元信息）
 *
 * 园区坐标与托管项目一一对应（hostingCode）：
 *   HZ-PARK-01 → park-hz，SZ-PUMP-02 → park-sz，CD-ROOF-03 → park-cd，另设香港总部节点。
 * 托管项目的实时进度、状态与条款来自 /api/invest/products（catalog.hosting），不写死数字。
 */

export type HoloNodeKind = "park" | "hq" | "hub";

export type HoloNode = {
  id: string;
  name: string;
  shortName: string;
  kind: HoloNodeKind;
  coords: [number, number];
  description: string;
  hostingCode?: string;
  region?: string;
};

export type HoloArc = {
  id: string;
  from: string;
  to: string;
  kind: "energy" | "capital" | "risk";
  sectorKeys: string[];
  label: string;
};

export type ParkLive = HoloNode & {
  product?: HostingCard;
};

export const HOLO_PARKS: HoloNode[] = [
  {
    id: "park-hz",
    name: "杭州萧山 · 零碳智慧工业园区",
    shortName: "杭州萧山",
    kind: "park",
    coords: [120.26, 30.19],
    description: "中央空调群控 · 磁悬浮主机 + 群控策略",
    hostingCode: "HZ-PARK-01",
    region: "华东",
  },
  {
    id: "park-sz",
    name: "深圳前海 · 楼宇群",
    shortName: "深圳前海",
    kind: "park",
    coords: [113.9, 22.53],
    description: "冷冻站水泵变频 · 虚拟电厂聚合",
    hostingCode: "SZ-PUMP-02",
    region: "华南",
  },
  {
    id: "park-cd",
    name: "成都天府 · 低碳工厂产业园",
    shortName: "成都天府",
    kind: "park",
    coords: [104.07, 30.57],
    description: "屋顶光伏 + 储能协同 · 多能联供",
    hostingCode: "CD-ROOF-03",
    region: "西南",
  },
  {
    id: "park-hk",
    name: "香港总部 · 运营中心",
    shortName: "香港总部",
    kind: "hq",
    coords: [114.17, 22.28],
    description: "港华能源全球投资与结算节点",
    region: "香港",
  },
];

export const HOLO_HUBS: HoloNode[] = [
  {
    id: "hub-sh",
    name: "上海洋山港",
    shortName: "洋山港",
    kind: "hub",
    coords: [121.9, 30.7],
    description: "LNG 与设备进口通道 · 航运枢纽",
    region: "航运枢纽",
  },
  {
    id: "hub-sg",
    name: "新加坡航运枢纽",
    shortName: "新加坡",
    kind: "hub",
    coords: [103.8, 1.35],
    description: "东南亚 LNG 与绿电运营节点",
    region: "航运枢纽",
  },
  {
    id: "hub-eu",
    name: "欧洲碳市场",
    shortName: "欧洲碳市场",
    kind: "hub",
    coords: [4.9, 52.37],
    description: "EU ETS 碳价与绿电溢价信号",
    region: "市场枢纽",
  },
  {
    id: "hub-me",
    name: "中东能源通道",
    shortName: "中东通道",
    kind: "hub",
    coords: [46.0, 26.0],
    description: "LNG 供应与海上运输要道",
    region: "能源通道",
  },
  {
    id: "hub-cn-carbon",
    name: "全国碳市场",
    shortName: "全国碳市场",
    kind: "hub",
    coords: [116.4, 39.9],
    description: "碳排放配额与 CCER 价格信号",
    region: "市场枢纽",
  },
];

export const HOLO_ARCS: HoloArc[] = [
  { id: "arc-hz-sh", from: "park-hz", to: "hub-sh", kind: "energy", sectorKeys: ["pv", "green"], label: "绿电外送" },
  { id: "arc-cd-sg", from: "park-cd", to: "hub-sg", kind: "energy", sectorKeys: ["pv", "carbon"], label: "光伏设备" },
  { id: "arc-sz-sg", from: "park-sz", to: "hub-sg", kind: "energy", sectorKeys: ["green", "load"], label: "绿电交易" },
  { id: "arc-cd-carbon", from: "park-cd", to: "hub-cn-carbon", kind: "energy", sectorKeys: ["carbon"], label: "碳资产" },
  { id: "arc-eu-cd", from: "hub-eu", to: "park-cd", kind: "capital", sectorKeys: ["pv", "green"], label: "绿色资本" },
  { id: "arc-sg-sz", from: "hub-sg", to: "park-sz", kind: "capital", sectorKeys: ["green", "vpp"], label: "跨境资金" },
  { id: "arc-me-cd", from: "hub-me", to: "park-cd", kind: "risk", sectorKeys: ["multi", "green"], label: "航运风险" },
  { id: "arc-me-hz", from: "hub-me", to: "park-hz", kind: "risk", sectorKeys: ["multi", "heat"], label: "能源通道风险" },
];

export const HOLO_SECTORS: { key: string; label: string; short: string }[] = [
  { key: "pv", label: "分布式光伏", short: "光伏" },
  { key: "storage", label: "新型储能", short: "储能" },
  { key: "load", label: "充换电与柔性负荷", short: "充换电" },
  { key: "green", label: "绿电交易", short: "绿电" },
  { key: "carbon", label: "碳资产管理", short: "碳资产" },
  { key: "vpp", label: "虚拟电厂", short: "虚拟电厂" },
  { key: "efficiency", label: "能效管理", short: "能效" },
  { key: "multi", label: "多能联供", short: "多能联供" },
  { key: "heat", label: "区域供热", short: "供热" },
  { key: "index", label: "综合能源指数", short: "综合" },
];

export const HOLO_SECTOR_MAP: Record<string, { key: string; label: string; short: string }> = Object.fromEntries(
  HOLO_SECTORS.map((s) => [s.key, s]),
);

export function sectorShort(key: string): string {
  return HOLO_SECTOR_MAP[key]?.short ?? key;
}

export function sectorLabel(key: string): string {
  return HOLO_SECTOR_MAP[key]?.label ?? key;
}

export function findParkByHostingCode(code: string | undefined | null): HoloNode | undefined {
  if (!code) return undefined;
  return HOLO_PARKS.find((p) => p.hostingCode === code);
}

export function getNodeById(id: string | null | undefined, parks: HoloNode[] = HOLO_PARKS): HoloNode | undefined {
  if (!id) return undefined;
  return parks.find((p) => p.id === id) ?? HOLO_HUBS.find((h) => h.id === id);
}

/** 把目录里的托管项目合并到园区节点；无目录数据时仍返回静态节点 */
export function mergeParks(hosting: HostingCard[] | undefined): ParkLive[] {
  const byCode = new Map((hosting ?? []).map((h) => [h.code, h]));
  return HOLO_PARKS.map((park) => ({
    ...park,
    product: park.hostingCode ? byCode.get(park.hostingCode) : undefined,
  }));
}

export const ARC_COLORS: Record<HoloArc["kind"], [string, string]> = {
  energy: ["#34D399", "#38BDF8"],
  capital: ["#38BDF8", "#60A5FA"],
  risk: ["#F43F5E", "#FB7185"],
};

export const LAYER_LABEL: { flow: string; capital: string; risk: string; parks: string } = {
  flow: "能源流",
  capital: "资金流",
  risk: "风险热力",
  parks: "园区节点",
};

/** 托管状态展示 */
export const HOSTING_STATUS_TEXT: Record<string, string> = {
  funding: "募集中",
  running: "运行中",
  matured: "已到期",
  terminated: "已终止",
};


