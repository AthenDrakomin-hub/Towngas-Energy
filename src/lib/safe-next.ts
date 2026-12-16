/**
 * 登录后回跳地址白名单
 * 只允许站内明确列出的页面，避免开放重定向与跳往无关路径。
 */
const EXACT_PATHS = new Set([
  "/signal",
  "/invest",
  "/invest?tab=hosting",
  "/invest?tab=account",
  "/world",
  "/me",
  "/kyc",
  "/faq",
  "/notices",
  "/history",
  "/leaderboard",
]);

export function safeNextPath(raw: string | null | undefined): string {
  const fallback = "/signal";
  if (typeof raw !== "string" || !raw) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  if (EXACT_PATHS.has(raw)) return raw;
  if (/^\/signal(?:\?view=(?:overview|sector|hosting))?$/.test(raw)) return raw;
  if (/^\/invest\/hosting\/[A-Za-z0-9_-]{1,40}$/.test(raw)) return raw;
  if (raw === "/admin" || /^\/admin\/[a-z0-9-]+$/.test(raw)) return raw;
  return fallback;
}
