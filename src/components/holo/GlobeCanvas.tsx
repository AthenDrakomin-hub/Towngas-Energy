"use client";

import { useEffect, useRef, useState } from "react";
import type { WorldIntelSignal } from "@/lib/world-intel";
import {
  ARC_COLORS,
  HOLO_ARCS,
  HOLO_HUBS,
  HOLO_PARKS,
  type HoloNode,
  type ParkLive,
} from "./scene-data";
import type { HoloLayers } from "./store";

/**
 * 全息地球（Canvas 2D · 正射投影）
 *
 * 为什么自己画：
 *   - 参考图 1 的核心是「发光地球 + 金色中国 + 流向弧线 + 情报热点」，ECharts 平面地图缺少球体感；
 *   - Three.js / WebGL 体积大且在核显/远程桌面存在兼容风险；
 *   - 正射投影 + Canvas 2D 零新增依赖、自动降级：GeoJSON 未载入时仍绘制经纬网、弧线与节点。
 *
 * 交互：拖拽旋转、点击节点/情报热点（命中检测）、聚焦时镜头自动转向目标经纬度。
 */

type GlobeFeature = { n: string; r: number[][][] };
type GlobeData = { features: GlobeFeature[] };
type HitTarget = { x: number; y: number; r: number; kind: "signal" | "node"; id: string };

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const YAW0 = 100 * DEG;
const PITCH0 = 24 * DEG;

let globeDataPromise: Promise<GlobeData | null> | null = null;
function loadGlobeData(): Promise<GlobeData | null> {
  if (!globeDataPromise) {
    globeDataPromise = fetch("/geo/world.globe.json", { cache: "force-cache" })
      .then((res) => (res.ok ? (res.json() as Promise<GlobeData>) : null))
      .catch(() => null);
  }
  return globeDataPromise;
}

function llToVec(lon: number, lat: number): [number, number, number] {
  const la = lat * DEG;
  const lo = lon * DEG;
  const c = Math.cos(la);
  return [c * Math.cos(lo), c * Math.sin(lo), Math.sin(la)];
}

function vecToLL(v: [number, number, number]): [number, number] {
  return [Math.atan2(v[1], v[0]) / DEG, Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG];
}

function slerpLL(a: [number, number], b: [number, number], steps = 36): [number, number][] {
  const va = llToVec(a[0], a[1]);
  const vb = llToVec(b[0], b[1]);
  const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const omega = Math.acos(dot);
  const out: [number, number][] = [];
  if (omega < 1e-5) {
    for (let i = 0; i <= steps; i++) out.push(a);
    return out;
  }
  const sinOmega = Math.sin(omega);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w1 = Math.sin((1 - t) * omega) / sinOmega;
    const w2 = Math.sin(t * omega) / sinOmega;
    out.push(vecToLL([va[0] * w1 + vb[0] * w2, va[1] * w1 + vb[1] * w2, va[2] * w1 + vb[2] * w2]));
  }
  return out;
}

function coordOf(id: string): [number, number] | null {
  const node = HOLO_PARKS.find((n) => n.id === id) ?? HOLO_HUBS.find((n) => n.id === id);
  return node ? node.coords : null;
}

const ARC_GEO = HOLO_ARCS.map((arc) => {
  const from = coordOf(arc.from);
  const to = coordOf(arc.to);
  const pts = from && to ? slerpLL(from, to, 34) : [];
  return { arc, pts, from, to };
});

