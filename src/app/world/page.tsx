import type { Metadata } from "next";
import { HoloWorldPage } from "@/components/holo/HoloWorldPage";

export const metadata: Metadata = {
  title: "全球情报 · 港华智慧能源全息舱",
  description: "全球航运、地缘、能源与政策情报叠加全息地球，作为能源运营与投资决策的外部环境参考。",
};

export default function WorldPage() {
  return <HoloWorldPage />;
}
