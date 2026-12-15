import type { Metadata } from "next";
import { HoloPortfolioPage } from "@/components/holo/HoloPortfolioPage";

export const metadata: Metadata = {
  title: "我的持仓 · 港华智慧能源全息舱",
  description: "港华能源 10 选 5 板块竞标记录、节能托管项目权益与积分流水。",
};

export default function MePage() {
  return <HoloPortfolioPage />;
}
