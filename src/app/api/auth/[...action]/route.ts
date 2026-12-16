import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import {
  SESSION_COOKIE,
  checkLoginRateLimit,
  createSession,
  errorResponse,
  getClientIp,
  getSessionTtlSeconds,
  getSessionUser,
  ok,
  recordLoginAttempt,
  revokeSession,
  verifyPassword,
} from "@/lib/auth";
import { ensureBootstrap } from "@/lib/bootstrap";
import { sendSmsCode, verifySmsLogin } from "@/lib/sms";
import { logTerminal } from "@/lib/logs";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string[] }> };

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
      return ok(result, { headers: { "Cache-Control": "no-store" } });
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
      const isHttps = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim() === "https";
      const ttlSec = await getSessionTtlSeconds();
      store.set(SESSION_COOKIE, result.token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttps,
        maxAge: ttlSec,
      });
      return ok(
        { id: user.id, nickname: user.nickname, role: user.role, username: user.username, phone: user.phone },
        { headers: { "Cache-Control": "no-store" } },
      );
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
        return Response.json({ ok: false, code: "BAD_AUTH", message: "帳號或密碼錯誤" }, { status: 401 });
      }
      if (user.status === "banned") {
        await recordLoginAttempt(ip, username, false, userAgent);
        return Response.json({ ok: false, code: "BANNED", message: "帳號已被凍結" }, { status: 403 });
      }
      const adminRoles = ["super", "admin", "ops", "finance", "observer", "support"];
      if (!adminRoles.includes(user.role)) {
        return Response.json({ ok: false, code: "NO_ADMIN_ACCESS", message: "此帳號無管理後台權限" }, { status: 403 });
      }
      await recordLoginAttempt(ip, username, true, userAgent);
      const token = await createSession(user.id, ip, userAgent);
      await db.update(users).set({ lastLoginAt: new Date(), lastSeenAt: new Date() }).where(eq(users.id, user.id));
      const store = await cookies();
      const isHttps = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim() === "https";
      const ttlSec = await getSessionTtlSeconds();
      store.set(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isHttps,
        maxAge: ttlSec,
      });
      await logTerminal("info", "節點", `節點 ${user.username} 登入管理後台 | 角色=${user.role} | IP=${ip}`);
      return ok({ id: user.id, nickname: user.nickname, role: user.role, username: user.username });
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
      const ttlSec = await getSessionTtlSeconds();
      const expiresAt = new Date(Date.now() + ttlSec * 1000);
      await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, user.id));
      await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, user.sessionId));
      const token = (await cookies()).get(SESSION_COOKIE)?.value;
      if (token) {
        const isHttps = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim() === "https";
        (await cookies()).set(SESSION_COOKIE, token, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: isHttps,
          maxAge: ttlSec,
        });
      }
      return ok({ id: user.id, nickname: user.nickname, role: user.role, balance: user.balance });
    }

    return Response.json({ ok: false, code: "NO_ACTION", message: "未知操作" }, { status: 404 });
  } catch (err) {
    return errorResponse(err);
  }
}
