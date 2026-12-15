import type { Metadata } from "next";
import { HoloPortfolioPage } from "@/components/holo/HoloPortfolioPage";

export const metadata: Metadata = {
  title: "我的持仓 · 港华智慧能源全息舱",
  description: "10 选 5 竞标持仓、节能托管份额与积分流水。",
};

export default function MePage() {
  return <HoloPortfolioPage />;
}
