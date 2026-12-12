import { errorResponse, ok, requireUser } from "@/lib/auth";
import { ensureAgentProfile, getAgentOverview, listReferrals } from "@/lib/agent";

export const dynamic = "force-dynamic";

/** 推广节点总览：费率、累计返点、近 30 天趋势、绑定明细 */
export async function GET() {
  try {
    const user = await requireUser();
    await ensureAgentProfile(user.id);
    const overview = await getAgentOverview(user.id);
    return ok({ ...overview, referrals: await listReferrals(user.id) });
  } catch (err) {
    return errorResponse(err);
  }
}
