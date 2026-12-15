import { asc } from "drizzle-orm";
import { db } from "@/db";
import { hostingProducts, hostingSeedPlans } from "@/db/schema";
import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import {
  advanceHostingSeedOneDay,
  ensureHostingSeedPlan,
  listHostingProducts,
  rebuildHostingSeedPlan,
  setHostingSeedPaused,
} from "@/lib/hosting";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

/**
 * 节能托管控盘
 * GET  -> 项目列表（含进度与种子计划摘要 / 未来几日计划）
 * POST -> action: pause | resume | rebuild | advance | create
 */
export async function GET() {
  try {
    await requireScope("hosting");
    const products = await listHostingProducts();
    const rows = await db
      .select()
      .from(hostingSeedPlans)
      .orderBy(asc(hostingSeedPlans.planDate), asc(hostingSeedPlans.id));

    const byProduct = new Map<number, typeof rows>();
    for (const row of rows) {
      const list = byProduct.get(row.productId) ?? [];
      list.push(row);
      byProduct.set(row.productId, list);
    }

    const data = products.map((p) => {
      const plans = byProduct.get(p.id) ?? [];
      const pending = plans.filter((r) => !r.appliedAt);
      return {
        ...p,
        seedPlan: {
          totalDays: plans.length,
          appliedDays: plans.length - pending.length,
          remainingDays: pending.length,
          paused: Boolean((p as { seedPaused?: boolean }).seedPaused),
          nextDate: pending[0]?.planDate ?? null,
          nextAmount: pending[0]?.amount ?? null,
          upcoming: pending.slice(0, 7).map((r) => ({ planDate: r.planDate, amount: r.amount })),
          remainingPlanned: pending.reduce((sum, r) => sum + r.amount, 0),
        },
      };
    });

    return ok({ products: data });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireScope("hosting");
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action ?? "");

    if (action === "create") {
      const name = String(body.name ?? "").trim();
      const siteName = String(body.siteName ?? "").trim();
      const tagline = String(body.tagline ?? "").trim();
      const totalQuota = Math.floor(Number(body.totalQuota ?? 0));
      const minAmount = Math.floor(Number(body.minAmount ?? 10000));
      const termDays = Math.floor(Number(body.termDays ?? 90));
      const targetRatePct = Number(body.targetRatePct ?? 12);
      const investorSharePct = Number(body.investorSharePct ?? 60);
      const baselineKwhMonth = Math.floor(Number(body.baselineKwhMonth ?? 300000));
      const days = Math.floor(Number(body.days ?? 30));
      const riskLevel = ["low", "mid", "high"].includes(String(body.riskLevel)) ? String(body.riskLevel) : "mid";
      const seedInitialRaised = Math.max(0, Math.floor(Number(body.initialRaised ?? 0)));

      if (!name || !siteName) return Response.json({ ok: false, message: "项目名称与园区不能为空" }, { status: 400 });
      if (!Number.isFinite(totalQuota) || totalQuota < 10000) {
        return Response.json({ ok: false, message: "总额度至少 10,000" }, { status: 400 });
      }
      if (seedInitialRaised >= totalQuota) {
        return Response.json({ ok: false, message: "初始募集必须小于总额度" }, { status: 400 });
      }
      if (!Number.isFinite(days) || days < 3 || days > 180) {
        return Response.json({ ok: false, message: "种子天数需在 3–180 之间" }, { status: 400 });
      }
      const code = String(body.code ?? "").trim() || `EMC-${Date.now().toString(36).toUpperCase()}`;

      const inserted = await db
        .insert(hostingProducts)
        .values({
          code,
          name,
          siteName,
          tagline,
          baselineKwhMonth: Number.isFinite(baselineKwhMonth) && baselineKwhMonth > 0 ? baselineKwhMonth : 300000,
          targetRateBp: Math.max(100, Math.min(9000, Math.round(targetRatePct * 100))),
          investorShareBp: Math.max(100, Math.min(9900, Math.round(investorSharePct * 100))),
          unitPriceFen: 65,
          termDays: Math.max(1, termDays),
          minAmount: Math.max(100, minAmount),
          totalQuota,
          raised: seedInitialRaised,
          riskLevel,
          status: "funding",
        })
        .returning();
      if (!inserted[0]) return Response.json({ ok: false, message: "创建失败" }, { status: 500 });

      await ensureHostingSeedPlan(
        { id: inserted[0].id, status: "funding", raised: seedInitialRaised, totalQuota },
        { days },
      );
      await writeAdminLog(admin, "hosting.control.create", "hosting_product", String(inserted[0].id), {
        code,
        name,
        totalQuota,
        days,
      });
      await logTerminal("info", "托管", `后台新建托管项目 ${code}「${name}」，总额度 ${totalQuota}，每日种子计划 ${days} 天`);
      return ok({ product: inserted[0] });
    }

    const productId = Number(body.productId ?? 0);
    if (!productId) return Response.json({ ok: false, message: "缺少 productId" }, { status: 400 });

    if (action === "pause" || action === "resume") {
      const paused = action === "pause";
      const found = await setHostingSeedPaused(productId, paused);
      if (!found) return Response.json({ ok: false, message: "项目不存在" }, { status: 404 });
      await writeAdminLog(admin, `hosting.control.${action}`, "hosting_product", String(productId), { paused });
      await logTerminal("warn", "托管", `后台${paused ? "暂停" : "恢复"}项目 #${productId} 种子进度`);
      return ok({ paused });
    }

    if (action === "rebuild") {
      const days = Math.floor(Number(body.days ?? 30));
      if (!Number.isFinite(days) || days < 3 || days > 180) {
        return Response.json({ ok: false, message: "种子天数需在 3–180 之间" }, { status: 400 });
      }
      const result = await rebuildHostingSeedPlan(productId, days);
      if (!result) return Response.json({ ok: false, message: "项目不存在" }, { status: 404 });
      await writeAdminLog(admin, "hosting.control.rebuild", "hosting_product", String(productId), result);
      await logTerminal("warn", "托管", `后台重置项目 #${productId} 剩余种子计划为 ${days} 天`);
      return ok(result);
    }

    if (action === "advance") {
      const result = await advanceHostingSeedOneDay(productId);
      if (!result) return Response.json({ ok: false, message: "无待执行计划或项目已满员/非募集中" }, { status: 400 });
      await writeAdminLog(admin, "hosting.control.advance", "hosting_product", String(productId), result);
      await logTerminal("info", "托管", `后台手动推进项目 #${productId} 一天种子计划：${result.planDate} +${result.added}`);
      return ok(result);
    }

    return Response.json({ ok: false, message: "未知操作" }, { status: 400 });
  } catch (err) {
    return errorResponse(err);
  }
}
