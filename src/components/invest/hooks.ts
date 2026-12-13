"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "./api";
import { buildEnergyIndex } from "./energy";
import type {
  BetResult,
  CarHistoryResponse,
  Catalog,
  CurrentRoundResponse,
  EnergyIndex,
  HostingDetail,
  Overview,
  PlaceBetInput,
  SubscribeResult,
} from "./types";

/**
 * 能源运营平台 — 查询/变更 hook
 *
 * 查询键按「资源 + 周期」拆分，提交研判/认购成功后只失效相关的那几组，
 * 不整页 refetch（额度、记录、持仓是同一份账，必须一起刷）。
 */

export const investKeys = {
  catalog: ["invest-products"] as const,
  overviewAll: ["invest-overview"] as const,
  overview: (period: string) => ["invest-overview", period] as const,
  hosting: (code: string) => ["hosting-detail", code] as const,
  currentRound: (period: string) => ["rounds-current", period] as const,
  carHistory: ["car-history"] as const,
};

/** 产品目录：公开接口，未登录也能读维度口径与托管项目 */
export function useCatalog() {
  return useQuery<Catalog>({
    queryKey: investKeys.catalog,
    queryFn: () => apiGet<Catalog>("/api/invest/products"),
    staleTime: 60_000,
  });
}

/**
 * 账户视图：登录态接口。
 * live=true 时 5s 轮询（研判台要拿倒计时与本期分布）；详情页传 live=false 省请求。
 */
export function useOverview(period: string, options?: { live?: boolean }) {
  const live = options?.live ?? true;
  return useQuery<Overview>({
    queryKey: investKeys.overview(period),
    queryFn: () => apiGet<Overview>(`/api/invest/overview?period=${encodeURIComponent(period)}`),
    refetchInterval: live ? 5_000 : false,
    staleTime: 2_000,
    retry: false,
  });
}

/** 托管项目详情（项目 + 最近 12 期考核 + 累计分成） */
export function useHostingDetail(code: string) {
  return useQuery<HostingDetail>({
    queryKey: investKeys.hosting(code),
    queryFn: () => apiGet<HostingDetail>(`/api/hosting/products/${encodeURIComponent(code)}`),
    staleTime: 15_000,
    refetchInterval: 20_000,
    retry: false,
  });
}

/** 本期周期快照（公开接口，未登录也能读本期编号与开放状态） */
export function useCurrentRound(period: string) {
  return useQuery<CurrentRoundResponse>({
    queryKey: investKeys.currentRound(period),
    queryFn: () => apiGet<CurrentRoundResponse>(`/api/rounds/current?period=${encodeURIComponent(period)}`),
    refetchInterval: 15_000,
    staleTime: 5_000,
    retry: false,
  });
}

/** 指数历史（最近 60 期，够画出趋势带与分项对比） */
export function useCarHistory(limit = 60) {
  return useQuery<CarHistoryResponse>({
    queryKey: investKeys.carHistory,
    queryFn: () => apiGet<CarHistoryResponse>(`/api/car/history?limit=${limit}`),
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: false,
  });
}

/**
 * 本期能源指数：两个接口合流后交给 energy.ts 计算。
 * current 负责「本期」，history 负责「上一期」与趋势带 —— 缺一个就算不出变化。
 */
export function useEnergyIndex(period: string): {
  index: EnergyIndex | null;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const current = useCurrentRound(period);
  const history = useCarHistory();

  const index = useMemo(
    () => buildEnergyIndex({ rows: history.data?.rows, latest: current.data?.car }),
    [current.data?.car, history.data?.rows],
  );

  return {
    index,
    isLoading: current.isLoading || history.isLoading,
    error: current.error ?? history.error,
    refetch: () => {
      void current.refetch();
      void history.refetch();
    },
  };
}

/** 提交研判 */
export function usePlaceBet() {
  const queryClient = useQueryClient();
  return useMutation<BetResult, Error, PlaceBetInput>({
    mutationFn: (input) => apiPost<BetResult>("/api/invest/bets", input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: investKeys.overviewAll });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    },
  });
}

/** 认购节能收益权（fcfs 或 auction 额度竞价） */
export function useSubscribe() {
  const queryClient = useQueryClient();
  return useMutation<SubscribeResult, Error, { productId: number; code: string; amount: number; premiumBp?: number }>({
    mutationFn: ({ productId, code, amount, premiumBp }) =>
      apiPost<SubscribeResult>("/api/hosting/subscribe", {
        productId,
        code,
        amount,
        ...(premiumBp !== undefined && premiumBp > 0 ? { premiumBp } : {}),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: investKeys.overviewAll });
      void queryClient.invalidateQueries({ queryKey: investKeys.hosting(variables.code) });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    },
  });
}

/**
 * 本期倒计时：服务端每 15s 回一次 secondsToLock，本地每秒自减。
 * 每次拿到新快照就用「本期编号 + 秒数」重新锚定，避免时钟漂移累积。
 */
export function useCountdown(seconds: number, anchor: string): number {
  const [left, setLeft] = useState(seconds);
  const [seed, setSeed] = useState(`${anchor}:${seconds}`);
  const nextSeed = `${anchor}:${seconds}`;
  if (nextSeed !== seed) {
    setSeed(nextSeed);
    setLeft(seconds);
  }
  useEffect(() => {
    const timer = setInterval(() => setLeft((value) => (value > 0 ? value - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, []);
  return left;
}
