"use client";

import { useEffect, useState } from "react";

/**
 * 1920×1080 设计稿等比缩放（等价于 autofit.js 的核心行为）
 *
 * 大屏只在固定画布上排一次版，运行期用 transform 缩放：
 *   scale = min(vw / 1920, vh / 1080)
 * 这样 1080p / 2K / 4K / LED 拼接屏都是同一份布局，不需要为每种屏宽写断点。
 */
export function useAutoFit(width = 1920, height = 1080) {
  const [style, setStyle] = useState<{ transform: string; left: string; top: string }>({
    transform: "scale(1)",
    left: "0px",
    top: "0px",
  });

  useEffect(() => {
    const apply = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scale = Math.min(vw / width, vh / height);
      const left = (vw - width * scale) / 2;
      const top = (vh - height * scale) / 2;
      setStyle({ transform: `scale(${scale})`, left: `${left}px`, top: `${top}px` });
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [width, height]);

  return style;
}
