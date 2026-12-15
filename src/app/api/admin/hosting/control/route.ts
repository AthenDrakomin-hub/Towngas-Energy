import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { hostingPeriods, hostingProducts, hostingSeedPlans, hostingSubscriptions, users } from "@/db/schema";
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
export async function GET(req: Request) {
  try {
    await requireScope("hosting");
    const url = new URL(req.url);
    const detailId = Number(url.searchParams.get("productId") || 0);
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

    const detail = detailId
      ? {
          product: data.find((p) => p.id === detailId) ?? null,
          plans: (byProduct.get(detailId) ?? []).map((r) => ({
            id: r.id,
            planDate: r.planDate,
            amount: r.amount,
            appliedAt: r.appliedAt,
          })),
        }
      : null;

    return ok({ products: data, detail });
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

    if (action === "update") {
      const [current] = await db.select().from(hostingProducts).where(eq(hostingProducts.id, productId)).limit(1);
      if (!current) return Response.json({ ok: false, message: "项目不存在" }, { status: 404 });
      const patch: Partial<typeof hostingProducts.$inferInsert> = {};
      if (body.name !== undefined) {
        const name = String(body.name).trim().slice(0, 80);
        if (!name) return Response.json({ ok: false, message: "项目名称不能为空" }, { status: 400 });
        patch.name = name;
      }
      if (body.siteName !== undefined) patch.siteName = String(body.siteName).trim().slice(0, 80) || current.siteName;
      if (body.tagline !== undefined) patch.tagline = String(body.tagline).trim().slice(0, 200);
      if (body.riskLevel !== undefined && ["low", "mid", "high"].includes(String(body.riskLevel))) {
        patch.riskLevel = String(body.riskLevel);
      }
      if (body.targetRatePct !== undefined) {
        const pct = Number(body.targetRatePct);
        if (!Number.isFinite(pct) || pct <= 0 || pct > 90) {
          return Response.json({ ok: false, message: "目标节能率需为 0–90 之间的百分比" }, { status: 400 });
        }
        patch.targetRateBp = Math.round(pct * 100);
      }
      if (body.investorSharePct !== undefined) {
        const pct = Number(body.investorSharePct);
        if (!Number.isFinite(pct) || pct <= 0 || pct > 99) {
          return Response.json({ ok: false, message: "效益分享比例需为 0–99 之间的百分比" }, { status: 400 });
        }
        patch.investorShareBp = Math.round(pct * 100);
      }
      if (body.termDays !== undefined) {
        const days = Math.floor(Number(body.termDays));
        if (!Number.isFinite(days) || days < 1 || days > 3650) {
          return Response.json({ ok: false, message: "托管期限不合法" }, { status: 400 });
        }
        patch.termDays = days;
      }
      if (body.minAmount !== undefined) {
        const minAmount = Math.floor(Number(body.minAmount));
        if (!Number.isFinite(minAmount) || minAmount < 100) {
          return Response.json({ ok: false, message: "起投金额至少 100" }, { status: 400 });
        }
        patch.minAmount = minAmount;
      }
      if (body.totalQuota !== undefined) {
        const totalQuota = Math.floor(Number(body.totalQuota));
        if (!Number.isFinite(totalQuota) || totalQuota < 10000) {
          return Response.json({ ok: false, message: "总额度至少 10,000" }, { status: 400 });
        }
        if (totalQuota < current.raised) {
          return Response.json({ ok: false, message: "总额度不能小于当前已募集额度" }, { status: 400 });
        }
        patch.totalQuota = totalQuota;
      }
      if (body.baselineKwhMonth !== undefined) {
        const kwh = Math.floor(Number(body.baselineKwhMonth));
        if (!Number.isFinite(kwh) || kwh < 1) {
          return Response.json({ ok: false, message: "基准月能耗需大于 0" }, { status: 400 });
        }
        patch.baselineKwhMonth = kwh;
      }
      if (body.status !== undefined && ["funding", "running", "matured", "terminated"].includes(String(body.status))) {
        patch.status = String(body.status);
      }

      if (Object.keys(patch).length) {
        await db.update(hostingProducts).set(patch).where(eq(hostingProducts.id, productId));
        if (patch.totalQuota !== undefined && patch.totalQuota !== current.totalQuota) {
          const pendingRows = await db
            .select({ id: hostingSeedPlans.id })
            .from(hostingSeedPlans)
            .where(and(eq(hostingSeedPlans.productId, productId), isNull(hostingSeedPlans.appliedAt)));
          if (current.raised < Number(patch.totalQuota)) {
            await rebuildHostingSeedPlan(productId, Math.max(3, pendingRows.length || 30));
          }
        }
        await writeAdminLog(admin, "hosting.control.update", "hosting_product", String(productId), patch);
        await logTerminal("warn", "托管", `后台编辑托管项目 #${productId}：${Object.keys(patch).join("、")}`);
      }
      return ok({ updated: Object.keys(patch) });
    }

    if (action === "delete") {
      const [current] = await db.select().from(hostingProducts).where(eq(hostingProducts.id, productId)).limit(1);
      if (!current) return Response.json({ ok: false, message: "项目不存在" }, { status: 404 });
      const realSubs = await db
        .select({ id: hostingSubscriptions.id })
        .from(hostingSubscriptions)
        .innerJoin(users, eq(users.id, hostingSubscriptions.userId))
        .where(and(eq(hostingSubscriptions.productId, productId), eq(users.username, "__hosting_seed__")))
        .limit(1);
      const allSubs = await db
        .select({ id: hostingSubscriptions.id })
        .from(hostingSubscriptions)
        .where(eq(hostingSubscriptions.productId, productId));
      if (allSubs.length > realSubs.length) {
        return Response.json({ ok: false, message: "已有真实用户认购，不能删除；可改为终止项目" }, { status: 400 });
      }
      await db.transaction(async (tx) => {
        await tx.delete(hostingSeedPlans).where(eq(hostingSeedPlans.productId, productId));
        await tx.delete(hostingSubscriptions).where(eq(hostingSubscriptions.productId, productId));
        await tx.delete(hostingPeriods).where(eq(hostingPeriods.productId, productId));
        await tx.delete(hostingProducts).where(eq(hostingProducts.id, productId));
      });
      await writeAdminLog(admin, "hosting.control.delete", "hosting_product", String(productId), { code: current.code, name: current.name });
      await logTerminal("warn", "托管", `后台删除托管项目 ${current.code}「${current.name}」`);
      return ok({ deleted: true });
    }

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
