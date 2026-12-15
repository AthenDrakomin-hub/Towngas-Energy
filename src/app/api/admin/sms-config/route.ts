import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { getConfig, setConfig } from "@/lib/config";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

async function readInterval(): Promise<number> {
  const cfg = await getConfig(true);
  const raw = Number(cfg.smsIntervalSec);
  return Number.isFinite(raw) && raw >= 5 && raw <= 600 ? Math.floor(raw) : 60;
}

export async function GET() {
  try {
    await requireScope("content");
    return ok({ intervalSec: await readInterval() });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireScope("content");
    const body = (await req.json().catch(() => ({}))) as { intervalSec?: unknown };
    const intervalSec = Math.floor(Number(body.intervalSec));
    if (!Number.isFinite(intervalSec) || intervalSec < 5 || intervalSec > 600) {
      return Response.json({ ok: false, message: "短信间隔需为 5–600 秒的整数" }, { status: 400 });
    }
    await setConfig({ smsIntervalSec: intervalSec });
    await writeAdminLog(admin, "sms.config.update", "platform_config", "smsIntervalSec", { intervalSec });
    await logTerminal("warn", "短信", `后台更新短信发送间隔为 ${intervalSec} 秒（mock 通道）`);
    return ok({ intervalSec });
  } catch (err) {
    return errorResponse(err);
  }
}
