import type { Metadata } from "next";
import { HoloInvestDeck } from "@/components/holo/HoloInvestDeck";

export const metadata: Metadata = {
  title: "10 选 5 能源板块竞标 · 港华能源零碳智慧园区能源运营平台",
  description:
    "港华能源 10 选 5 能源板块竞标全息舱：围绕分布式光伏、新型储能、充换电与柔性负荷、绿电交易、碳资产管理、虚拟电厂、能效管理、多能联供、区域供热与综合能源指数，每期 5 分钟开出 1 个中标板块，可选 1–5 个板块；实时呈现本期竞标榜、综合能源指数与全球情报。",
};

/**
 * /signal —— 10 选 5 板块竞标全息舱（节能托管已独立为 /invest/hosting）
 *
 * 复用现网接口（板块竞标 / 投资组合 / 全球情报），写操作仅复用 POST /api/sector/bets。
 */
export default function SignalPage() {
  return <HoloInvestDeck />;
}
