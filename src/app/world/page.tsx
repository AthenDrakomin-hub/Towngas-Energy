import type { Metadata } from "next";
import { WorldHoloPanel } from "@/components/world/WorldHoloPanel";

export const metadata: Metadata = {
  title: "全球能源情报 · 港华智慧能源",
  description: "全息数字沙盘：全国园区、枢纽与市场信号叠加实时全球情报，作为能源运营与投资决策的外部环境参考。",
};

/**
 * /world —— 全息数字沙盘
 *
 * 把「扁平地图 + 信息面板」升级为可交互、可降级的沙盘：
 * 左侧节点列表与情报摘要，右侧 ECharts 地图与节点详情卡，
 * World Monitor 作为可选实时源，失败时静态兜底，沙盘仍可用。
 */
export default function WorldPage() {
  return <WorldHoloPanel />;
}
