import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * 连续研判（chase）全通道下线（2026-12-14）
 *
 * 目标形态只有两种在线模式：板块竞标（/api/sector）与节能托管（/api/hosting）。
 * 连续倍投属于方向型玩法，与 DR 需求响应竞价同期退役；
 * 历史计划与停止入口一并收口为 410，老客户端能拿到明确原因。
 */
export async function GET() {
  try {
    await requireUser();
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "连续研判计划已下线，平台现仅提供「板块竞标」与「节能托管」两种模式",
      },
      { status: 410 },
    );
  } catch (err) {
    return Response.json(
      { ok: false, code: "RETIRED", message: "连续研判计划已下线，平台现仅提供「板块竞标」与「节能托管」两种模式" },
      { status: 410 },
    );
  }
}

export async function POST() {
  try {
    await requireUser();
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "连续倍投计划已下线，请改用「板块竞标」：POST /api/sector/bets",
      },
      { status: 410 },
    );
  } catch (err) {
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "连续倍投计划已下线，请改用「板块竞标」：POST /api/sector/bets",
      },
      { status: 410 },
    );
  }
}

export async function DELETE() {
  try {
    await requireUser();
    return Response.json(
      {
        ok: false,
        code: "RETIRED",
        message: "连续研判计划已下线，历史计划不可再停止",
      },
      { status: 410 },
    );
  } catch (err) {
    return Response.json(
      { ok: false, code: "RETIRED", message: "连续研判计划已下线，历史计划不可再停止" },
      { status: 410 },
    );
  }
}
