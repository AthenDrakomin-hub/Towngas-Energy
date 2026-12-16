import type { Metadata } from "next";
import { HoloHistoryPage } from "@/components/holo/HoloHistoryPage";

export const metadata: Metadata = {
  title: "历史指标 · 港华能源零碳智慧园区能源运营平台",
  description:
    "港华能源 10 选 5 能源板块竞标历史指标：中标次数、连续未中标期数、板块走势与历史结果。",
};

export default function HistoryPage() {
  return <HoloHistoryPage />;
}
