import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, sessions, userPhones, users } from "@/db/schema";
import { errorResponse, ok, requireScope, hashPassword } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { applyLedger } from "@/lib/ledger";
import { logTerminal } from "@/lib/logs";
import { ROLE_LABEL } from "@/lib/admin-labels";
import { normalizeKycStatus } from "@/lib/kyc";

export const dynamic = "force-dynamic";

const CREATE_ROLES = ["user", "admin", "ops", "finance", "observer", "support", "bot"];

/** 用户列表：支持关键词、角色、状态筛选与分页 */
export async function GET(req: Request) {
  try {
    await requireScope("users");
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 20)));
    const keyword = String(searchParams.get("keyword") || "").trim();
    const role = String(searchParams.get("role") || "").trim();
    const status = String(searchParams.get("status") || "").trim();

    const conditions = [];
    if (keyword) {
      conditions.push(or(like(users.username, `%${keyword}%`), like(users.nickname, `%${keyword}%`)));
    }
    if (role) conditions.push(eq(users.role, role));
    if (status) conditions.push(eq(users.status, status));
    const where = conditions.length ? and(...conditions) : undefined;

    const [totalRow] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(where);

    const list = await db
      .select({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        role: users.role,
        status: users.status,
        kycStatus: users.kycStatus,
        idCard: users.idCard,
        realName: users.realName,
        tags: users.tags,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
        balance: accounts.balance,
        frozen: accounts.frozen,
        phone: sql<string | null>`(select phone from ${userPhones} where ${userPhones.userId} = ${users.id} order by id desc limit 1)`,
        lastIp: sql<string | null>`(select ip from ${sessions} where ${sessions.userId} = ${users.id} order by created_at desc limit 1)`,
      })
      .from(users)
      .leftJoin(accounts, eq(accounts.userId, users.id))
      .where(where)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const normalized = list.map((u) => {
      const { idCard, ...rest } = u;
      return {
        ...rest,
        kycStatus: normalizeKycStatus({ kycStatus: u.kycStatus, realName: u.realName, idCard }),
      };
    });
    return ok({ list: normalized, page, pageSize, total: totalRow?.n ?? list.length });
  } catch (err) {
    return errorResponse(err);
  }
}

/** 新建用户（管理员/运营等），可选初始积分 */
export async function POST(req: Request) {
  try {
    const admin = await requireScope("users");
    const body = (await req.json().catch(() => ({}))) as {
      username?: string;
      nickname?: string;
      password?: string;
      role?: string;
      initialPoints?: number;
    };
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");
    const role = String(body.role ?? "user");
    const nickname = String(body.nickname ?? "").trim() || `用户·${username}`;
    const initialPoints = Math.floor(Number(body.initialPoints ?? 0));

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      return Response.json({ ok: false, message: "用户名需为 3–20 位字母、数字或下划线" }, { status: 400 });
    }
    if (password.length < 6) {
      return Response.json({ ok: false, message: "密码至少 6 位" }, { status: 400 });
    }
    if (!CREATE_ROLES.includes(role)) {
      return Response.json({ ok: false, message: "角色不合法" }, { status: 400 });
    }
    if (role === "admin" && admin.role !== "super") {
      return Response.json({ ok: false, message: "仅超级管理员可创建管理员账号" }, { status: 403 });
    }
    if (!Number.isFinite(initialPoints) || initialPoints < 0 || initialPoints > 10000000) {
      return Response.json({ ok: false, message: "初始积分需在 0–10,000,000 之间" }, { status: 400 });
    }

    const exists = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (exists.length) {
      return Response.json({ ok: false, message: "用户名已存在" }, { status: 409 });
    }

    const created = await db
      .insert(users)
      .values({
        username,
        passwordHash: hashPassword(password),
        nickname: nickname.slice(0, 24),
        role,
        status: "active",
        kycStatus: "unverified",
        tags: ["后台创建"],
      })
      .returning({ id: users.id });
    const userId = created[0].id;
    await db.insert(accounts).values({ userId, balance: 0 }).onConflictDoNothing();
    if (initialPoints > 0) {
      await applyLedger({
        userId,
        amount: initialPoints,
        type: "grant",
        refId: `admin:create:${userId}`,
        remark: `后台新建用户初始积分（${admin.nickname}）`,
      });
    }
    await writeAdminLog(admin, "user.create", "user", String(userId), { username, role, initialPoints });
    await logTerminal("info", "用户", `后台新建用户 ${username} | 角色=${ROLE_LABEL[role] ?? role}`);

    return ok({
      user: {
        id: userId,
        username,
        nickname,
        role,
        status: "active",
        balance: initialPoints,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
