import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

/** 公开配置：登录页等前端读取后端可配置项 */
export async function GET() {
  const cfg = await getConfig(true);
  const intervalSec = Number(cfg.smsIntervalSec);
  return Response.json(
    {
      ok: true,
      data: {
        smsIntervalSec: Number.isFinite(intervalSec) && intervalSec >= 5 && intervalSec <= 600 ? Math.floor(intervalSec) : 60,
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
