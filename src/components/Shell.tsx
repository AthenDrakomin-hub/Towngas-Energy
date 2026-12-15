"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

export type Me = { id: number; nickname: string; role: string; balance?: number; username: string };

/** 会话信息（全息舱与子页共用） */
export function useSession() {
  return useQuery<{ ok: boolean; data: Me | null }>({
    queryKey: ["session"],
    queryFn: async () => {
      const res = await fetch("/api/auth/refresh", { method: "POST" });
      if (res.status === 401) return { ok: true, data: null };
      return res.json();
    },
    staleTime: 15000,
  });
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(() => Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return useMemo(() => now, [now]);
}
