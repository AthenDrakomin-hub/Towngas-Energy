import { Shell } from "@/components/Shell";
import { HostingDetail } from "@/components/invest/HostingDetail";

/** /invest/hosting/[code] — 节能托管项目详情（指标 / 月度考核 / 认购 / 结算口径） */
export default async function HostingDetailPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <Shell>
      <HostingDetail code={code} />
    </Shell>
  );
}
