"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import s from "./holo.module.css";
import type { IntelImpact, IntelStrength } from "@/lib/world-intel";

export function HoloPanel({
  id,
  title,
  en,
  right,
  children,
  className = "",
  bodyClassName = "",
  highlight = false,
  showEn = false,
}: {
  id?: string;
  title: ReactNode;
  en?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  highlight?: boolean;
  showEn?: boolean;
}) {
  return (
    <section id={id} className={`${s.panel} ${highlight ? s.panelFocus : ""} ${className}`}>
      <span className={`${s.corner} ${s.tl}`} aria-hidden />
      <span className={`${s.corner} ${s.tr}`} aria-hidden />
      <span className={`${s.corner} ${s.bl}`} aria-hidden />
      <span className={`${s.corner} ${s.br}`} aria-hidden />
      <header className={s.panelHead} title={typeof en === "string" && en ? en : undefined}>
        <span className={s.diamond} aria-hidden />
        <h2 className={s.panelTitle}>{title}</h2>
        <div className={s.panelHeadRight}>
          {right}
          {showEn && en ? <span className={s.panelEn}>{en}</span> : null}
        </div>
      </header>
      <div className={`${s.panelBody} ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** 可点击 / 可聚焦的帮助信息，不依赖 hover-only title */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const show = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      setPos({ top: rect.bottom + 8, right: Math.max(12, window.innerWidth - rect.right) });
    }
    setOpen(true);
  };

  return (
    <span className={s.infoTip} onMouseEnter={show} onMouseLeave={() => setOpen(false)}>
      <button
        ref={btnRef}
        type="button"
        className={s.infoTipBtn}
        aria-label={label}
        aria-expanded={open}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          if (open) setOpen(false);
          else show();
        }}
      >
        ?
      </button>
      {open && pos && typeof document !== "undefined"
        ? createPortal(
            <span
              role="tooltip"
              className={s.infoTipPopover}
              style={{ top: pos.top, right: pos.right }}
              onMouseEnter={() => setOpen(true)}
              onMouseLeave={() => setOpen(false)}
            >
              {children}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

export type PillTone = "green" | "red" | "amber" | "cyan" | "mute";

export function Pill({
  tone = "cyan",
  children,
  className = "",
  title,
}: {
  tone?: PillTone;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span title={title} className={`${s.pill} ${s[`pill_${tone}`] ?? s.pill_cyan} ${className}`}>
      {children}
    </span>
  );
}

export function StrengthDots({ strength, impact }: { strength: IntelStrength; impact: IntelImpact }) {
  const cls = impact === "up" ? s.strengthUp : impact === "down" ? s.strengthDown : s.strengthFlat;
  return (
    <span className={`${s.strength} ${cls}`} aria-label={`情报强度 ${strength}/3`}>
      {[1, 2, 3].map((i) => (
        <i key={i} className={i <= strength ? s.strengthOn : s.strengthOff} />
      ))}
    </span>
  );
}

export function Sparkline({
  values,
  height = 92,
  color = "#38BDF8",
  className = "",
}: {
  values: number[];
  height?: number;
  color?: string;
  className?: string;
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const width = 300;
  if (!values.length) {
    return <div className={`${s.chartEmpty} ${className}`}>暂无指数序列</div>;
  }
  const nums = values.map((v) => (Number.isFinite(v) ? v : 0));
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const padX = 2;
  const padY = 9;
  const pts = nums.map((v, i) => {
    const x = padX + (i / Math.max(1, nums.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (v - min) / span) * (height - padY * 2);
    return [x, y] as const;
  });
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" ");
  const area = `${line} L${width - padX} ${height} L${padX} ${height} Z`;
  const last = pts[pts.length - 1];
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`综合能源指数近 ${nums.length} 期走势`}
    >
      <defs>
        <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.34" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((r) => (
        <line
          key={r}
          x1={padX}
          x2={width - padX}
          y1={padY + r * (height - padY * 2)}
          y2={padY + r * (height - padY * 2)}
          stroke="rgba(56,189,248,0.12)"
          strokeDasharray="3 5"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path d={area} fill={`url(#spark-${uid})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r="3.2" fill="#34D399" stroke="#03111f" strokeWidth="1.2" />
    </svg>
  );
}

export function formatSignedBp(bp: number): string {
  const pct = bp / 100;
  if (pct === 0) return "0.0%";
  return `${pct > 0 ? "+" : "-"}${Math.abs(pct).toFixed(1)}%`;
}

/** 紧凑数字：用于窄卡片里的额度/进度展示（万 / 亿） */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 100_000_000) return `${(n / 100_000_000).toFixed(1)} 亿`;
  if (abs >= 10_000) return `${(n / 10_000).toFixed(1).replace(/\.0$/, "")} 万`;
  return new Intl.NumberFormat("en-US").format(Math.round(n));
}

export const PHASE_TEXT: Record<string, string> = {
  betting: "竞标中",
  locked: "已截止",
  drawing: "结算中",
  settled: "已结算",
};

export const PHASE_TONE: Record<string, PillTone> = {
  betting: "green",
  locked: "amber",
  drawing: "cyan",
  settled: "mute",
};

export function formatClock(iso: string | null | undefined): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className={s.skeletonWrap} aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={s.skeletonRow}>
          <span className={s.skeletonBar} style={{ width: `${44 + (i % 3) * 16}%` }} />
          <span className={s.skeletonBar} style={{ width: `${26 + (i % 2) * 12}%` }} />
        </div>
      ))}
    </div>
  );
}
