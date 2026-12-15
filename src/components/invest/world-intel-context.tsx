"use client";

import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";
import { WORLD_INTEL_STATIC, type WorldIntelSignal, type WorldIntelSnapshot } from "@/lib/world-intel";

/**
 * 全局情报上下文
 *
 * 消费公开只读接口 /api/world-intel（运营种子 + 可选 data/world-intel.json 覆盖），
 * 60s 轮询；接口失败或尚未返回时回退静态兜底（source=static），页面不会因情报缺失而空白。
 * /world、/invest、/signal 全息舱共用这份上下文，保证同一时刻看到的是同一组信号。
 */
export type IntelSourceState = "live" | "mixed" | "static";

type IntelContextValue = {
  signals: WorldIntelSignal[];
  /** 最近一次快照来源：live / mixed / static */
  source: IntelSourceState;
  degraded: boolean;
  generatedAt: string | null;
  isLoading: boolean;
  refresh: () => void;
};

const IntelContext = createContext<IntelContextValue>({
  signals: WORLD_INTEL_STATIC,
  source: "static",
  degraded: true,
  generatedAt: null,
  isLoading: false,
  refresh: () => {},
});

export function IntelProvider({ children }: { children: ReactNode }) {
  const query = useQuery<WorldIntelSnapshot>({
    queryKey: ["world-intel"],
    queryFn: () => apiGet<WorldIntelSnapshot>("/api/world-intel"),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
  });

  const refetch = query.refetch;
  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const snapshot = query.data;
  const value = useMemo<IntelContextValue>(
    () => ({
      signals: snapshot?.signals?.length ? snapshot.signals : WORLD_INTEL_STATIC,
      source: snapshot?.source ?? "static",
      degraded: snapshot ? snapshot.degraded : true,
      generatedAt: snapshot?.generatedAt ?? null,
      isLoading: query.isLoading,
      refresh,
    }),
    [snapshot, query.isLoading, refresh],
  );

  return <IntelContext.Provider value={value}>{children}</IntelContext.Provider>;
}

export function useIntel() {
  return useContext(IntelContext);
}
