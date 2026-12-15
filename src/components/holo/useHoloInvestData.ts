"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet, isUnauthorized } from "@/components/invest/api";
import { investKeys, useCatalog, useEnergyIndex, useOverview } from "@/components/invest/hooks";
import type { Catalog, Overview } from "@/components/invest/types";

/**
 * 全息能源投资舱数据层
 *
 * 全部复用既有只读接口与既有 hooks，不新增资金写路径：
 *   /api/invest/products（目录 + 托管项目）
 *   /api/invest/overview?period=5m（账户视角，401 = 未登录）
 *   /api/sector/current?period=5m（板块竞标快照，3s 轮询）
 *   /api/sector/history?limit=6（近几期出清，30s 轮询）
 *   /api/car/history + /api/rounds/current（EEI，经 useEnergyIndex 合流）
 *   /api/world-intel（全球情报，由 IntelProvider 单独提供）
 */

export type HoloSectorRow = {
  key: string;
  label: string;
  short: string;
  value: number;
  delta: number;
  rank: number;
};

export type HoloSectorSnapshot = {
  round: {
    id: number;
    code: string;
    periodType?: string;
    startTime: string;
    settleTime: string;
    status: string;
  };
  phase: "betting" | "locked" | "drawing" | "settled";
  secondsToLock: number;
  secondsToDraw: number;
  lockAt?: string;
  drawAt?: string;
  serverTime: string;
  drawMs: number | null;
  ranking: HoloSectorRow[];
  winners: string[];
  leader: string | null;
  odds: number;
  oddsByPicks?: Record<string, number>;
  maxPicks: number;
  minStake: number;
  maxStake: number;
  myBets: { id: number; sectorKey: string; stake: number; odds: number; status: string; payout: number }[];
};

export type HoloSectorHistoryRow = {
  code: string;
  leaderLabel: string | null;
  winnerLabels: string[];
  drawMs: number | null;
  settleTime?: string;
};

export function useSectorSnapshot(period = "5m") {
  return useQuery<HoloSectorSnapshot | null>({
    queryKey: ["holo-sector", period],
    queryFn: () => apiGet<HoloSectorSnapshot | null>(`/api/sector/current?period=${period}`),
    refetchInterval: 3000,
    staleTime: 1000,
    retry: 1,
  });
}

export function useSectorHistory(limit = 6) {
  return useQuery<HoloSectorHistoryRow[]>({
    queryKey: ["holo-sector-history", limit],
    queryFn: () => apiGet<HoloSectorHistoryRow[]>(`/api/sector/history?limit=${limit}`),
    refetchInterval: 30_000,
    staleTime: 15_000,
    retry: 1,
  });
}

export function useHoloInvestData() {
  const catalog = useCatalog();
  const overview = useOverview("5m");
  const snapshot = useSectorSnapshot("5m");
  const history = useSectorHistory(5);
  const energy = useEnergyIndex("5m");

  return {
    catalog,
    overview,
    snapshot,
    history,
    energy,
    unauthorized: isUnauthorized(overview.error),
    invalidateKeys: {
      overviewAll: investKeys.overviewAll,
      overview: investKeys.overview("5m"),
      sector: ["holo-sector", "5m"] as const,
      history: ["holo-sector-history"] as const,
    },
  };
}

export type HoloCatalog = Catalog;
export type HoloOverview = Overview;
