import type { Metadata } from "next";
import { BrandLanding } from "@/components/brand/BrandLanding";

export const metadata: Metadata = {
  title: "港華能源 · 零碳先行，從一座園區開始",
  description:
    "港華能源（Towngas Energy）是香港中華煤氣集團核心成員、港華智慧能源（01083.HK）可再生能源業務品牌，定位全球領先的「氣派」能源互聯網聚合服務商，以零碳智慧工業園區為核心場景，提供分佈式光伏、新型儲能、充換電、多能聯供與能效管理、碳管理、綠電交易、資產托管等一站式服務。",
  openGraph: {
    title: "港華能源 · 零碳先行，從一座園區開始",
    description:
      "全國 24 個省、自治區、直轄市佈局超過 3,500 個智慧能源項目，落實發展 128 個零碳智慧工業園區。",
    type: "website",
  },
};

export default function Page() {
  return <BrandLanding />;
}
