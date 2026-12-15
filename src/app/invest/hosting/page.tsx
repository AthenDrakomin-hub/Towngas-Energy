import type { Metadata } from "next";
import { HostingListPage } from "@/components/holo/HostingListPage";

export const metadata: Metadata = {
  title: "节能托管 · 港华能源",
  description:
    "港华能源零碳园区合同能源管理（EMC）节能托管项目列表：查看项目募集进度、目标节能率、效益分享比例与托管期限，进入项目详情参与认购。",
};

/** /invest/hosting —— 节能托管项目列表（与 10 选 5 竞标分开展示） */
export default function HostingIndexPage() {
  return <HostingListPage />;
}
