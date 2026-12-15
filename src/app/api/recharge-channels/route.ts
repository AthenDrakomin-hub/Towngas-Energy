import { getRechargeChannels } from "@/lib/recharge-config";

export const dynamic = "force-dynamic";

/** 前端展示：后台配置的启用充值通道 */
export async function GET() {
  try {
    const channels = await getRechargeChannels(false);
    return Response.json({ ok: true, data: channels }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: true, data: [] }, { headers: { "cache-control": "no-store" } });
  }
}
