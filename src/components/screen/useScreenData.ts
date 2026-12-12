"use client";

import { useQuery } from "@tanstack/react-query";

/** 大屏数据：全部走既有 REST 接口，不新增后端（数据层与展示层解耦） */

export type CarRow = { onlinetime: string; car: number[]; onlineCount: number | null; source: string };
export type SignalRow = {
  direction: "up" | "down" | "flat";
  confidence: number;
  factors: { key: string; label: string; value: number }[];
  latencyMs: number;
  template: string;
};
export type HostingRow = {
  id: number;
  code: string;
  name: string;
  siteName: string;
  status: string;
  targetRatePct: number;
  investorSharePct: number;
  raised: number;
  totalQuota: number;
  progressBp: number;
  termDays: number;
};
export type LeaderRow = { rank: number; nickname: string; profit: number; volume: number; rounds: number; winRate: number };
export type RoundSnapshot = {
  code: string;
  status: string;
  phase: string;
  secondsToLock: number;
  lockAt?: string;
  drawAt?: string;
  serverTime?: string;
  secondsToSettle: number;
  totalPool: number;
  upPool: number;
  downPool: number;
  participants: number;
  point?: number | null;
  demandKw?: number;
  bidKw?: number;
  clearingPrice?: number | null;
  awardedKw?: number;
};

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.json()) as { ok?: boolean; data?: T; message?: string };
  if (!res.ok || !body.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
  return body.data as T;
}

const REFRESH = 15_000;

export function useScreenData() {
  const car = useQuery({
    queryKey: ["screen", "car"],
    queryFn: () => getJson<{ rows: CarRow[]; stats: { total: number; live: number; replay: number } }>("/api/car/history?limit=60"),
    refetchInterval: REFRESH,
  });

  const signal = useQuery({
    queryKey: ["screen", "signal"],
    queryFn: () => getJson<SignalRow | null>("/api/signal/current?period=5m"),
    refetchInterval: REFRESH,
  });

  const hosting = useQuery({
    queryKey: ["screen", "hosting"],
    queryFn: () => getJson<{ hosting: HostingRow[] }>("/api/invest/products"),
    refetchInterval: REFRESH * 4,
  });

  const board = useQuery({
    queryKey: ["screen", "board"],
    queryFn: () => getJson<LeaderRow[] | { rows: LeaderRow[] }>("/api/leaderboard?kind=day"),
    refetchInterval: REFRESH * 2,
  });

  const round = useQuery({
    queryKey: ["screen", "round"],
    queryFn: () => getJson<{ round: RoundSnapshot }>("/api/rounds/current?period=5m"),
    refetchInterval: REFRESH,
  });

  const sector = useQuery({
    queryKey: ["screen", "sector"],
    queryFn: () =>
      getJson<{
        round: { code: string };
        phase: "betting" | "locked" | "drawing" | "settled";
        secondsToLock: number;
  lockAt?: string;
  drawAt?: string;
  serverTime?: string;
        secondsToDraw: number;
        ranking: { key: string; label: string; short: string; value: number; delta: number; rank: number }[];
        winners: string[];
        leader: string | null;
        odds: number;
        drawMs: number | null;
      } | null>("/api/sector/current?period=5m"),
  });

  const sectorHistory = useQuery({
    queryKey: ["screen", "sector-history"],
    queryFn: () =>
      getJson<{ code: string; leaderLabel: string | null; winnerLabels: string[]; drawMs: number | null }[]>(
        "/api/sector/history?limit=6",
      ),
    refetchInterval: REFRESH * 3,
  });

  const announcements = useQuery({
    queryKey: ["screen", "ann"],
    queryFn: () => getJson<{ title: string; content: string; type: string }[]>("/api/announcements"),
    refetchInterval: REFRESH * 4,
  });

  const rows = car.data?.rows ?? [];
  const series = rows
    .map((r) => ({ t: new Date(r.onlinetime), v: Number(r.car?.[9] ?? NaN) }))
    .filter((x) => Number.isFinite(x.v));

  const factors = signal.data?.factors ?? [];
  const boardRows = Array.isArray(board.data) ? board.data : board.data?.rows ?? [];

  return {
    series,
    stats: car.data?.stats,
    signal: signal.data ?? null,
    factors,
    hosting: hosting.data?.hosting ?? [],
    sector: sector.data ?? null,
    sectorHistory: sectorHistory.data ?? [],
    board: boardRows.slice(0, 6),
    round: round.data?.round ?? null,
    announcements: announcements.data ?? [],
    isLoading: car.isLoading || signal.isLoading,
  };
}

