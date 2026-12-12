/**
 * 投资模式 v2 — 极简 API 客户端
 *
 * 平台所有 /api/* 的响应都是 { ok: true, data } / { ok: false, code, message }。
 * 这里只做三件事：同源 cookie、统一拆 envelope、把 401 变成一个可判定的错误类型
 * （页面靠它渲染「请先接入平台账号」而不是白屏）。
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "UNKNOWN") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type Envelope<T> =
  | { ok: true; data: T }
  | { ok: false; code?: string; message?: string };

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    ...init,
  });

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  const envelope = body as Envelope<T> | null;
  if (!res.ok || !envelope || envelope.ok !== true) {
    const message =
      envelope && envelope.ok === false && envelope.message
        ? envelope.message
        : `请求失败（HTTP ${res.status}）`;
    const code = envelope && envelope.ok === false ? (envelope.code ?? "UNKNOWN") : "HTTP_ERROR";
    throw new ApiError(message, res.status, code);
  }
  return envelope.data;
}

export function apiGet<T>(url: string): Promise<T> {
  return request<T>(url, { cache: "no-store" });
}

export function apiPost<T>(url: string, payload: unknown): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** 401 = 没有平台账号会话；页面据此走登录引导 */
export function isUnauthorized(err: unknown): boolean {
  return err instanceof ApiError && err.status === 401;
}

/** 把任意异常压成一句可直接展示的中文 */
export function errorMessage(err: unknown, fallback = "操作失败，请稍后重试"): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
