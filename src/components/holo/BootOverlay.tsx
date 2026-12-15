"use client";

import { useEffect } from "react";
import s from "./holo.module.css";

/**
 * 启动序列：不超过 1.8s，可点击/按键跳过；prefers-reduced-motion 由父级直接跳过。
 */
export function BootOverlay({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 1650);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [onDone]);

  return (
    <div className={s.boot} role="status" aria-live="polite" aria-label="正在进入零碳智慧园区全息运营舱">
      <div className={s.bootScan} aria-hidden />
      <div className={s.bootInner}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/tse/towngas-energy-white.png" alt="港华能源 Towngas Energy" className={s.bootLogo} />
        <h1 className={s.bootTitle}>零碳智慧园区全息运营舱</h1>
        <p className={s.bootSub}>TOWNGAS ENERGY · ZERO-CARBON INDUSTRIAL PARK HOLO-DECK INITIALIZING</p>
        <div className={s.bootProgress} aria-hidden>
          <span />
        </div>
        <div className={s.bootSteps} aria-hidden>
          <span>同步全球情报</span>
          <span>读取本期竞标</span>
          <span>校准服务器时钟</span>
        </div>
        <button type="button" className={s.bootSkip} onClick={onDone}>
          跳过启动
        </button>
      </div>
    </div>
  );
}
