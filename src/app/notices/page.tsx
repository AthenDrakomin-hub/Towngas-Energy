import type { Metadata } from "next";
import { HoloNoticesPage } from "@/components/holo/HoloNoticesPage";

export const metadata: Metadata = {
  title: "平台公告 · 港华能源零碳智慧园区能源运营平台",
  description: "港华能源·零碳智慧园区能源运营平台公告、系统维护与规则提醒。",
};

export default function NoticesPage() {
  return <HoloNoticesPage />;
}
