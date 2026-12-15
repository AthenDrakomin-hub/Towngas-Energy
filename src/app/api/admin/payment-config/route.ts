import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { getRechargeChannels, setRechargeChannels } from "@/lib/recharge-config";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

/** 充值通道配置：后台配置，前端展示 */
export async function GET() {
  try {
    await requireScope("finance");
    const channels = await getRechargeChannels(true);
    return ok({ channels });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireScope("finance");
    const body = (await req.json().catch(() => ({}))) as { channels?: unknown };
    const saved = await setRechargeChannels(body.channels);
    await writeAdminLog(admin, "recharge.channels.update", "platform_config", "recharge.channels", {
      count: saved.length,
    });
    await logTerminal("warn", "通道", `后台更新充值通道 | 共 ${saved.length} 个`);
    return ok({ channels: saved });
  } catch (err) {
    return errorResponse(err);
  }
}
