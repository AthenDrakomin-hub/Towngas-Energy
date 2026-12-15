import { promises as fs } from "node:fs";
import path from "node:path";
import {
  WORLD_INTEL_STATIC,
  activeSignals,
  type IntelCategory,
  type IntelImpact,
  type IntelSource,
  type IntelStrength,
  type WorldIntelSignal,
  type WorldIntelSnapshot,
} from "@/lib/world-intel";

/**
 * 全球情报聚合器（服务端）
 *
 * 来源：
 *   1) 运营种子（src/lib/intel/seed.ts）
 *   2) 可选运营覆盖文件 data/world-intel.json（数组，同 id 覆盖种子）
 *
 * 规则：校验 → 去重 → 过滤过期 → 排序 → 缓存 30s；任何异常回退静态兜底（source=static, degraded=true）。
 * 不读取任何用户隐私数据，不依赖跨域 iframe。
 */

const CACHE_TTL_MS = 30_000;
const CATEGORIES: IntelCategory[] = ["geopolitics", "shipping", "policy", "market", "energy", "weather"];
const IMPACTS: IntelImpact[] = ["up", "down", "flat"];
const SOURCES: IntelSource[] = ["operator", "market-feed", "internal", "static", "world-monitor"];

let cached: { at: number; snapshot: WorldIntelSnapshot } | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function safeString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function safeCoords(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const lng = Number(value[0]);
  const lat = Number(value[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return undefined;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return undefined;
  return [lng, lat];
}

/** 校验并补全旧字段；非法条目返回 null（不抛错，避免一条坏数据拖垮全页） */
export function normalizeSignal(raw: unknown): WorldIntelSignal | null {
  if (!isRecord(raw)) return null;
  const id = safeString(raw.id, 64);
  const title = safeString(raw.title, 60);
  const summary = safeString(raw.summary, 360);
  const region = safeString(raw.region, 40);
  const category = raw.category as IntelCategory;
  const impact = raw.impact as IntelImpact;
  const source = (raw.source ?? "operator") as IntelSource;
  const strength = Number(raw.strength) as IntelStrength;

  if (!id || !title || !summary || !region) return null;
  if (!CATEGORIES.includes(category) || !IMPACTS.includes(impact) || !SOURCES.includes(source)) return null;
  if (![1, 2, 3].includes(strength)) return null;

  const observedAt = typeof raw.observedAt === "string" && Number.isFinite(new Date(raw.observedAt).getTime())
    ? new Date(raw.observedAt).toISOString()
    : new Date().toISOString();
  const expiresAt =
    typeof raw.expiresAt === "string" && Number.isFinite(new Date(raw.expiresAt).getTime())
      ? new Date(raw.expiresAt).toISOString()
      : undefined;

  const sectorKeys = Array.isArray(raw.sectorKeys)
    ? raw.sectorKeys.filter((v): v is string => typeof v === "string" && v.trim().length > 0).map((v) => v.trim().slice(0, 24)).slice(0, 12)
    : typeof raw.sector === "string" && raw.sector.trim()
      ? [raw.sector.trim().slice(0, 24)]
      : [];
  const hostingCodes = Array.isArray(raw.hostingCodes)
    ? raw.hostingCodes.filter((v): v is string => typeof v === "string" && v.trim().length > 0).map((v) => v.trim().slice(0, 32)).slice(0, 12)
    : typeof raw.hostingCode === "string" && raw.hostingCode.trim()
      ? [raw.hostingCode.trim().slice(0, 32)]
      : undefined;

  const sourceUrl = typeof raw.sourceUrl === "string" && /^https:\/\//i.test(raw.sourceUrl) ? raw.sourceUrl.slice(0, 300) : undefined;

  return {
    id,
    title,
    summary,
    category,
    region,
    regionCode: safeString(raw.regionCode, 40) ?? undefined,
    coords: safeCoords(raw.coords),
    sectorKeys,
    hostingCodes,
    impact,
    strength,
    source,
    sourceUrl,
    observedAt,
    expiresAt,
    confidence: [1, 2, 3].includes(Number(raw.confidence)) ? (Number(raw.confidence) as 1 | 2 | 3) : undefined,
    sector: sectorKeys[0],
    hostingCode: hostingCodes?.[0],
  };
}

/** 排序：显著情报优先，其次强度、时效 */
export function sortSignals(signals: WorldIntelSignal[]): WorldIntelSignal[] {
  const weight = (s: WorldIntelSignal) => {
    const impactWeight = s.impact === "flat" ? 0 : 1;
    const recency = Number.isFinite(new Date(s.observedAt).getTime()) ? new Date(s.observedAt).getTime() / 1e13 : 0;
    return impactWeight * 1000 + s.strength * 100 + recency;
  };
  return [...signals].sort((a, b) => weight(b) - weight(a));
}

/** 纯函数组装：便于单测与复用 */
export function assembleSnapshot(
  providerSignals: WorldIntelSignal[],
  now: number = Date.now(),
): WorldIntelSnapshot {
  const generatedAt = new Date(now).toISOString();
  const byId = new Map<string, WorldIntelSignal>();
  for (const signal of providerSignals) {
    if (!signal.id) continue;
    byId.set(signal.id, signal);
  }
  const active = activeSignals([...byId.values()], now);
  if (active.length === 0) {
    return {
      generatedAt,
      source: "static",
      degraded: true,
      signals: WORLD_INTEL_STATIC.map((s) => ({ ...s, observedAt: generatedAt })),
    };
  }
  const hasLive = active.some((s) => s.source !== "static");
  const hasStatic = active.some((s) => s.source === "static");
  return {
    generatedAt,
    source: hasLive ? (hasStatic ? "mixed" : "live") : "static",
    degraded: !hasLive,
    signals: sortSignals(active),
  };
}

async function readOperatorFile(): Promise<WorldIntelSignal[]> {
  try {
    const file = path.join(process.cwd(), "data", "world-intel.json");
    const raw = await fs.readFile(file, "utf8");
    const json: unknown = JSON.parse(raw);
    const list = Array.isArray(json) ? json : isRecord(json) && Array.isArray(json.signals) ? json.signals : [];
    const out: WorldIntelSignal[] = [];
    for (const item of list) {
      const normalized = normalizeSignal(item);
      if (normalized) out.push({ ...normalized, source: normalized.source === "static" ? "operator" : normalized.source });
    }
    return out;
  } catch {
    // 文件不存在或格式异常时视为无覆盖（种子仍可用）
    return [];
  }
}

export async function getWorldIntelSnapshot(options?: { now?: number; bypassCache?: boolean }): Promise<WorldIntelSnapshot> {
  const now = options?.now ?? Date.now();
  if (!options?.bypassCache && cached && now - cached.at < CACHE_TTL_MS) {
    return cached.snapshot;
  }
  try {
    // 动态导入种子，避免循环依赖并保持文件精简
    const { buildOperatorSeed } = await import("./seed");
    const seed = buildOperatorSeed(now);
    const fileSignals = await readOperatorFile();
    const snapshot = assembleSnapshot([...seed, ...fileSignals], now);
    cached = { at: now, snapshot };
    return snapshot;
  } catch {
    const snapshot: WorldIntelSnapshot = {
      generatedAt: new Date(now).toISOString(),
      source: "static",
      degraded: true,
      signals: WORLD_INTEL_STATIC.map((s) => ({ ...s, observedAt: new Date(now).toISOString() })),
    };
    cached = { at: now, snapshot };
    return snapshot;
  }
}