const LINK_PATH_CACHE = new Map<string, [number, number][]>();
function cachedArcPath(from: [number, number], to: [number, number], key: string): [number, number][] {
  const hit = LINK_PATH_CACHE.get(key);
  if (hit) return hit;
  const pts = slerpLL(from, to, 30);
  LINK_PATH_CACHE.set(key, pts);
  if (LINK_PATH_CACHE.size > 40) LINK_PATH_CACHE.clear();
  return pts;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

type Projected = { x: number; y: number; z: number };

function makeProjector(yaw: number, pitch: number, cx: number, cy: number, R: number) {
  const cp0 = Math.cos(pitch);
  const sp0 = Math.sin(pitch);
  return (lon: number, lat: number, lift = 1): Projected => {
    const dl = lon * DEG - yaw;
    const cp = Math.cos(lat * DEG);
    const sp = Math.sin(lat * DEG);
    const cl = Math.cos(dl);
    const sl = Math.sin(dl);
    const x = cp * sl;
    const y = cp0 * sp - sp0 * cp * cl;
    const z = sp0 * sp + cp0 * cp * cl;
    return { x: cx + R * x * lift, y: cy - R * y * lift, z };
  };
}

type SceneParams = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  time: number;
  reduced: boolean;
  data: GlobeData | null;
  yaw: number;
  pitch: number;
  signals: WorldIntelSignal[];
  parks: ParkLive[];
  hubs: HoloNode[];
  layers: HoloLayers;
  selectedSectorKeys: string[];
  focusedSignalId: string | null;
  focusedNodeId: string | null;
  zoom: number;
};

