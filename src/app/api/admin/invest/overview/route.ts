import { sql } from "drizzle-orm";
import { db } from "@/db";
import { errorResponse, ok, requireScope } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * 投资模式 v2 对账总览：
 *   1) 各玩法的注单量 / 投注额 / 赔付额 / 平台净额（v_play_settlement）
 *   2) 托管项目的认购、待还本金、已发分红、已还本（v_hosting_reconcile）
 * 两个视图的 SUM 必须能对上账本流水，这是资金链路的唯一校验口径。
 */
export async function GET() {
  try {
    await requireScope("invest");
    const plays = await db.execute(sql`
      SELECT play_type,
             SUM(bet_count)::int    AS bet_count,
             SUM(stake_total)::int  AS stake_total,
             SUM(payout_total)::int AS payout_total,
             SUM(net_total)::int    AS net_total
      FROM v_play_settlement
      GROUP BY play_type
      ORDER BY net_total DESC
    `);
    const hosting = await db.execute(sql`
      SELECT code, name, raised::int AS raised, subscribed_amount::int AS subscribed_amount,
             principal_outstanding::int AS principal_outstanding,
             yield_paid::int AS yield_paid, principal_returned::int AS principal_returned,
             saving_amount_total::int AS saving_amount_total, investor_pool_total::int AS investor_pool_total
      FROM v_hosting_reconcile
      ORDER BY raised DESC
    `);
    return ok({ plays: plays.rows, hosting: hosting.rows });
  } catch (err) {
    return errorResponse(err);
  }
}
