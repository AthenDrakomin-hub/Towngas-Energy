"use client";

import Link from "next/link";
import clsx from "clsx";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/form/Button";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import type { Tone } from "./types";

/**
 * 能源运营平台的展示件（企业报告风格）
 *
 * 为什么不用 components/ui/enterprise：那套把 gray / white 写死在 className 里，
 * 走到深色主题会变成深底白卡片。这里全部用设计令牌（text-text-1、border-line、bg-bg-2 …），
 * 明暗两套主题都能读，也和港华官网的「白卡 + 浅边 + 克制留白」保持一致。
 *
 * 视觉约定（全页唯一一套）：
 *   卡片     白底 / 1px 浅边 / 圆角 14px / 不用粗阴影
 *   区块标题 绿色 3px 竖条 + 13px 半粗标题 + 右侧补充信息
 *   数字     等宽字体（num），但不放大到口号尺寸
 */

const TONE_PILL: Record<Tone, string> = {
  green: "border-primary/25 bg-primary/8 text-primary-dark",
  red: "border-danger/25 bg-danger/8 text-danger",
  gold: "border-warning/30 bg-warning/10 text-warning",
  blue: "border-info/25 bg-info/8 text-info",
  mute: "border-line bg-bg-2 text-text-3",
};

const TONE_TEXT: Record<Tone | "ink", string> = {
  green: "text-primary-dark",
  red: "text-danger",
  gold: "text-warning",
  blue: "text-info",
  mute: "text-text-3",
  ink: "text-text-1",
};

const TONE_FILL: Record<Tone, string> = {
  green: "bg-primary",
  red: "bg-danger",
  gold: "bg-warning",
  blue: "bg-info",
  mute: "bg-text-4",
};

/**
 * 卡片容器：企业报告里的「白纸方块」
 * variant="holographic" 时切换成深色沙盘面板（半透明毛玻璃 + 四角 L 形装饰）
 */
export function Panel({
  children,
  className,
  padded = true,
  as = "section",
  variant = "default",
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  as?: "section" | "div" | "article";
  variant?: "default" | "holographic";
}) {
  const Tag = as;
  const isHolo = variant === "holographic";
  return (
    <Tag
      className={clsx(
        isHolo
          ? "relative overflow-hidden rounded-[16px] border border-primary/30 bg-[#05070d]/85 shadow-[0_0_32px_rgba(26,111,180,0.12)] backdrop-blur-[12px]"
          : "rounded-[14px] border border-line bg-bg-1",
        !isHolo && "shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        padded && "p-4 sm:p-5",
        className,
      )}
    >
      {isHolo ? (
        <>
          {/* 四角 L 形装饰 */}
          <span className="pointer-events-none absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-primary/50" aria-hidden />
          <span className="pointer-events-none absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-primary/50" aria-hidden />
          <span className="pointer-events-none absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-primary/50" aria-hidden />
          <span className="pointer-events-none absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-primary/50" aria-hidden />
          {/* 扫描线 */}
          <span className="holo-scan-line pointer-events-none absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" aria-hidden />
          {children}
        </>
      ) : (
        children
      )}
    </Tag>
  );
}

/** 区块标题：绿色竖条 + 标题 + 一句口径 + 右侧补充 */
export function SectionHeading({
  title,
  hint,
  right,
  level = "h2",
  className,
}: {
  title: ReactNode;
  hint?: ReactNode;
  right?: ReactNode;
  level?: "h1" | "h2" | "h3";
  className?: string;
}) {
  const Tag = level;
  return (
    <div className={clsx("flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="h-3.5 w-[3px] shrink-0 rounded-full bg-primary" aria-hidden />
          <Tag className="truncate text-[13px] font-semibold tracking-wide text-text-1">{title}</Tag>
        </div>
        {hint ? <p className="mt-1 pl-[11px] text-[11px] leading-relaxed text-text-3">{hint}</p> : null}
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2 text-[11px] text-text-3">{right}</div> : null}
    </div>
  );
}

export function Pill({ children, tone = "mute" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap",
        TONE_PILL[tone],
      )}
    >
      {children}
    </span>
  );
}

/** 指标块：报告里的「标签 + 数字 + 脚注」三行 */
export function Metric({
  label,
  value,
  unit,
  sub,
  tone = "ink",
  size = "md",
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  tone?: Tone | "ink";
  size?: "md" | "lg";
}) {
  return (
    <div>
      <div className="text-[10px] font-medium tracking-[0.08em] text-text-3">{label}</div>
      <div
        className={clsx(
          "num mt-1 font-semibold leading-none",
          size === "lg" ? "text-2xl" : "text-lg",
          TONE_TEXT[tone],
        )}
      >
        {value}
        {unit ? <span className="ml-1 text-[10px] font-medium tracking-wide text-text-3">{unit}</span> : null}
      </div>
      {sub ? <div className="mt-1.5 text-[10px] leading-snug text-text-3">{sub}</div> : null}
    </div>
  );
}

