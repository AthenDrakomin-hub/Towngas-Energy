import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { userPhones, smsCodes, smsThrottle, users } from "@/db/schema";
import { checkLoginRateLimit, getClientIp, createSession, hashPassword, recordLoginAttempt } from "./auth";
import { ensureBootstrap } from "./bootstrap";
import { getConfig } from "./config";
import { applyLedger } from "./ledger";
import { logTerminal } from "./logs";

/**
 * 手机号 + 短信验证码登录。
 *
 * 当前没有 Redis，验证码生命周期落在 PostgreSQL：
 * - `sms_throttle` 做 60 秒发送节流
 * - `sms_codes` 做 5 分钟 TTL + 最多 5 次尝试
 *
 * mock 通道不真发短信，登录页把 devCode 回传给前端做“短信到达”体验。
 * 上真实通道时，只需在 `sendSms()` 里替换 provider 实现，且不再返回 devCode。
 */

export type SmsProvider = "mock";

export interface SmsSendResult {
  provider: SmsProvider;
  ok: boolean;
  detail?: string;
}

export interface SendSmsCodeResult {
  sent: boolean;
  expiresIn: number;
  /** 后端配置的重发间隔（秒），前端用该值展示倒计时 */
  intervalSec: number;
  devCode?: string;
  message?: string;
}

const CODE_TTL_SECONDS = 300;
const DEFAULT_INTERVAL_SEC = 60;
const MAX_ATTEMPTS = 5;

async function smsIntervalSec(): Promise<number> {
  try {
    const cfg = await getConfig();
    const raw = Number(cfg.smsIntervalSec);
    if (Number.isFinite(raw) && raw >= 5 && raw <= 600) return Math.floor(raw);
  } catch {
    /* 配置读取失败时用默认间隔 */
  }
  return DEFAULT_INTERVAL_SEC;
}

export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (/^1[3-9]\d{9}$/.test(digits)) return digits;
  if (digits.startsWith("86") && digits.length === 13 && /^861[3-9]\d{9}$/.test(digits)) return digits.slice(2);
  return null;
}

