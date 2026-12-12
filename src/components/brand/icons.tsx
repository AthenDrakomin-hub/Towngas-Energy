/**
 * 品牌图标：按官網（towngassmartenergy.com）的線性風格手繪，
 * 線寬 1.6、方角、只用 currentColor，尺寸隨字級走。
 */

type IconProps = { className?: string; size?: number };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: "false" as const,
});

/** 官網卡片與按鈕上的斜向右上箭頭 */
export function ArrowUpRight({ className, size = 18 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M7 17 17 7" />
      <path d="M8.5 7H17v8.5" />
    </svg>
  );
}

export function Phone({ className, size = 18 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M6.2 3.6h3l1.4 3.6-1.9 1.4a11 11 0 0 0 4.7 4.7l1.4-1.9 3.6 1.4v3a2 2 0 0 1-2.2 2A15.4 15.4 0 0 1 4.2 5.8a2 2 0 0 1 2-2.2Z" />
    </svg>
  );
}

/** 官網右上角的字級 / 語言圖標 */
export function TextSize({ className, size = 18 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M3 18 8 6l5 12" />
      <path d="M5 14h6" />
      <path d="M15 18h6" />
      <path d="M18 18v-8" />
    </svg>
  );
}

/** 火焰：品牌標誌裏的那一簇 */
export function Flame({ className, size = 18 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 3c0 0-5 4.9-5 8.4a5 5 0 0 0 10 0c0-2-1.7-3.8-1.7-3.8 0 1.7-1.3 2.5-2.1 2.5C13.2 6.9 12 3 12 3Z" />
    </svg>
  );
}
