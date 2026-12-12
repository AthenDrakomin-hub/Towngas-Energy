import { errorResponse, ok } from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { productCatalog } from "@/lib/invest";

export const dynamic = "force-dynamic";

/** 投资产品目录：快频玩法矩阵 + 托管项目（公开，无需登录也能看产品与赔率） */
export async function GET() {
  try {
    await ensureBootstrap();
    return ok(await productCatalog());
  } catch (err) {
    return errorResponse(err);
  }
}