export function maskPhone(phone: string): string {
  if (phone.length !== 11) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(7)}`;
}

function hashCode(code: string, phone: string): string {
  return createHash("sha256").update(`${phone}:${code}`).digest("hex");
}

async function cleanupExpiredCodes() {
  await db.delete(smsCodes).where(lt(smsCodes.expiresAt, new Date()));
}

async function acquireThrottle(phone: string): Promise<boolean> {
  await db
    .insert(smsThrottle)
    .values({ phone, sentAt: new Date() })
    .onConflictDoUpdate({
      target: smsThrottle.phone,
      set: { sentAt: new Date() },
    });
  return true;
}

async function throttleAllowed(phone: string, intervalSec: number): Promise<{ allowed: boolean; retryInSec: number }> {
  const rows = await db.select().from(smsThrottle).where(eq(smsThrottle.phone, phone)).limit(1);
  const row = rows[0];
  if (!row) return { allowed: true, retryInSec: 0 };
  const elapsed = (Date.now() - row.sentAt.getTime()) / 1000;
  if (elapsed >= intervalSec) return { allowed: true, retryInSec: 0 };
  return { allowed: false, retryInSec: Math.ceil(intervalSec - elapsed) };
}

async function sendSms(phone: string, code: string): Promise<SmsSendResult> {
  try {
    const provider = "mock" as SmsProvider;
    if (provider === "mock") {
      logTerminal("info", "短信", `[SMS][mock] ${maskPhone(phone)} → ${code}（${CODE_TTL_SECONDS / 60} 分钟有效）`).catch(() => {});
      return { provider, ok: true };
    }
    return { provider, ok: false, detail: "unknown provider" };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    logTerminal("warn", "短信", `[SMS] 发送失败 ${maskPhone(phone)}: ${detail}`).catch(() => {});
    return { provider: "mock", ok: false, detail };
  }
}

export async function sendSmsCode(rawPhone: string, req?: Request): Promise<SendSmsCodeResult> {
  await ensureBootstrap();
  const intervalSec = await smsIntervalSec();
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    return { sent: false, expiresIn: 0, intervalSec, message: "手机号格式不正确" };
  }

  const throttle = await throttleAllowed(phone, intervalSec);
  if (!throttle.allowed) {
    return { sent: false, expiresIn: 0, intervalSec, message: `发送过于频繁，请 ${throttle.retryInSec} 秒后重试` };
  }

  const ip = req ? getClientIp(req) : "unknown";
  const rate = await checkLoginRateLimit(ip, phone);
  if (rate.blocked) {
    return { sent: false, expiresIn: 0, intervalSec, message: "当前网络发送失败次数过多，请稍后再试" };
  }

  const code = String(randomInt(100000, 999999));
  await acquireThrottle(phone);
  await cleanupExpiredCodes();

  // 同一手机号只保留最新一条有效验证码
  await db.delete(smsCodes).where(and(eq(smsCodes.phone, phone), gte(smsCodes.expiresAt, new Date())));
  await db.insert(smsCodes).values({
    phone,
    codeHash: hashCode(code, phone),
    provider: "mock",
    expiresAt: new Date(Date.now() + CODE_TTL_SECONDS * 1000),
  });

  const result = await sendSms(phone, code);
  if (!result.ok) {
    return { sent: false, expiresIn: 0, intervalSec, message: "短信发送失败，请稍后重试" };
  }

  return { sent: true, expiresIn: CODE_TTL_SECONDS, intervalSec, devCode: code };
}

export async function verifySmsLogin(
  rawPhone: string,
  rawCode: string,
  req?: Request,
): Promise<
  | {
      ok: true;
      token: string;
      user: { id: number; nickname: string; role: string; username: string; phone: string };
    }
  | { ok: false; message: string; code?: string }
> {
  await ensureBootstrap();
  const phone = normalizePhone(rawPhone);
  const code = String(rawCode ?? "").trim();
  if (!phone) return { ok: false, message: "手机号格式不正确" };
  if (!/^\d{6}$/.test(code)) return { ok: false, message: "请输入 6 位验证码" };

  const ip = req ? getClientIp(req) : "unknown";
  const userAgent = req?.headers.get("user-agent") ?? undefined;

  const rows = await db.select().from(smsCodes).where(and(eq(smsCodes.phone, phone), gte(smsCodes.expiresAt, new Date())));
  const record = rows[rows.length - 1];

  if (!record) {
    return { ok: false, code: "EXPIRED", message: "验证码已失效，请重新获取" };
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    await db.delete(smsCodes).where(eq(smsCodes.id, record.id));
    return { ok: false, code: "TOO_MANY", message: "尝试次数过多，请重新获取验证码" };
  }

  const hash = hashCode(code, phone);
  if (hash !== record.codeHash) {
    await db.update(smsCodes).set({ attempts: record.attempts + 1 }).where(eq(smsCodes.id, record.id));
    await recordLoginAttempt(ip, phone, false, userAgent);
    return { ok: false, code: "BAD_CODE", message: "验证码不正确" };
  }

  // 验证码正确：先找该手机号绑定的用户，没有就自动注册
  const phoneRows = await db.select().from(userPhones).where(eq(userPhones.phone, phone)).limit(1);
  let user: { id: number; username: string; nickname: string; role: string; status: string } | undefined;
  if (phoneRows[0]) {
    const userRows = await db
      .select({
        id: users.id,
        username: users.username,
        nickname: users.nickname,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, phoneRows[0].userId))
      .limit(1);
    user = userRows[0];
  }
  let isNew = false;

  if (!user) {
    const cfg = await getConfig();
    const username = `u${phone}`;
    const nickname = `生态节点·${maskPhone(phone)}`;
    const created = await db
      .insert(users)
      .values({
        username,
        passwordHash: hashPassword(randomBytes(16).toString("hex")),
        nickname,
        role: "user",
        status: "active",
        tags: ["手机注册"],
      })
      .returning({ id: users.id });
    user = {
      id: created[0].id,
      username,
      nickname,
      role: "user",
      status: "active",
    };
    isNew = true;
    await db.insert(userPhones).values({ userId: created[0].id, phone });
    await applyLedger({
      userId: created[0].id,
      amount: cfg.newPlayerGrant,
      type: "grant",
      refId: "sms-register:grant",
      remark: "手机号注册初始碳积分",
    });
    await logTerminal("info", "节点", `手机号 ${maskPhone(phone)} 完成注册 | 初始积分=${cfg.newPlayerGrant}`).catch(() => {});
  } else if (user.status === "banned") {
    await recordLoginAttempt(ip, phone, false, userAgent);
    return { ok: false, code: "BANNED", message: "账号已被冻结" };
  }

  await db.delete(smsCodes).where(eq(smsCodes.id, record.id));
  await recordLoginAttempt(ip, phone, true, userAgent);
  await db.update(users).set({ lastLoginAt: new Date(), lastSeenAt: new Date() }).where(eq(users.id, user.id));

  const hdrs = req ? { get: (n: string) => req.headers.get(n) ?? null } : undefined;
  const token = await createSession(user.id, hdrs?.get("x-forwarded-for") ?? undefined, hdrs?.get("user-agent") ?? undefined);
  return {
    ok: true,
    token,
    user: { id: user.id, nickname: user.nickname, role: user.role, username: user.username, phone },
  };
}
