import type { Metadata } from "next";
import { HoloWorldPage } from "@/components/holo/HoloWorldPage";

export const metadata: Metadata = {
  title: "全球情报 · 港华能源零碳智慧园区能源运营平台",
  description: "全球航运、地缘、能源与政策情报叠加全球能源地图，作为零碳智慧园区能源运营与行业研究的外部环境参考。",
};

export default function WorldPage() {
  return <HoloWorldPage />;
}