/** 细进度条（份额 / 募集 / 额度都用它，避免出现多种进度样式） */
export function Meter({
  pct,
  tone = "green",
  height = 6,
  track = "bg-bg-3",
}: {
  pct: number;
  tone?: Tone;
  height?: number;
  track?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <div className={clsx("w-full overflow-hidden rounded-full", track)} style={{ height }}>
      <div
        className={clsx("h-full rounded-full transition-all duration-500", TONE_FILL[tone])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

/** 分项指数迷你条：左标签、右读数，中间是按 1–10 映射的细条 */
export function DimBar({ label, value, width }: { label: string; value: number; width: number }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-1.5">
        <span className="truncate text-[10.5px] text-text-2">{label}</span>
        <span className="num shrink-0 text-[11px] font-semibold text-text-1">{value}</span>
      </div>
      <div className="mt-1 h-[4px] w-full overflow-hidden rounded-full bg-bg-3">
        <div className="h-full rounded-full bg-primary/75" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

/** 未登录 / 401 的落地区：给文案 + /login 链接，绝不留白屏 */
export function LoginGate({ title, hint, compact = false }: { title?: string; hint?: string; compact?: boolean }) {
  return (
    <div
      className={clsx(
        "flex flex-col items-center rounded-[14px] border border-dashed border-line bg-bg-2 text-center",
        compact ? "gap-2.5 px-4 py-7" : "gap-3 px-6 py-12",
      )}
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-bg-1 text-text-3">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.6}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
      </div>
      <div className="text-[13px] font-semibold text-text-1">{title ?? "请先接入平台账号"}</div>
      <p className="max-w-sm text-[11px] leading-relaxed text-text-3">
        {hint ?? "研判与认购需要平台账号，登录后才能读取今日研判额度、研判记录与托管持仓。"}
      </p>
      <Link href="/login">
        <Button size="sm">接入平台账号</Button>
      </Link>
    </div>
  );
}

export function LoadingNote({ text = "读取中…" }: { text?: string }) {
  return <div className="px-3 py-10 text-center text-[11px] text-text-3">{text}</div>;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-[14px] border border-danger/25 bg-danger/5 px-4 py-7 text-center">
      <p className="text-[11px] leading-relaxed text-danger">{message}</p>
      {onRetry ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          重新读取
        </Button>
      ) : null}
    </div>
  );
}

/** 脚注 / 口径说明块：报告页下方的小字 */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={clsx("rounded-[10px] border border-line bg-bg-2 px-3 py-2.5 text-[10px] leading-relaxed text-text-3", className)}>
      {children}
    </p>
  );
}

/** 平台统一的积分声明（唯一来源：COPY.platform.disclaimer） */
export function DisclaimerLine({ className }: { className?: string }) {
  return <p className={clsx("text-[10px] leading-relaxed text-text-3", className)}>{COPY.platform.disclaimer}</p>;
}

export type DataColumn<T> = {
  key: string;
  title: string;
  align?: "left" | "right" | "center";
  width?: string;
  render: (row: T) => ReactNode;
};

/** 令牌化表格：表头小字、行高紧凑、移动端可横向滚动 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty = "暂无数据",
  maxHeight,
  minWidth = 560,
}: {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  empty?: string;
  maxHeight?: number;
  /** 表格最小宽度：列少的表可以调小，避免移动端出现无意义的横向滚动 */
  minWidth?: number;
}) {
  return (
    <div className="-mx-1 overflow-x-auto px-1" style={maxHeight ? { maxHeight } : undefined}>
      <table className="w-full border-collapse text-[11px]" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-line">
            {columns.map((col) => (
              <th
                key={col.key}
                style={{ width: col.width }}
                className={clsx(
                  "whitespace-nowrap px-2 py-2 text-[10px] font-medium tracking-[0.06em] text-text-3",
                  col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left",
                )}
              >
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-8 text-center text-[11px] text-text-3">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line/70 transition-colors last:border-0 hover:bg-bg-2">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={clsx(
                      "px-2 py-2 align-middle text-text-2",
                      col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left",
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/**
 * 份额输入：报告风格的数字框（无货币符号），配「起投 / 2 倍 / 5 倍 / 上限」四档预设。
 * 只做输入与展示；真正的额度校验由服务端兜底。
 */
export function ShareInput({
  value,
  onChange,
  min,
  max,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  disabled?: boolean;
}) {
  const presets = Array.from(new Set([min, min * 2, min * 5, max].filter((item) => item > 0))).slice(0, 4);
  const clamp = (next: number) => Math.max(0, Math.min(Math.max(min, max), Math.floor(next) || 0));

  return (
    <div className="space-y-2.5">
      <label className="block">
        <span className="mb-1.5 block text-[10px] font-medium tracking-[0.08em] text-text-3">
          {COPY.action.stake}（{COPY.entity.point}）
        </span>
        <div
          className={clsx(
            "flex items-center gap-2 rounded-[10px] border bg-bg-1 px-3 py-2 transition-colors",
            "border-line focus-within:border-primary",
            disabled && "opacity-60",
          )}
        >
          <input
            type="text"
            inputMode="numeric"
            value={value > 0 ? fmtInt(value) : ""}
            placeholder="0"
            disabled={disabled}
            onChange={(event) => {
              const digits = event.target.value.replace(/[^0-9]/g, "");
              onChange(clamp(Number(digits || 0)));
            }}
            className="num w-full min-w-0 bg-transparent text-base font-semibold text-text-1 outline-none placeholder:text-text-4"
          />
          <span className="shrink-0 text-[10px] text-text-3">{COPY.entity.pointUnit}</span>
        </div>
      </label>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset, index) => (
          <button
            key={`${preset}-${index}`}
            type="button"
            disabled={disabled}
            onClick={() => onChange(clamp(preset))}
            className={clsx(
              "num rounded-md border px-2.5 py-1 text-[10px] font-medium transition-colors",
              value === preset
                ? "border-primary bg-primary/8 text-primary-dark"
                : "border-line text-text-3 hover:border-primary/40 hover:text-text-1",
              disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <span className="mr-1 text-text-3">
              {index === 0
                ? "起投"
                : index === presets.length - 1 && preset === max && max !== min
                  ? "上限"
                  : `${Math.round(preset / min)}×`}
            </span>
            {fmtInt(preset)}
          </button>
        ))}
      </div>
    </div>
  );
}
