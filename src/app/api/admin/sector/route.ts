import { eq } from "drizzle-orm";
import { db } from "@/db";
import { rounds } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { getConfig } from "@/lib/config";
import { ensureRoundForWindow, windowBounds } from "@/lib/engine";
import { MAX_PICKS, SECTORS, SECTOR_BY_KEY, sectorSnapshot } from "@/lib/sectors";
import { writeAdminLog } from "@/lib/admin";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

async function currentRound() {
  const { start } = windowBounds("5m");
  const cfg = await getConfig();
  return ensureRoundForWindow(start, cfg, "5m");
}

/**
 * 10 选 5 后台控盘
 * GET  -> 当前期 + 10 个板块 + 已设置的中标预设 + 当前快照
 * POST -> { winners: string[] | null }；5 个合法板块 = 预设本期中标；null = 清除预设，恢复随机抽 5 个
 */
export async function GET() {
  try {
    await ensureBootstrap();
    await requireScope("rounds");
    const round = await currentRound();
    return ok({
      round: {
        id: round.id,
        code: round.code,
        status: round.status,
        periodType: round.periodType,
      },
      sectors: SECTORS,
      presetWinners: round.sectorWinners ?? [],
      snapshot: await sectorSnapshot(round.id),
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    await ensureBootstrap();
    const admin = await requireScope("rounds");
    const round = await currentRound();
    if (round.status !== "betting" && round.status !== "locked") {
      return Response.json({ ok: false, message: "当前期已结算，下一期再设置" }, { status: 400 });
    }

    const body = (await req.json().catch(() => ({}))) as { winners?: unknown };
    let winners: string[] | null = null;

    if (body.winners !== null && body.winners !== undefined) {
      if (!Array.isArray(body.winners) || body.winners.length !== MAX_PICKS) {
        return Response.json({ ok: false, message: `需要恰好选择 ${MAX_PICKS} 个板块` }, { status: 400 });
      }
      const keys = body.winners.map((k) => String(k));
      if (new Set(keys).size !== MAX_PICKS || keys.some((k) => !SECTOR_BY_KEY[k])) {
        return Response.json({ ok: false, message: "板块不合法或存在重复" }, { status: 400 });
      }
      winners = keys;
    }

    await db
      .update(rounds)
      .set({ sectorWinners: winners ?? [], sectorLeader: winners?.[0] ?? null })
      .where(eq(rounds.id, round.id));

    await writeAdminLog(admin, "sector-control", "round", round.code, { winners });
    await logTerminal(
      "warn",
      "控制台",
      winners
        ? `后台预设本期 ${round.code} 中标板块：${winners.map((k) => SECTOR_BY_KEY[k].label).join("、")}`
        : `后台清除 ${round.code} 预设，改为随机抽取`,
    );

    return ok({
      round: { id: round.id, code: round.code, status: round.status, periodType: round.periodType },
      sectors: SECTORS,
      presetWinners: winners ?? [],
      snapshot: await sectorSnapshot(round.id),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
