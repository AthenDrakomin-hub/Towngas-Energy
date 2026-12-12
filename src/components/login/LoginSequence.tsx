"use client";

import { useEffect, useRef } from "react";

/**
 * 登入頁的能量網絡動畫（畫在中央地球之上）。
 * 一條 14 秒的循環，對應五個節拍：
 *   1. 邊緣高能射線爆開
 *   2. 25 個省級節點逐一點亮並連成光網
 *   3. 每個節點再散出細光絲（工業客戶），高頻閃爍
 *   4. 其中幾個節點轉為品牌綠，擴散綠色光環（零碳園區）
 *   5. 全部收束，回到地球本身
 * prefers-reduced-motion 時只畫一幀穩態。
 */

type P = { x: number; y: number };

/** 25 個省級節點，座標為地球方框內的 0–1 比例（對著大陸高亮區手動校準） */
const PROVINCES: P[] = [
  { x: 0.4, y: 0.42 }, // 新疆
  { x: 0.44, y: 0.5 }, // 西藏
  { x: 0.47, y: 0.44 }, // 青海
  { x: 0.52, y: 0.42 }, // 甘肅
  { x: 0.55, y: 0.55 }, // 四川
  { x: 0.58, y: 0.5 }, // 重慶
  { x: 0.57, y: 0.58 }, // 貴州
  { x: 0.52, y: 0.6 }, // 雲南
  { x: 0.6, y: 0.44 }, // 陝西
  { x: 0.58, y: 0.4 }, // 寧夏
  { x: 0.6, y: 0.36 }, // 內蒙
  { x: 0.65, y: 0.38 }, // 山西
  { x: 0.66, y: 0.44 }, // 河南
  { x: 0.69, y: 0.4 }, // 河北
  { x: 0.71, y: 0.37 }, // 北京
  { x: 0.72, y: 0.42 }, // 山東
  { x: 0.64, y: 0.5 }, // 湖北
  { x: 0.66, y: 0.52 }, // 安徽
  { x: 0.68, y: 0.5 }, // 江蘇
  { x: 0.71, y: 0.52 }, // 上海
  { x: 0.66, y: 0.58 }, // 湖南
  { x: 0.68, y: 0.6 }, // 江西
  { x: 0.7, y: 0.58 }, // 浙江
  { x: 0.63, y: 0.64 }, // 廣東（樞紐）
  { x: 0.58, y: 0.64 }, // 廣西
];

const LINK_ORDER = [0, 2, 8, 13, 15, 18, 19, 23, 24, 6, 7, 4, 3, 10, 11, 12, 16, 21, 22, 20, 5, 9, 14, 17, 1];

/** 這幾個節點會轉成品牌綠（零碳園區） */
const GREEN_AT = [23, 19, 18, 16, 4, 14, 11, 21];

const CYCLE = 14; // 秒

const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function LoginSequence({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, W, H);
      const cx = W * 0.5;
      const cy = H * 0.503;
      const R = H * 0.399;

      const t = (time % CYCLE) / CYCLE; // 0..1
      const at = (a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

      // ── 1. 邊緣射線 ──
      const rayIn = at(0.02, 0.1);
      const rayOut = at(0.34, 0.44);
      const rayA = rayIn * (1 - rayOut);
      if (rayA > 0.01) {
        for (let i = 0; i < 30; i++) {
          const ang = (i / 30) * Math.PI * 2 + hash(i) * 0.1;
          const len = R * (0.08 + hash(i + 40) * 0.22) * rayA;
          const x1 = cx + Math.cos(ang) * R * 1.01;
          const y1 = cy + Math.sin(ang) * R * 1.01;
          const x2 = cx + Math.cos(ang) * (R * 1.01 + len);
          const y2 = cy + Math.sin(ang) * (R * 1.01 + len);
          const g = ctx.createLinearGradient(x1, y1, x2, y2);
          g.addColorStop(0, `rgba(107,232,214,${0.5 * rayA})`);
          g.addColorStop(1, "rgba(41,171,226,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      // ── 2. 省級節點與光網 ──
      const nodeIn = at(0.1, 0.3);
      if (nodeIn > 0) {
        for (let i = 0; i < LINK_ORDER.length - 1; i++) {
          const a = PROVINCES[LINK_ORDER[i]];
          const b = PROVINCES[LINK_ORDER[i + 1]];
          const seg = Math.min(1, nodeIn * 1.6 - i / LINK_ORDER.length);
          if (seg <= 0) continue;
          const x1 = a.x * W;
          const y1 = a.y * H;
          const x2 = x1 + (b.x * W - x1) * seg;
          const y2 = y1 + (b.y * H - y1) * seg;
          ctx.strokeStyle = `rgba(86,196,240,${0.26 + 0.16 * Math.sin(time * 0.002 + i)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      PROVINCES.forEach((p, i) => {
        const appear = at(0.1 + (i / PROVINCES.length) * 0.18, 0.12 + (i / PROVINCES.length) * 0.18);
        if (appear <= 0) return;
        const x = p.x * W;
        const y = p.y * H;

        const isGreen = GREEN_AT.includes(i);
        const greenIn = isGreen ? at(0.62, 0.72) : 0;

        // 節點光環
        const ring = (time * 0.35 + hash(i) * 0.5) % 1;
        ctx.beginPath();
        ctx.arc(x, y, 3 + ring * 14, 0, Math.PI * 2);
        ctx.strokeStyle = isGreen
          ? `rgba(31,192,106,${(1 - ring) * 0.4 * Math.max(greenIn, 0.25)})`
          : `rgba(120,212,255,${(1 - ring) * 0.5 * appear})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // 光絲（工業客戶）
        const clientIn = at(0.34, 0.52);
        if (clientIn > 0) {
          for (let k = 0; k < 5; k++) {
            const ang = hash(i * 7 + k) * Math.PI * 2;
            const len = 10 + hash(i * 13 + k) * 26;
            const cx2 = x + Math.cos(ang) * len;
            const cy2 = y + Math.sin(ang) * len;
            const blink = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.004 + i + k));
            ctx.strokeStyle = isGreen
              ? `rgba(31,192,106,${0.16 * clientIn * blink * Math.max(greenIn, 0.3)})`
              : `rgba(158,214,255,${0.3 * clientIn * blink * appear})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(cx2, cy2);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx2, cy2, 1.3, 0, Math.PI * 2);
            ctx.fillStyle = isGreen
              ? `rgba(31,192,106,${0.5 * clientIn * blink})`
              : `rgba(158,214,255,${0.55 * clientIn * blink})`;
            ctx.fill();
          }
        }

        // 節點本體
        ctx.beginPath();
        ctx.arc(x, y, isGreen ? 4 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = isGreen
          ? `rgba(31,192,106,${0.55 + 0.45 * greenIn})`
          : `rgba(140,206,255,${0.75 * appear})`;
        ctx.fill();

        // 綠色衝擊環
        if (isGreen && greenIn > 0) {
          const wave = (time * 0.5 + hash(i) * 0.8) % 1;
          ctx.beginPath();
          ctx.arc(x, y, 6 + wave * 40, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(31,192,106,${(1 - wave) * 0.45 * greenIn})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      });
    };

    resize();
    const onResize = () => {
      resize();
      if (reduce) draw(2.6);
    };
    window.addEventListener("resize", onResize);

    if (reduce) {
      draw(2.6);
      return () => window.removeEventListener("resize", onResize);
    }

    const start = performance.now();
    const loop = (now: number) => {
      draw((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}

