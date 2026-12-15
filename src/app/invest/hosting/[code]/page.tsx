import { HoloHostingDetail } from "@/components/holo/HoloHostingDetail";

/** /invest/hosting/[code] — 节能托管项目详情（全息舱版） */
export default async function HostingDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <HoloHostingDetail code={code} />;
}
