import type { Metadata } from "next";
import { HoloInvestDeck } from "@/components/holo/HoloInvestDeck";

export const metadata: Metadata = {
  title: "全球能源投资全息舱 · 港华智慧能源",
  description:
    "港华智慧能源全球能源投资全息舱：全球能源与地缘情报、板块竞标与节能托管一屏联动，实时呈现本期竞标榜、综合能源指数与投资行动台。",
};

/**
 * /signal —— 进入平台后的默认首页：全息能源投资舱
 *
 * 复用现网接口（板块竞标 / 节能托管 / 投资组合 / 全球情报），写操作仅复用 POST /api/sector/bets。
 */
export default function SignalPage() {
  return <HoloInvestDeck />;
}
