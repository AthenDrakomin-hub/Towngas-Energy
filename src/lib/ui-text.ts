import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { platformConfig } from "@/db/schema";

export type TextReplacement = { from: string; to: string };

const RULES_KEY = "ui.sensitiveReplacements";

/** 默认敏感词替换规则（后台系统配置可编辑覆盖） */
export const DEFAULT_SENSITIVE_REPLACEMENTS: TextReplacement[] = [
  { from: "下注", to: "参与竞标" },
  { from: "押注", to: "参与竞标" },
  { from: "投注", to: "参与竞标" },
  { from: "赌场", to: "活动" },
  { from: "赌博", to: "竞猜活动" },
  { from: "赔率", to: "激励倍数" },
  { from: "筹码", to: "份额" },
  { from: "返奖", to: "激励发放" },
];

export function normalizeReplacements(input: unknown): TextReplacement[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: TextReplacement[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const from = typeof raw.from === "string" ? raw.from.trim().slice(0, 30) : "";
    const to = typeof raw.to === "string" ? raw.to.trim().slice(0, 40) : "";
    if (!from || from === to || seen.has(from)) continue;
    seen.add(from);
    out.push({ from, to });
    if (out.length >= 60) break;
  }
  return out;
}

/** 读取生效规则：配置存在时以配置为准（允许配置为空数组表示不替换），未配置时使用默认规则 */
export async function getSensitiveReplacementRules(): Promise<TextReplacement[]> {
  try {
    const rows = await db
      .select({ value: platformConfig.value })
      .from(platformConfig)
      .where(eq(platformConfig.key, RULES_KEY))
      .limit(1);
    if (!rows.length) return DEFAULT_SENSITIVE_REPLACEMENTS;
    return normalizeReplacements(rows[0]?.value);
  } catch {
    return DEFAULT_SENSITIVE_REPLACEMENTS;
  }
}

export async function setSensitiveReplacementRules(input: unknown): Promise<TextReplacement[]> {
  const rules = normalizeReplacements(input);
  await db
    .insert(platformConfig)
    .values({ key: RULES_KEY, value: rules })
    .onConflictDoUpdate({
      target: platformConfig.key,
      set: { value: rules, updatedAt: sql`now()` },
    });
  return rules;
}

/** 同步执行敏感词替换（长词优先，避免短词先替换破坏长词） */
export function replaceSensitiveWords(text: string, rules: TextReplacement[] = DEFAULT_SENSITIVE_REPLACEMENTS): string {
  if (!text) return text;
  const ordered = [...rules].filter((r) => r.from && r.to !== r.from).sort((a, b) => b.from.length - a.from.length);
  let out = text;
  for (const rule of ordered) {
    if (out.includes(rule.from)) out = out.split(rule.from).join(rule.to);
  }
  return out;
}

/** 对批量文本统一读取配置并替换 */
export async function sanitizeTextsWithRules(texts: (string | null | undefined)[]): Promise<(string | null)[]> {
  const rules = await getSensitiveReplacementRules();
  return texts.map((text) => (typeof text === "string" ? replaceSensitiveWords(text, rules) : null));
}
