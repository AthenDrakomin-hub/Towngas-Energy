import type { Metadata } from "next";
import { HoloHistoryPage } from "@/components/holo/HoloHistoryPage";

export const metadata: Metadata = {
  title: "历史指标 · 港华能源零碳智慧园区能源运营平台",
  description:
    "港华能源 10 选 5 能源板块竞标历史指标：中标频次、当前遗漏、热门板块滚动趋势与历史中标记录。",
};

export default function HistoryPage() {
  return <HoloHistoryPage />;
}
