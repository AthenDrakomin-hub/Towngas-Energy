import type { Metadata } from "next";
import { HoloInvestDeck } from "@/components/holo/HoloInvestDeck";

export const metadata: Metadata = {
  title: "10 选 5 板块竞标全息舱 · 港华智慧能源",
  description:
    "港华智慧能源 10 选 5 板块竞标全息舱：每期 5 分钟、唯一中标结果，可选 1–5 个板块；实时呈现本期竞标榜、综合能源指数、全球情报与投资行动台。",
};

/**
 * /signal —— 10 选 5 板块竞标全息舱（节能托管已独立为 /invest/hosting）
 *
 * 复用现网接口（板块竞标 / 投资组合 / 全球情报），写操作仅复用 POST /api/sector/bets。
 */
export default function SignalPage() {
  return <HoloInvestDeck />;
}
