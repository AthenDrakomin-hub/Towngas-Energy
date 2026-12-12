import { errorResponse, ok } from "@/lib/auth";
import { sectorHistory } from "@/lib/sectors";

export const dynamic = "force-dynamic";

/** 近 N 期开奖记录 */
export async function GET(req: Request) {
  try {
    const limit = Math.min(Number(new URL(req.url).searchParams.get("limit") ?? 12), 60);
    return ok(await sectorHistory(limit));
  } catch (err) {
    return errorResponse(err);
  }
}
