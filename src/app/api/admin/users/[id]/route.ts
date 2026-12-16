import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  bets,
  hostingSubscriptions,
  ledgerEntries,
  notifications,
  rounds,
  sectorBets,
  sessions,
  userPhones,
  userTasks,
  users,
} from "@/db/schema";
import { errorResponse, ok, requireScope, hashPassword, revokeAllSessions } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { applyLedger } from "@/lib/ledger";
import { logTerminal } from "@/lib/logs";
import { ROLE_LABEL } from "@/lib/admin-labels";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const VALID_ROLES = ["super", "admin", "ops", "finance", "observer", "support", "user", "bot"];
const VALID_STATUS = ["active", "banned", "shadow_banned", "cooldown"];

/** 用户详情（最新主线：10选5 记录、托管持仓、积分流水、登录会话） */
export async function GET(_req: Request, ctx: Ctx) {
  try {
    await requireScope("users");
    const { id } = await ctx.params;
    const userId = Number(id);
    if (!Number.isFinite(userId)) return Response.json({ ok: false, message: "用户不存在" }, { status: 404 });

    const [row] = await db
      .select({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        role: users.role,
        status: users.status,
        tags: users.tags,
        kycStatus: users.kycStatus,
        realName: users.realName,
        idCard: users.idCard,
        kycSubmittedAt: users.kycSubmittedAt,
        kycReviewedAt: users.kycReviewedAt,
        kycReviewNote: users.kycReviewNote,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
        lastSeenAt: users.lastSeenAt,
        balance: accounts.balance,
        frozen: accounts.frozen,
        lifetimeGrant: accounts.lifetimeGrant,
        phone: sql<string | null>`(select phone from ${userPhones} where ${userPhones.userId} = ${users.id} order by id desc limit 1)`,
        lastIp: sql<string | null>`(select ip from ${sessions} where ${sessions.userId} = ${users.id} order by created_at desc limit 1)`,
      })
      .from(users)
      .leftJoin(accounts, eq(accounts.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);
    if (!row) return Response.json({ ok: false, message: "用户不存在" }, { status: 404 });

    const recentSectorBets = await db
      .select({
        id: sectorBets.id,
        roundCode: rounds.code,
        sectorKey: sectorBets.sectorKey,
        stake: sectorBets.stake,
        status: sectorBets.status,
        payout: sectorBets.payout,
        createdAt: sectorBets.createdAt,
        winners: rounds.sectorWinners,
      })
      .from(sectorBets)
      .innerJoin(rounds, eq(rounds.id, sectorBets.roundId))
      .where(eq(sectorBets.userId, userId))
      .orderBy(desc(sectorBets.id))
      .limit(30);

    const subscriptions = await db
      .select()
      .from(hostingSubscriptions)
      .where(eq(hostingSubscriptions.userId, userId))
      .orderBy(desc(hostingSubscriptions.id))
      .limit(30);

    const recentLedger = await db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.userId, userId))
      .orderBy(desc(ledgerEntries.id))
      .limit(30);

    const loginSessions = await db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId))
      .orderBy(desc(sessions.createdAt))
      .limit(10);

    const [betAgg] = await db
      .select({
        total: sql<number>`count(*)::int`,
        settled: sql<number>`count(*) filter (where ${sectorBets.status} in ('won','lost'))::int`,
        won: sql<number>`count(*) filter (where ${sectorBets.status} = 'won')::int`,
        staked: sql<number>`coalesce(sum(${sectorBets.stake}),0)::int`,
        payout: sql<number>`coalesce(sum(${sectorBets.payout}),0)::int`,
      })
      .from(sectorBets)
      .where(eq(sectorBets.userId, userId));

    const [subAgg] = await db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${hostingSubscriptions.status} = 'active')::int`,
        principal: sql<number>`coalesce(sum(${hostingSubscriptions.amount}) filter (where ${hostingSubscriptions.status} = 'active'),0)::int`,
      })
      .from(hostingSubscriptions)
      .where(eq(hostingSubscriptions.userId, userId));

    return ok({
      user: row,
      stats: { sector: betAgg, hosting: subAgg },
      recentSectorBets,
      subscriptions,
      recentLedger,
      loginSessions,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 编辑用户资料 / 角色 / 状态 / 重置密码 */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const admin = await requireScope("users");
    const { id } = await ctx.params;
    const userId = Number(id);
    const target = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
    if (!target) return Response.json({ ok: false, message: "用户不存在" }, { status: 404 });

    const body = (await req.json().catch(() => ({}))) as {
      nickname?: string;
      role?: string;
      status?: string;
      password?: string;
      tags?: string[];
    };
    const patch: Record<string, unknown> = {};

    if (body.nickname !== undefined) {
      const nickname = String(body.nickname).trim().slice(0, 24);
      if (!nickname) return Response.json({ ok: false, message: "昵称不能为空" }, { status: 400 });
      patch.nickname = nickname;
    }
    if (body.role !== undefined) {
      const role = String(body.role);
      if (!VALID_ROLES.includes(role)) return Response.json({ ok: false, message: "角色不合法" }, { status: 400 });
      if (role === "super" && admin.role !== "super") {
        return Response.json({ ok: false, message: "仅超级管理员可授予超级管理员角色" }, { status: 403 });
      }
      if (userId === admin.id && role !== target.role) {
        return Response.json({ ok: false, message: "不能修改自己的角色" }, { status: 400 });
      }
      patch.role = role;
    }
    if (body.status !== undefined) {
      const status = String(body.status);
      if (!VALID_STATUS.includes(status)) return Response.json({ ok: false, message: "状态不合法" }, { status: 400 });
      if (userId === admin.id && status !== "active") {
        return Response.json({ ok: false, message: "不能禁用/封禁当前登录账号" }, { status: 400 });
      }
      patch.status = status;
    }
    if (body.password !== undefined) {
      const password = String(body.password);
      if (password.length < 6) return Response.json({ ok: false, message: "密码至少 6 位" }, { status: 400 });
      patch.passwordHash = hashPassword(password);
    }
    if (body.tags !== undefined) {
      if (!Array.isArray(body.tags)) return Response.json({ ok: false, message: "标签格式错误" }, { status: 400 });
      patch.tags = body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10);
    }

    if (Object.keys(patch).length) {
      await db.update(users).set(patch).where(eq(users.id, userId));
      if (patch.status === "banned" || patch.passwordHash) await revokeAllSessions(userId);
      await writeAdminLog(admin, "user.update", "user", String(userId), {
        fields: Object.keys(patch).map((k) => (k === "passwordHash" ? "password" : k)),
        role: patch.role,
        status: patch.status,
      });
      await logTerminal("warn", "用户", `后台编辑用户 ${target.username} | ${Object.keys(patch).join(",")}`);
    }
    return ok({ updated: Object.keys(patch) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 删除用户（存在竞标/托管业务记录或系统账号时保护，不允许删除） */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const admin = await requireScope("users");
    const { id } = await ctx.params;
    const userId = Number(id);
    const target = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
    if (!target) return Response.json({ ok: false, message: "用户不存在" }, { status: 404 });
    if (userId === admin.id) return Response.json({ ok: false, message: "不能删除当前登录账号" }, { status: 400 });
    if (target.role === "system" || target.username.startsWith("__")) {
      return Response.json({ ok: false, message: "系统账号不允许删除" }, { status: 400 });
    }
    if (target.role === "super" && admin.role !== "super") {
      return Response.json({ ok: false, message: "仅超级管理员可删除超级管理员" }, { status: 403 });
    }

    const [betCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(sectorBets)
      .where(eq(sectorBets.userId, userId));
    const [legacyBetCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(bets)
      .where(eq(bets.userId, userId));
    const [subCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(hostingSubscriptions)
      .where(eq(hostingSubscriptions.userId, userId));
    const [ledgerCount] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.userId, userId));
    if (
      (betCount?.n ?? 0) > 0 ||
      (legacyBetCount?.n ?? 0) > 0 ||
      (subCount?.n ?? 0) > 0 ||
      (ledgerCount?.n ?? 0) > 0
    ) {
      return Response.json(
        { ok: false, message: "该用户已存在竞标、托管或积分流水记录，请改用禁用/封禁，避免影响账务与项目进度" },
        { status: 400 },
      );
    }

    await db.transaction(async (tx) => {
      await tx.delete(notifications).where(eq(notifications.userId, userId));
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      await tx.delete(userTasks).where(eq(userTasks.userId, userId));
      await tx.delete(userPhones).where(eq(userPhones.userId, userId));
      await tx.delete(ledgerEntries).where(eq(ledgerEntries.userId, userId));
      await tx.delete(accounts).where(eq(accounts.userId, userId));
      await tx.delete(users).where(eq(users.id, userId));
    });
    await writeAdminLog(admin, "user.delete", "user", String(userId), { username: target.username });
    await logTerminal("warn", "用户", `后台删除用户 ${target.username}`);
    return ok({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 用户操作：调整积分 / 封禁状态 / 会话 / 重置密码 / 标签 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const admin = await requireScope("users");
    const { id } = await ctx.params;
    const userId = Number(id);
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      amount?: number;
      remark?: string;
      tags?: string[];
      note?: string;
    };
    const action = body.action ?? "";
    const target = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
    if (!target) return Response.json({ ok: false, message: "用户不存在" }, { status: 404 });

    switch (action) {
      case "adjust-points": {
        const amount = Math.round(Number(body.amount ?? 0));
        if (!amount) return Response.json({ ok: false, message: "调整数量不能为 0" }, { status: 400 });
        const balance = await applyLedger({
          userId,
          amount,
          type: "adjust",
          refId: `admin:${admin.id}`,
          remark: body.remark || `管理端积分调整（${admin.nickname}）`,
        });
        await writeAdminLog(admin, "adjust-points", "user", String(userId), { amount, balance });
        return ok({ balance });
      }
      case "ban":
        await db.update(users).set({ status: "banned" }).where(eq(users.id, userId));
        await revokeAllSessions(userId);
        await writeAdminLog(admin, "ban", "user", String(userId), {});
        await logTerminal("warn", "控制台", `用户 ${target.username} 已被封禁`);
        return ok({ status: "banned" });
      case "unban":
        await db.update(users).set({ status: "active" }).where(eq(users.id, userId));
        await writeAdminLog(admin, "unban", "user", String(userId), {});
        return ok({ status: "active" });
      case "shadow-ban":
        await db.update(users).set({ status: "shadow_banned" }).where(eq(users.id, userId));
        await writeAdminLog(admin, "shadow-ban", "user", String(userId), {});
        await logTerminal("warn", "控制台", `用户 ${target.username} 已进入影子封禁`);
        return ok({ status: "shadow_banned" });
      case "kick":
        await revokeAllSessions(userId);
        await writeAdminLog(admin, "kick", "user", String(userId), {});
        return ok({ kicked: true });
      case "reset-password": {
        const pwd = `CNX@${Math.floor(Math.random() * 900000 + 100000)}`;
        await db.update(users).set({ passwordHash: hashPassword(pwd) }).where(eq(users.id, userId));
        await revokeAllSessions(userId);
        await writeAdminLog(admin, "reset-password", "user", String(userId), {});
        return ok({ password: pwd });
      }
      case "tags":
        await db.update(users).set({ tags: body.tags ?? [] }).where(eq(users.id, userId));
        await writeAdminLog(admin, "tags", "user", String(userId), { tags: body.tags ?? [] });
        return ok({ tags: body.tags ?? [] });
      case "cooldown":
        await db.update(users).set({ status: "cooldown" }).where(eq(users.id, userId));
        await writeAdminLog(admin, "cooldown", "user", String(userId), { note: body.note ?? "" });
        return ok({ status: "cooldown" });
      default:
        return Response.json({ ok: false, message: "未知操作" }, { status: 400 });
    }
  } catch (err) {
    return errorResponse(err);
  }
}
