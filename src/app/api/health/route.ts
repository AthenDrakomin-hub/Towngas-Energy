import { sql } from "drizzle-orm";
import { db } from "@/db";
import { PLATFORM } from "@/lib/constants";

export const dynamic = "force-dynamic";

/** 公开健康检查：应用进程 + 数据库连通性（供外部监控使用） */
export async function GET() {
  const startedAt = Date.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json(
      {
        ok: true,
        service: "towngas-holo",
        platform: PLATFORM.fullName,
        node: PLATFORM.node,
        db: "up",
        time: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      {
        ok: false,
        service: "towngas-holo",
        platform: PLATFORM.fullName,
        node: PLATFORM.node,
        db: "down",
        time: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
