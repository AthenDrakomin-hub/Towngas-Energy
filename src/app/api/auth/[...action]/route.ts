import { cookies, headers } from "next/headers";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import {
  SESSION_COOKIE,
  checkLoginRateLimit,
  createSession,
  errorResponse,
  getClientIp,
  getSessionUser,
  hashPassword,
  ok,
  recordLoginAttempt,
  revokeSession,
  verifyPassword,
} from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { sendSmsCode, verifySmsLogin } from "@/lib/sms";
import { getConfig } from "@/lib/config";
import { applyLedger } from "@/lib/ledger";
import { ensureDailyTasks } from "@/lib/gamification";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string[] }> };

/** 密碼重設申請的輕量限流：同一 IP 十分鐘最多 5 次（容器重啟即清空，夠用） */
const forgotHits = new Map<string, number[]>();
function allowForgot(ip: string) {
  const now = Date.now();
  const recent = (forgotHits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 5) return false;
  recent.push(now);
  forgotHits.set(ip, recent);
  return true;
}

/** 把 [action] catch-all 的数组拼成路径字符串，例如 ["sms","send"] → "sms/send" */
function joinAction(action: string[]): string {
  return action.join("/");
}

export async function POST(req: Request, ctx: Ctx) {
  const { action: actionParts } = await ctx.params;
  const action = joinAction(actionParts);
  await ensureBootstrap();
  try {
    if (action === "sms/send") {
      const body = (await req.json().catch(() => ({}))) as { phone?: string };
      const result = await sendSmsCode(String(body.phone ?? ""), req);
      return ok(result);
    }

    if (action === "sms/verify") {
      const body = (await req.json().catch(() => ({}))) as { phone?: string; code?: string };
      const result = await verifySmsLogin(String(body.phone ?? ""), String(body.code ?? ""), req);
      if (!result.ok) {
        return Response.json(
          { ok: false, code: result.code ?? "BAD_CODE", message: result.message },
          { status: result.code === "BANNED" ? 403 : 400 },
        );
      }
      const user = result.user;
      const store = await cookies();
      store.set(SESSION_COOKIE, result.token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return ok({ id: user.id, nickname: user.nickname, role: user.role, username: user.username, phone: user.phone });
    }

    if (action === "login") {
      const body = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
      const username = String(body.username ?? "").trim();
      const password = String(body.password ?? "");
      const ip = getClientIp(req);
      const userAgent = req.headers.get("user-agent") ?? undefined;

      const rate = await checkLoginRateLimit(ip, username);
      if (rate.blocked) {
        await recordLoginAttempt(ip, username || undefined, false, userAgent);
        return Response.json(
          {
            ok: false,
            code: "RATE_LIMITED",
            message:
              rate.scope === "account"
                ? "該帳號連續登入失敗次數過多，請 15 分鐘後再試"
                : "當前網路登入失敗次數過多，請 15 分鐘後再試",
          },
          { status: 429 },
        );
      }

      const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
      const user = rows[0];
      if (!user || !verifyPassword(password, user.passwordHash)) {
        await recordLoginAttempt(ip, username || undefined, false, userAgent);
        return Response.json({ ok: false, code: "BAD_AUTH", message: "節點編號或訪問密鑰錯誤" }, { status: 401 });
      }
      if (user.status === "banned") {
        await recordLoginAttempt(ip, username, false, userAgent);
        return Response.json({ ok: false, code: "BANNED", message: "帳號已被凍結" }, { status: 403 });
      }
      await recordLoginAttempt(ip, username, true, userAgent);
      const hdrs = await headers();
      const token = await createSession(user.id, hdrs.get("x-forwarded-for") ?? undefined, hdrs.get("user-agent") ?? undefined);
      await db.update(users).set({ lastLoginAt: new Date(), lastSeenAt: new Date() }).where(eq(users.id, user.id));
      await ensureDailyTasks(user.id);
      const store = await cookies();
      store.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      await logTerminal("info", "節點", `節點 ${user.username} 接入平台 | 角色=${user.role}`);
      return ok({ id: user.id, nickname: user.nickname, role: user.role, username: user.username });
    }

    if (action === "register") {
      const body = (await req.json().catch(() => ({}))) as { username?: string; password?: string; nickname?: string };
      const username = String(body.username ?? "").trim();
      const password = String(body.password ?? "");
      const nickname = String(body.nickname ?? "").trim() || `生態節點·${username}`;
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        return Response.json({ ok: false, code: "BAD_NAME", message: "節點編號需為 3-20 位字母數字下劃線" }, { status: 400 });
      }
      if (password.length < 6) {
        return Response.json({ ok: false, code: "BAD_PASS", message: "訪問密鑰至少 6 位" }, { status: 400 });
      }
      const exists = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
      if (exists.length) {
        return Response.json({ ok: false, code: "DUP", message: "節點編號已存在" }, { status: 409 });
      }
      const created = await db
        .insert(users)
        .values({ username, passwordHash: hashPassword(password), nickname, role: "user", tags: ["自助接入"] })
        .returning({ id: users.id });
      const cfg = await getConfig();
      await applyLedger({
        userId: created[0].id,
        amount: cfg.newPlayerGrant,
        type: "grant",
        refId: "register:grant",
        remark: "新節點接入初始碳積分（虛擬積分，僅供娛樂）",
      });
      await ensureDailyTasks(created[0].id);
      const hdrs = await headers();
      const token = await createSession(created[0].id, hdrs.get("x-forwarded-for") ?? undefined, hdrs.get("user-agent") ?? undefined);
      const store = await cookies();
      store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
      await logTerminal("info", "節點", `新節點 ${username} 完成註冊 | 初始積分=${cfg.newPlayerGrant}`);
      return ok({ id: created[0].id, nickname, role: "user", username });
    }

    if (action === "logout") {
      const token = (await cookies()).get(SESSION_COOKIE)?.value;
      if (token) await revokeSession(token);
      const store = await cookies();
      store.delete(SESSION_COOKIE);
      return ok({ loggedOut: true });
    }

    if (action === "refresh") {
      const user = await getSessionUser();
      if (!user) return Response.json({ ok: false, code: "NEED_AUTH", message: "會話已失效" }, { status: 401 });
      await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, user.id));
      return ok({ id: user.id, nickname: user.nickname, role: user.role, balance: user.balance });
    }

    if (action === "forgot") {
      const body = (await req.json().catch(() => ({}))) as {
        username?: string;
        note?: string;
        contact?: string;
      };
      const username = String(body.username ?? "").trim();
      const note = String(body.note ?? body.contact ?? "").trim().slice(0, 60);
      if (!username) {
        return Response.json({ ok: false, code: "BAD_NAME", message: "請填寫帳號" }, { status: 400 });
      }
      const ip = getClientIp(req);
      if (!allowForgot(ip)) {
        return Response.json(
          { ok: false, code: "RATE_LIMITED", message: "提交過於頻繁，請十分鐘後再試" },
          { status: 429 },
        );
      }
      const rows = await db
        .select({ id: users.id, nickname: users.nickname })
        .from(users)
        .where(eq(users.username, username))
        .limit(1);
      const ref = `PR-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      const target = rows[0];

      if (target) {
        const staff = await db
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.role, ["super", "admin", "ops"]));
        if (staff.length) {
          await db.insert(notifications).values(
            staff.map((s) => ({
              userId: s.id,
              title: `密碼重設申請 ${ref}`,
              content: `帳號「${username}」（${target.nickname}）申請重設密碼。請在「用戶管理」中執行重設密碼，並線下告知新密碼。備註：${note || "無"}`,
              type: "warning",
            })),
          );
        }
      }

      await logTerminal(
        "info",
        "權限",
        `密碼重設申請 ${ref} · 帳號=${username} · 命中=${rows.length > 0} · 備註=${note || "無"} · ip=${ip}`,
      ).catch(() => {});
      return ok({ ref });
    }

    return Response.json({ ok: false, code: "NO_ACTION", message: "未知操作" }, { status: 404 });
  } catch (err) {
    return errorResponse(err);
  }
}
