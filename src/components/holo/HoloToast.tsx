"use client";

import { useEffect } from "react";
import s from "./holo.module.css";
import { useHoloDeckStore, type HoloToastTone } from "./store";

const ICON: Record<HoloToastTone, string> = {
  success: "✓",
  danger: "!",
  warning: "!",
  info: "i",
};

/** 全息舱自带的通知条：固定在顶栏下方居中，不遮挡右侧面板标题 */
export function HoloToast() {
  const toast = useHoloDeckStore((st) => st.toast);
  const dismissToast = useHoloDeckStore((st) => st.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => dismissToast(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);

  if (!toast) return null;

  return (
    <div className={s.holoToastLayer} aria-live="polite">
      <div key={toast.id} className={`${s.holoToast} ${s[`toast_${toast.tone}`] ?? s.toast_info}`} role="status">
        <i className={s.holoToastIcon} aria-hidden>
          {ICON[toast.tone] ?? "i"}
        </i>
        <span>{toast.text}</span>
        <button type="button" className={s.holoToastClose} onClick={() => dismissToast(toast.id)} aria-label="关闭提示">
          ✕
        </button>
      </div>
    </div>
  );
}
