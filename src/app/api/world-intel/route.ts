import { getWorldIntelSnapshot } from "@/lib/intel/aggregator";
import { WORLD_INTEL_STATIC, type WorldIntelSnapshot } from "@/lib/world-intel";

export const dynamic = "force-dynamic";

/**
 * GET /api/world-intel
 *
 * 公开只读接口：返回归一化后的全球能源情报快照（运营种子 + 可选 data/world-intel.json 覆盖）。
 * 任何异常都返回静态兜底（source=static, degraded=true），保证页面可读。
 */
export async function GET() {
  try {
    const snapshot = await getWorldIntelSnapshot();
    return Response.json(
      { ok: true, data: snapshot },
      {
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
        },
      },
    );
  } catch {
    const now = new Date().toISOString();
    const fallback: WorldIntelSnapshot = {
      generatedAt: now,
      source: "static",
      degraded: true,
      signals: WORLD_INTEL_STATIC.map((s) => ({ ...s, observedAt: now })),
    };
    return Response.json({ ok: true, data: fallback });
  }
}
