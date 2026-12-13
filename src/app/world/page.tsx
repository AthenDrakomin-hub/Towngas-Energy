import type { Metadata } from "next";
import { WorldMonitorPanel } from "@/components/world/WorldMonitorPanel";

export const metadata: Metadata = {
  title: "全球能源情报 · 港华智慧能源",
  description: "嵌入 World Monitor 开源实时全球情报：地缘、冲突、航运枢纽、市场与国别风险，作为能源运营外部环境参考。",
};

/**
 * /world —— 全球能源与地缘情报
 *
 * 嵌入 World Monitor（koala73/worldmonitor）官方 embed 端点。
 * 官方 embed 页 CSP 允许 frame-ancestors *，无需代理或自托管即可嵌入。
 */
export default function WorldPage() {
  return <WorldMonitorPanel />;
}
