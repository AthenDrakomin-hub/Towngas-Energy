import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt, isNull, gte, count, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, sessions, users, loginAttempts } from "@/db/schema";
import { hasScope } from "./constants";
import { getConfig } from "./config";

export const SESSION_COOKIE = "cnx_session";
const DEFAULT_SESSION_TTL_DAYS = 30;

/** 当前配置的登录会话有效期（秒），活跃访问会自动续期 */
export async function getSessionTtlSeconds(): Promise<number> {
  try {
    const cfg = await getConfig();
    const days = Number(cfg.sessionTtlDays);
    const safe = Number.isFinite(days) && days >= 1 && days <= 365 ? Math.floor(days) : DEFAULT_SESSION_TTL_DAYS;
    return safe * 24 * 60 * 60;
  } catch {
    return DEFAULT_SESSION_TTL_DAYS * 24 * 60 * 60;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  // 先尝试 scrypt（默认算法，32字节hex = 64字符）
  try {
    const candidate = scryptSync(password, salt, 32);
    const expected = Buffer.from(hash, "hex");
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return true;
    }
  } catch {
    // scrypt 验证失败，继续尝试 SHA256 兼容
  }
  // 兼容旧版 SHA256+salt 格式
  const sha256Hash = createHash("sha256").update(salt + password).digest("hex");
  return sha256Hash === hash;
}

export type SessionUser = {
  id: number;
  username: string;
  nickname: string;
  role: string;
  status: string;
  tags: string[];
  balance: number;
  frozen: number;
  sessionId: string;
};

export async function createSession(userId: number, ip?: string, userAgent?: string) {
  const id = randomBytes(24).toString("hex");
  const ttlSec = await getSessionTtlSeconds();
  await db.insert(sessions).values({
    id,
    userId,
    ip: ip ?? null,
    userAgent: userAgent ?? null,
    expiresAt: new Date(Date.now() + ttlSec * 1000),
  });
  return id;
}

export async function readSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

export async function getSessionUser(token?: string | null): Promise<SessionUser | null> {
  const id = token ?? (await readSessionToken());
  if (!id) return null;
  const rows = await db
    .select({
      sessionId: sessions.id,
      id: users.id,
      username: users.username,
      nickname: users.nickname,
      role: users.role,
      status: users.status,
      tags: users.tags,
      balance: accounts.balance,
      frozen: accounts.frozen,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(accounts, eq(accounts.userId, users.id))
    .where(and(eq(sessions.id, id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    sessionId: row.sessionId,
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    role: row.role,
    status: row.status,
    tags: row.tags ?? [],
    balance: row.balance ?? 0,
    frozen: row.frozen ?? 0,
  };
}

export async function revokeSession(token: string) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, token));
}

export async function revokeAllSessions(userId: number) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, userId));
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, "NEED_AUTH", "请先接入平台账号");
  if (user.status === "banned") throw new HttpError(403, "BANNED", "账号已被冻结");
  return user;
}

export async function requireScope(scope: string): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === "user" || user.role === "bot" || !hasScope(user.role, scope)) {
    throw new HttpError(403, "NO_SCOPE", "当前角色无该控制台权限");
  }
  return user;
}

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) {
    return Response.json({ ok: false, code: err.code, message: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "UNKNOWN";
  return Response.json({ ok: false, code: "UNKNOWN", message }, { status: 500 });
}

export function ok<T>(data: T, init?: ResponseInit) {
  return Response.json({ ok: true, data }, init);
}

// ==================== 登录限流 ====================

const LOGIN_MAX_ATTEMPTS = 5; // 同一账号 15 分钟内最多失败 5 次
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 分钟窗口
/**
 * 同一 IP 的失败门槛要高得多：容器化部署时（docker userland-proxy）所有请求的源 IP
 * 都会变成网桥网关（如 172.19.0.1），按 IP 计数等于「全员共享一个计数器」，
 * 任何人试错 5 次就把全站登录锁死。所以 IP 维度只做宽松的暴力破解兜底，
 * 精确锁定放在「IP + 账号」维度。
 */
const LOGIN_IP_MAX_ATTEMPTS = 20;

/** 检查登录限流：按「账号」精确锁，按「IP」宽松兜底 */
export async function checkLoginRateLimit(
  ip: string,
  username?: string,
): Promise<{ blocked: boolean; remaining: number; scope: "account" | "ip" | null }> {
  const windowStart = new Date(Date.now() - LOGIN_WINDOW_MS);

  const [byIp] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.ip, ip), eq(loginAttempts.success, false), gte(loginAttempts.createdAt, windowStart)));

  let userFails = 0;
  if (username) {
    const [byUser] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts.username, username),
          eq(loginAttempts.success, false),
          gte(loginAttempts.createdAt, windowStart),
        ),
      );
    userFails = byUser?.count ?? 0;
  }

  const ipFails = byIp?.count ?? 0;
  const accountBlocked = userFails >= LOGIN_MAX_ATTEMPTS;
  const ipBlocked = ipFails >= LOGIN_IP_MAX_ATTEMPTS;
  return {
    blocked: accountBlocked || ipBlocked,
    remaining: Math.max(0, LOGIN_MAX_ATTEMPTS - userFails),
    scope: accountBlocked ? "account" : ipBlocked ? "ip" : null,
  };
}

/** 记录一次登录尝试 */
export async function recordLoginAttempt(ip: string, username: string | undefined, success: boolean, userAgent?: string) {
  await db.insert(loginAttempts).values({
    ip,
    username: username ?? null,
    success,
    userAgent: userAgent ?? null,
  });
}

/** 清理超过24小时的登录尝试记录（可定期调用） */
export async function cleanupOldLoginAttempts() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await db.delete(loginAttempts).where(sql`${loginAttempts.createdAt} < ${cutoff}`);
}

/** 从请求中获取客户端 IP：优先 nginx 设置的 X-Real-IP，避免伪造 X-Forwarded-For */
export function getClientIp(req: Request): string {
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    // 反向代理会把自己观察到的客户端地址追加在末尾
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}
