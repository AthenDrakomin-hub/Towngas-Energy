import type { Metadata } from "next";
import { HoloPortfolioPage } from "@/components/holo/HoloPortfolioPage";

export const metadata: Metadata = {
  title: "我的持仓 · 港华能源零碳智慧园区能源运营平台",
  description: "港华能源能源板块竞标记录、节能托管项目权益与额度流水。",
};

export default function MePage() {
  return <HoloPortfolioPage />;
}
