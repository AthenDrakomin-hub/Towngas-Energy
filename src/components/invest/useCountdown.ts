"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 真正的倒計時：用服務端時間校準本地時鐘，250ms 一跳。
 *
 * 為甚麼不用介面裡現成的 secondsToLock：那是請求那一刻算出來的秒數，
 * 頁面每 3 秒才輪詢一次，中間的數字不會動 —— 看起來就是「沒有計時器」。
 * 這裡改成拿絕對時間（lockAt / drawAt）在前端自己倒數，並用 serverTime 校正時差。
 */
export function useServerCountdown(
  targetIso: string | null | undefined,
  serverIso: string | null | undefined,
  onExpire?: () => void,
): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const offset = useRef(0);
  const expired = useRef(false);
  const expireCb = useRef(onExpire);

  useEffect(() => {
    expireCb.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!serverIso) return;
    const server = new Date(serverIso).getTime();
    if (Number.isFinite(server)) offset.current = server - Date.now();
    expired.current = false;
  }, [serverIso, targetIso]);

  useEffect(() => {
    if (!targetIso) {
      setLeft(null);
      return;
    }
    const target = new Date(targetIso).getTime();
    if (!Number.isFinite(target)) {
      setLeft(null);
      return;
    }

    expired.current = false;
    const tick = () => {
      const remain = target - (Date.now() + offset.current);
      setLeft(Math.max(0, Math.ceil(remain / 1000)));
      if (remain <= 0 && !expired.current) {
        expired.current = true;
        expireCb.current?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [targetIso]);

  return left;
}

/** 秒 → m:ss */
export function fmtCountdown(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

