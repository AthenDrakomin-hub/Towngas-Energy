import type { Metadata } from "next";
import { BrandLanding } from "@/components/brand/BrandLanding";

export const metadata: Metadata = {
  title: "港華智慧能源 · 零碳，從一座園區開始",
  description:
    "港華智慧能源（01083.HK），香港中華煤氣集團成員。以分佈式光伏、儲能、虛擬電廠、碳管理與智慧平台，圍繞零碳智慧工業園區提供「源網荷儲」一體化解決方案。",
  openGraph: {
    title: "港華智慧能源 · 零碳，從一座園區開始",
    description:
      "128 個零碳智慧工業園區、2.8 GW 分佈式光伏併網、1,041 MWh 工商業儲能簽約，走向每一座城市。",
    type: "website",
  },
};

export default function Page() {
  return <BrandLanding />;
}
