"use client";

import { usePathname } from "next/navigation";
import { PLATFORM } from "@/lib/constants";

/** 這些頁面有自己的頁腳與深色版式，不需要全站免責條 */
const HIDDEN = new Set(["/", "/login", "/terms", "/privacy", "/signal", "/me", "/world", "/kyc", "/faq", "/history", "/notices"]);

/**
 * 平台合规提示条。
 * 深色品牌首页上它会变成一条白边，所以首页不渲染；其余页面保持原样。
 */
export function PlatformDisclaimer() {
  const pathname = usePathname();
  if (HIDDEN.has(pathname) || pathname.startsWith("/invest/hosting") || pathname.startsWith("/admin")) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[5] border-t border-gray-200 bg-white/80 py-1 text-center text-[10px] tracking-[0.24em] text-mute backdrop-blur">
      {PLATFORM.disclaimer}
    </div>
  );
}