function drawScene(p: SceneParams): HitTarget[] {
  const { ctx, w, h, time, reduced, data, yaw, pitch, signals, parks, hubs, layers, selectedSectorKeys, focusedSignalId, focusedNodeId, zoom } = p;
  const hits: HitTarget[] = [];
  const cx = w / 2;
  const cy = h * 0.445;
  const R = Math.min(w * 0.4, h * 0.36, 360) * zoom;
  const project = makeProjector(yaw, pitch, cx, cy, R);

  // ── 1. 背景光晕 ──
  const halo = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.62);
  halo.addColorStop(0, "rgba(56, 189, 248, 0.16)");
  halo.addColorStop(0.45, "rgba(56, 189, 248, 0.06)");
  halo.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // ── 2. 轨道环 ──
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(reduced ? 0 : time * 0.000012);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.20)";
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.13, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.24, 0.35 + (reduced ? 0 : time * 0.00004), 1.3 + (reduced ? 0 : time * 0.00004));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.24, Math.PI + 0.35 + (reduced ? 0 : time * 0.00004), Math.PI + 1.3 + (reduced ? 0 : time * 0.00004));
  ctx.stroke();
  ctx.restore();

  // ── 3. 球体 ──
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.clip();

  const body = ctx.createRadialGradient(cx - R * 0.36, cy - R * 0.38, R * 0.06, cx, cy, R * 1.02);
  body.addColorStop(0, "#1b5e86");
  body.addColorStop(0.4, "#0b2d4e");
  body.addColorStop(0.82, "#05182e");
  body.addColorStop(1, "#030c18");
  ctx.fillStyle = body;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  // 经纬网
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(125, 211, 252, 0.15)";
  for (let lat = -60; lat <= 60; lat += 15) {
    let started = false;
    ctx.beginPath();
    for (let lon = -180; lon <= 180; lon += 4) {
      const q = project(lon, lat);
      if (q.z > 0.01) {
        if (!started) {
          ctx.moveTo(q.x, q.y);
          started = true;
        } else ctx.lineTo(q.x, q.y);
      } else started = false;
    }
    ctx.stroke();
  }
  for (let lon = -180; lon < 180; lon += 15) {
    let started = false;
    ctx.beginPath();
    for (let lat = -80; lat <= 80; lat += 4) {
      const q = project(lon, lat);
      if (q.z > 0.01) {
        if (!started) {
          ctx.moveTo(q.x, q.y);
          started = true;
        } else ctx.lineTo(q.x, q.y);
      } else started = false;
    }
    ctx.stroke();
  }

  // 国家轮廓（GeoJSON 未载入时仅显示经纬网，弧线与节点仍可用）
  if (data?.features?.length) {
    const cp0 = Math.cos(pitch);
    const sp0 = Math.sin(pitch);
    const countryPath = (feature: GlobeFeature) => {
      ctx.beginPath();
      for (const ring of feature.r) {
        let started = false;
        for (let i = 0; i < ring.length; i++) {
          const lon = ring[i][0];
          const lat = ring[i][1];
          const dl = lon * DEG - yaw;
          const cp = Math.cos(lat * DEG);
          const sp = Math.sin(lat * DEG);
          const cl = Math.cos(dl);
          const sl = Math.sin(dl);
          const z = sp0 * sp + cp0 * cp * cl;
          if (z > 0.012) {
            const x = cx + R * cp * sl;
            const y = cy - R * (cp0 * sp - sp0 * cp * cl);
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else ctx.lineTo(x, y);
          } else started = false;
        }
      }
    };

    for (const f of data.features) {
      if (f.n === "China") continue;
      countryPath(f);
      ctx.fillStyle = "rgba(30, 104, 138, 0.34)";
      ctx.fill();
      ctx.strokeStyle = "rgba(86, 197, 240, 0.32)";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
    // 中国高亮（参考图 1 的金色中国）
    const china = data.features.find((f) => f.n === "China");
    if (china) {
      countryPath(china);
      ctx.save();
      ctx.fillStyle = "rgba(42, 122, 158, 0.5)";
      ctx.shadowColor = "rgba(56, 189, 248, 0.28)";
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(125, 211, 252, 0.72)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
      const cn = project(104, 35);
      if (cn.z > 0.2) {
        ctx.font = "600 10px Inter, 'Microsoft YaHei', sans-serif";
        ctx.fillStyle = "rgba(186, 230, 253, 0.7)";
        ctx.textAlign = "center";
        ctx.fillText("中国", cn.x, cn.y - 2);
        ctx.textAlign = "left";
      }
    }
  }

  // ── 4. 弧线（能源流 / 资金流 / 风险） ──
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (let i = 0; i < ARC_GEO.length; i++) {
    const { arc, pts } = ARC_GEO[i];
    if (!pts.length) continue;
    const enabled =
      arc.kind === "energy" ? layers.flow : arc.kind === "capital" ? layers.capital : layers.risk;
    if (!enabled) continue;
    const dim = selectedSectorKeys.length > 0 && !arc.sectorKeys.some((k) => selectedSectorKeys.includes(k));
    const colors = ARC_COLORS[arc.kind];
    const n = pts.length;
    const startProj = project(pts[0][0], pts[0][1], 1.03);
    const endProj = project(pts[n - 1][0], pts[n - 1][1], 1.03);
    let stroke: string | CanvasGradient = colors[0];
    if (startProj.z > 0.02 && endProj.z > 0.02) {
      const grad = ctx.createLinearGradient(startProj.x, startProj.y, endProj.x, endProj.y);
      grad.addColorStop(0, colors[0]);
      grad.addColorStop(1, colors[1]);
      stroke = grad;
    }
    ctx.strokeStyle = stroke;
    ctx.fillStyle = stroke;
    ctx.lineWidth = arc.kind === "risk" ? 1.1 : dim ? 0.9 : 1.5;
    ctx.globalAlpha = dim ? 0.1 : arc.kind === "risk" ? 0.46 : 0.55;
    ctx.beginPath();
    let started = false;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1);
      const lift = 1 + 0.055 * Math.sin(Math.PI * t);
      const q = project(pts[j][0], pts[j][1], lift);
      if (q.z > 0.03) {
        if (!started) {
          ctx.moveTo(q.x, q.y);
          started = true;
        } else ctx.lineTo(q.x, q.y);
      } else started = false;
    }
    ctx.stroke();

    if (!dim) {
      // 流动粒子
      const t = (reduced ? 0.42 + i * 0.07 : time * 0.00013 + i * 0.17) % 1;
      const idx = Math.min(n - 2, Math.floor(t * (n - 1)));
      const localT = t * (n - 1) - idx;
      const lon = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * localT;
      const lat = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * localT;
      const pq = project(lon, lat, 1 + 0.055 * Math.sin(Math.PI * t));
      if (pq.z > 0.05) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = colors[1];
        ctx.shadowColor = colors[1];
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(pq.x, pq.y, 2, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
  }
  ctx.restore();

  // 聚焦信号 → 关联园区连线
  const focusedSignal = focusedSignalId ? signals.find((s) => s.id === focusedSignalId) : null;
  if (focusedSignal?.coords && (focusedSignal.hostingCodes?.length ?? 0) > 0) {
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 5]);
    ctx.globalAlpha = 0.8;
    for (const code of focusedSignal.hostingCodes ?? []) {
      const park = parks.find((x) => x.hostingCode === code);
      if (!park) continue;
      const key = `${focusedSignal.id}-${park.id}`;
      const pts = cachedArcPath(focusedSignal.coords, park.coords, key);
      ctx.strokeStyle = focusedSignal.impact === "down" ? "#34D399" : "#FB7185";
      ctx.beginPath();
      let started = false;
      for (let j = 0; j < pts.length; j++) {
        const t = j / (pts.length - 1);
        const q = project(pts[j][0], pts[j][1], 1 + 0.04 * Math.sin(Math.PI * t));
        if (q.z > 0.03) {
          if (!started) {
            ctx.moveTo(q.x, q.y);
            started = true;
          } else ctx.lineTo(q.x, q.y);
        } else started = false;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ── 5. 情报热点 ──
  if (layers.risk) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const active = signals.filter((s) => s.coords && s.impact !== "flat");
    active.forEach((s, idx) => {
      const coords = s.coords as [number, number];
      const q = project(coords[0], coords[1]);
      if (q.z <= 0.06) return;
      const focused = s.id === focusedSignalId;
      const color = s.impact === "up" ? "#FB7185" : "#34D399";
      const pulse = reduced ? 0.25 : (time * 0.001 + idx * 0.27) % 1;
      const ringR = (focused ? 12 : 8) + pulse * (focused ? 20 : 14);
      if (!reduced || focused) {
        ctx.strokeStyle = hexToRgba(color, (1 - pulse) * (focused ? 0.85 : 0.55));
        ctx.lineWidth = focused ? 2 : 1.3;
        ctx.beginPath();
        ctx.arc(q.x, q.y, ringR, 0, TAU);
        ctx.stroke();
      }
      if (focused) {
        ctx.strokeStyle = hexToRgba(color, 0.5);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 22, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = focused ? 18 : 10;
      ctx.beginPath();
      ctx.arc(q.x, q.y, focused ? 5.2 : 3.8, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      hits.push({ x: q.x, y: q.y, r: focused ? 22 : 17, kind: "signal", id: s.id });
    });
    ctx.restore();
  }

  // ── 6. 节点（园区 / 枢纽） ──
  type LabelCand = { x: number; y: number; text: string; priority: number; focused: boolean };
  const labels: LabelCand[] = [];
  if (layers.parks) {
    hubs.forEach((hub, idx) => {
      const q = project(hub.coords[0], hub.coords[1]);
      if (q.z <= 0.05) return;
      const focused = hub.id === focusedNodeId;
      const color = focused ? "#FCD34D" : "#7DD3FC";
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.45 + q.z * 0.55;
      ctx.beginPath();
      ctx.arc(q.x, q.y, focused ? 4.6 : 3, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(q.x, q.y, focused ? 9 : 6.2, 0, TAU);
      ctx.stroke();
      ctx.restore();
      hits.push({ x: q.x, y: q.y, r: 14, kind: "node", id: hub.id });
      labels.push({ x: q.x, y: q.y, text: hub.shortName, priority: focused ? 8 : 2 + idx * 0.01, focused });
    });

    parks.forEach((park) => {
      const q = project(park.coords[0], park.coords[1]);
      if (q.z <= 0.05) return;
      const focused = park.id === focusedNodeId;
      const color = focused ? "#FCD34D" : park.kind === "hq" ? "#38BDF8" : "#34D399";
      const pulse = reduced ? 0.2 : (time * 0.0014 + park.coords[0] * 0.01) % 1;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      if (!reduced || focused) {
        ctx.strokeStyle = hexToRgba(color, (1 - pulse) * (focused ? 0.8 : 0.45));
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, (focused ? 7 : 5) + pulse * (focused ? 14 : 9), 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = focused ? 20 : 12;
      ctx.beginPath();
      ctx.arc(q.x, q.y, focused ? 5.4 : 4.1, 0, TAU);
      ctx.fill();
      ctx.restore();
      hits.push({ x: q.x, y: q.y, r: 17, kind: "node", id: park.id });
      labels.push({ x: q.x, y: q.y, text: park.shortName, priority: focused ? 10 : 6, focused });
    });
  }

  ctx.restore(); // 结束球体裁剪

  // ── 7. 球体边缘高光 ──
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.58)";
  ctx.lineWidth = 1.4;
  ctx.shadowColor = "rgba(56, 189, 248, 0.65)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // 顶部弧光（模拟大气反光）
  ctx.save();
  ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, R - 1.5, -Math.PI * 0.82, -Math.PI * 0.32);
  ctx.stroke();
  ctx.restore();

  // ── 8. 节点标签（避让排布） ──
  ctx.font = "600 11px Inter, 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
  ctx.textBaseline = "middle";
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const sorted = [...labels].sort((a, b) => b.priority - a.priority).slice(0, 5);
  for (const c of sorted) {
    const textWidth = ctx.measureText(c.text).width;
    const pillW = Math.ceil(textWidth) + 18;
    const pillH = 24;
    const options = [
      { x: c.x + 14, y: c.y - 13 },
      { x: c.x - pillW - 14, y: c.y - 13 },
      { x: c.x + 14, y: c.y + 7 },
      { x: c.x - pillW - 14, y: c.y + 7 },
      { x: c.x - pillW / 2, y: c.y - pillH - 16 },
      { x: c.x - pillW / 2, y: c.y + 12 },
    ];
    let chosen: { x: number; y: number; w: number; h: number } | null = null;
    for (const opt of options) {
      const rect = { x: opt.x, y: opt.y, w: pillW, h: pillH };
      if (rect.x < 4 || rect.y < 4 || rect.x + rect.w > w - 4 || rect.y + rect.h > h - 4) continue;
      const overlap = placed.some(
        (r) => !(rect.x + rect.w + 8 < r.x || rect.x > r.x + r.w + 8 || rect.y + rect.h + 8 < r.y || rect.y > r.y + r.h + 8),
      );
      if (overlap) continue;
      chosen = rect;
      break;
    }
    if (!chosen) {
      if (!c.focused) continue;
      const opt = options[0];
      chosen = { x: opt.x, y: opt.y, w: pillW, h: pillH };
    }
    placed.push(chosen);
    // 引线：节点到标签
    ctx.save();
    ctx.strokeStyle = c.focused ? "rgba(252, 211, 77, 0.55)" : "rgba(125, 211, 252, 0.3)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    const anchorX = Math.max(chosen.x, Math.min(c.x, chosen.x + chosen.w));
    const anchorY = Math.max(chosen.y, Math.min(c.y, chosen.y + chosen.h));
    ctx.lineTo(anchorX, anchorY);
    ctx.stroke();
    ctx.restore();
    roundedRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, 5);
    ctx.fillStyle = c.focused ? "rgba(38, 29, 10, 0.96)" : "rgba(3, 14, 28, 0.94)";
    ctx.fill();
    ctx.strokeStyle = c.focused ? "rgba(252, 211, 77, 0.75)" : "rgba(125, 211, 252, 0.4)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = c.focused ? "#FCD34D" : "#E6F4FF";
    ctx.fillText(c.text, chosen.x + 9, chosen.y + chosen.h / 2 + 0.5);
  }

  return hits;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return reduced;
}

export function GlobeCanvas({
  signals,
  parks,
  hubs = HOLO_HUBS,
  layers,
  selectedSectorKeys,
  focusedSignalId,
  focusedNodeId,
  autoRotate,
  onSelectSignal,
  onSelectNode,
  onClearFocus,
  zoom = 1,
  onZoom,
}: {
  signals: WorldIntelSignal[];
  parks: ParkLive[];
  hubs?: HoloNode[];
  layers: HoloLayers;
  selectedSectorKeys: string[];
  focusedSignalId: string | null;
  focusedNodeId: string | null;
  autoRotate: boolean;
  onSelectSignal: (id: string) => void;
  onSelectNode: (id: string) => void;
  onClearFocus: () => void;
  zoom?: number;
  onZoom?: (delta: number) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [data, setData] = useState<GlobeData | null>(null);
  const [dataFailed, setDataFailed] = useState(false);
  const reduced = usePrefersReducedMotion();

  const dataRef = useRef<GlobeData | null>(null);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const yawRef = useRef(YAW0);
  const pitchRef = useRef(PITCH0);
  const targetYawRef = useRef(YAW0);
  const targetPitchRef = useRef(PITCH0);
  const focusAnimRef = useRef(false);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const hitsRef = useRef<HitTarget[]>([]);
  const visibleRef = useRef(true);

  const liveRef = useRef({
    signals,
    parks,
    hubs,
    layers,
    selectedSectorKeys,
    focusedSignalId,
    focusedNodeId,
    autoRotate,
    reduced,
    zoom,
    onZoom,
  });
  useEffect(() => {
    liveRef.current = {
      signals,
      parks,
      hubs,
      layers,
      selectedSectorKeys,
      focusedSignalId,
      focusedNodeId,
      autoRotate,
      reduced,
      zoom,
      onZoom,
    };
  }, [signals, parks, hubs, layers, selectedSectorKeys, focusedSignalId, focusedNodeId, autoRotate, reduced, zoom, onZoom]);

  // 载入世界地图数据
  useEffect(() => {
    let cancelled = false;
    void loadGlobeData().then((d) => {
      if (cancelled) return;
      if (d && d.features?.length) setData(d);
      else setDataFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 滚轮缩放（非 passive 监听，缩放地图时不带动页面）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const step = dir > 0 ? 0.15 : -0.15;
      liveRef.current.onZoom?.(step);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  // 容器尺寸：用布局尺寸 clientWidth/clientHeight（不受舞台 transform scale 影响），
  // 指针坐标在事件里按 rect.width/clientWidth 的比例换算回同一坐标系。
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => {
      setSize((prev) => {
        const w = Math.round(el.clientWidth);
        const h = Math.round(el.clientHeight);
        return prev.w === w && prev.h === h ? prev : { w, h };
      });
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 聚焦目标变化 → 镜头转向
  useEffect(() => {
    if (focusedSignalId) {
      const s = signals.find((x) => x.id === focusedSignalId);
      if (s?.coords) {
        targetYawRef.current = s.coords[0] * DEG;
        targetPitchRef.current = clamp(s.coords[1] * DEG, -0.9, 1.1);
        focusAnimRef.current = true;
      }
      return;
    }
    if (focusedNodeId) {
      const node = [...parks, ...hubs].find((n) => n.id === focusedNodeId);
      if (node) {
        targetYawRef.current = node.coords[0] * DEG;
        targetPitchRef.current = clamp(node.coords[1] * DEG, -0.9, 1.1);
        focusAnimRef.current = true;
      }
      return;
    }
    focusAnimRef.current = false;
  }, [focusedSignalId, focusedNodeId, signals, parks, hubs]);

  // 渲染循环
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w <= 0 || size.h <= 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);

    const io = new IntersectionObserver(
      (entries) => {
        visibleRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    let raf = 0;
    let last = 0;
    let lastDraw = 0;
    const tick = (now: number) => {
      raf = window.requestAnimationFrame(tick);
      const minInterval = window.innerWidth < 1200 ? 66 : 32;
      if (now - last < minInterval) return;
      if (!visibleRef.current || document.hidden) return;
      const dt = last === 0 ? minInterval / 1000 : Math.min(0.12, (now - last) / 1000);
      last = now;
      const p = liveRef.current;

      // 减少动效偏好且自转关闭时：静止画面（time=0）并降到低频重绘；
      // 若用户手动打开「自转」，则视为显式覆盖，按钮状态与实际行为保持一致。
      const idleReduced = p.reduced && !p.autoRotate && !draggingRef.current && !focusAnimRef.current;
      if (idleReduced && now - lastDraw < 450) return;
      lastDraw = now;

      if (focusAnimRef.current && !draggingRef.current) {
        const delta = Math.atan2(
          Math.sin(targetYawRef.current - yawRef.current),
          Math.cos(targetYawRef.current - yawRef.current),
        );
        yawRef.current += delta * Math.min(1, dt * 5.2);
        pitchRef.current += (targetPitchRef.current - pitchRef.current) * Math.min(1, dt * 5.2);
      } else if (p.autoRotate && !draggingRef.current) {
        yawRef.current += dt * 0.05;
      }
      if (yawRef.current > Math.PI * 4) yawRef.current -= Math.PI * 4;
      if (yawRef.current < -Math.PI * 4) yawRef.current += Math.PI * 4;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      hitsRef.current = drawScene({
        ctx,
        w: size.w,
        h: size.h,
        time: p.reduced && !p.autoRotate ? 0 : now,
        reduced: p.reduced,
        data: dataRef.current,
        yaw: yawRef.current,
        pitch: pitchRef.current,
        signals: p.signals,
        parks: p.parks,
        hubs: p.hubs,
        layers: p.layers,
        selectedSectorKeys: p.selectedSectorKeys,
        focusedSignalId: p.focusedSignalId,
        focusedNodeId: p.focusedNodeId,
        zoom: p.zoom,
      });
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [size.w, size.h]);

  const hitTest = (x: number, y: number): HitTarget | null => {
    let best: HitTarget | null = null;
    let bestDist = Infinity;
    for (const t of hitsRef.current) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d <= t.r && d < bestDist) {
        best = t;
        bestDist = d;
      }
    }
    return best;
  };

  // 舞台可能被 transform: scale 缩放：把视觉坐标换算回画布逻辑坐标系（clientWidth/rect.width）
  const localPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const rect = c.getBoundingClientRect();
    const sx = rect.width > 0 ? c.clientWidth / rect.width : 1;
    const sy = rect.height > 0 ? c.clientHeight / rect.height : 1;
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const { x, y } = localPoint(e);
    downRef.current = { x, y };
    lastRef.current = { x, y };
    movedRef.current = false;
    draggingRef.current = true;
    focusAnimRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = localPoint(e);
    if (draggingRef.current && lastRef.current) {
      const dx = x - lastRef.current.x;
      const dy = y - lastRef.current.y;
      if (downRef.current && Math.hypot(x - downRef.current.x, y - downRef.current.y) > 4) {
        movedRef.current = true;
      }
      if (movedRef.current) {
        yawRef.current -= dx * 0.0055;
        pitchRef.current = clamp(pitchRef.current + dy * 0.0045, -0.95, 1.15);
        e.currentTarget.style.cursor = "grabbing";
      }
      lastRef.current = { x, y };
      return;
    }
    const hit = hitTest(x, y);
    e.currentTarget.style.cursor = hit ? "pointer" : "grab";
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    lastRef.current = null;
    downRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
    if (!movedRef.current) {
      const { x, y } = localPoint(e);
      const hit = hitTest(x, y);
      if (hit) {
        if (hit.kind === "signal") onSelectSignal(hit.id);
        else onSelectNode(hit.id);
      } else {
        onClearFocus();
      }
    }
    e.currentTarget.style.cursor = "grab";
  };

  return (
    <div ref={wrapRef} style={{ position: "absolute", inset: 0 }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="零碳智慧园区能源运营全景地图：可拖拽旋转、滚轮缩放，点击节点或情报热点查看详情"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          touchAction: "pan-y",
          cursor: "grab",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
      />
      <span
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clip: "rect(0 0 0 0)",
          whiteSpace: "nowrap",
        }}
      >
        全景地图节点与情报热点的键盘等价入口：左侧全球情报流列表与右侧本期板块竞标台。
      </span>
      {dataFailed ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: 12,
            transform: "translateX(-50%)",
            padding: "4px 10px",
            borderRadius: 999,
            fontSize: 10,
            color: "#FCD34D",
            background: "rgba(42, 31, 8, 0.85)",
            border: "1px solid rgba(252, 211, 77, 0.35)",
            whiteSpace: "nowrap",
            pointerEvents: "none",
          }}
        >
          地图边界未载入 · 已显示经纬网与节点链路
        </div>
      ) : null}
    </div>
  );
}
