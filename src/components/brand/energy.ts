/**
 * 零碳园区「源网荷储」24 小时确定性模型。
 *
 * 全部是闭式函数 + 一次固定步长仿真，没有随机数：
 * 同一个时刻永远得到同一组读数，页面刷新、SSR 与客户端水合结果一致。
 * 用途有三：DispatchLab 的主曲线、六张业务卡片的 sparkline、调度日志。
 */

export type Point = {
  /** 小时，0–24，步长 0.25 */
  h: number;
  /** 光伏出力 MW */
  pv: number;
  /** 园区负荷 MW */
  load: number;
  /** 储能功率 MW：正=充电（等效负荷），负=放电（等效电源） */
  batt: number;
  /** 储能荷电状态 0–1 */
  soc: number;
  /** 与电网交换功率 MW：正=购电，负=上网 */
  grid: number;
  /** 分时电价 元/kWh */
  price: number;
  /** 累计减排 tCO₂（按 0.58 tCO₂/MWh 计） */
  co2: number;
};

/** 装机：光伏 3.2 MW，储能 8 MWh / 1.5 MW */
export const PV_PEAK = 3.2;
export const BATT_CAP = 8;
export const BATT_POWER = 1.5;
const SOC_MIN = 0.15;
const SOC_MAX = 0.92;
const STEP = 0.25;
const CO2_FACTOR = 0.58;

const gauss = (x: number, mu: number, sigma: number) =>
  Math.exp(-((x - mu) ** 2) / (2 * sigma * sigma));

/** 光伏：日出 6:00 到日落 18:12 的钟形出力，13:30–14:30 有一片云 */
export function pvAt(h: number): number {
  if (h <= 6 || h >= 18.2) return 0;
  const bell = Math.sin((Math.PI * (h - 6)) / 12.2);
  const cloud = h > 13.3 && h < 14.6 ? 0.72 : 1;
  return Math.max(0, PV_PEAK * bell * cloud);
}

/** 园区负荷：夜间基荷 + 上午开工 + 午后主峰 + 晚班小峰 */
export function loadAt(h: number): number {
  const dayShift = h > 7 && h < 20 ? 0.22 : 0;
  return (
    1.55 +
    dayShift +
    0.52 * gauss(h, 9.2, 1.25) +
    0.92 * gauss(h, 14.4, 1.7) +
    0.38 * gauss(h, 19.4, 1.15)
  );
}

/** 分时电价（示意口径，园区侧） */
export function priceAt(h: number): number {
  if (h < 8) return 0.34;
  if (h < 10) return 0.71;
  if (h < 15) return 1.06;
  if (h < 17) return 0.71;
  if (h < 21) return 1.16;
  return 0.71;
}

function simulate(): Point[] {
  const out: Point[] = [];
  let soc = 0.35;
  let co2 = 0;

  for (let i = 0; i <= 24 / STEP; i++) {
    const h = +(i * STEP).toFixed(2);
    // 用区间中点取出力，避免阶梯感
    const hMid = Math.min(24, h + STEP / 2);
    const pv = pvAt(hMid);
    const load = loadAt(hMid);
    const price = priceAt(hMid);

    let batt = 0;
    const surplus = pv - load;
    const headroom = (SOC_MAX - soc) * BATT_CAP;
    const usable = (soc - SOC_MIN) * BATT_CAP;

    if (price >= 1.15 && usable > 0) {
      // 晚峰：放电顶峰
      batt = -Math.min(BATT_POWER * STEP, usable) / STEP;
    } else if (price <= 0.72 && headroom > 0) {
      // 谷/平段：充电
      batt = Math.min(BATT_POWER * STEP, headroom) / STEP;
    } else if (surplus > 0.05 && headroom > 0) {
      // 白天余电优先入库
      batt = Math.min(surplus, BATT_POWER, headroom / STEP);
    }

    soc = Math.min(SOC_MAX, Math.max(SOC_MIN, soc + (batt * STEP) / BATT_CAP));
    co2 += pv * STEP * CO2_FACTOR;

    out.push({
      h,
      pv,
      load,
      batt,
      soc,
      grid: load + batt - pv,
      price,
      co2,
    });
  }
  return out;
}

/** 全年不用重算：模块加载时仿真一次，97 个点 */
export const SERIES: Point[] = simulate();

export function pointAt(hour: number): Point {
  const idx = Math.min(SERIES.length - 1, Math.max(0, Math.round(hour / STEP)));
  return SERIES[idx];
}

export type CurveKey = "pv" | "load" | "batt" | "soc" | "grid" | "co2";

/** 取某条指标的一天序列，用于 sparkline */
export function valuesOf(key: CurveKey): number[] {
  return SERIES.map((p) => {
    switch (key) {
      case "pv":
        return p.pv;
      case "load":
        return p.load;
      case "batt":
        return -p.batt; // 放电为正，读起来更直觉
      case "soc":
        return p.soc * 100;
      case "grid":
        return -p.grid; // 上网为正
      case "co2":
        return p.co2;
    }
  });
}

/** 折线路径；数值区间自动取，留 8% 余量 */
export function curvePath(
  values: number[],
  w: number,
  h: number,
  pad = 2,
): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1e-6, max - min);
  const innerH = h - pad * 2;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = pad + innerH - ((v - min) / span) * innerH;
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

export function areaPath(values: number[], w: number, h: number): string {
  const line = curvePath(values, w, h);
  return `${line} L${w} ${h} L0 ${h} Z`;
}

export type Phase = {
  label: string;
  text: string;
  /** 该阶段的重点读数，显示在日志左侧 */
  metric: string;
};

/** 某一时刻园区正在发生什么：用于调度日志 */
export function phaseAt(hour: number): Phase {
  const h = Math.floor(hour);
  if (h < 6)
    return {
      label: "谷段補電",
      text: "夜間基荷運行，儲能按低谷電價補電，為白天留出庫容。",
      metric: "電價 0.34 元/kWh",
    };
  if (h < 9)
    return {
      label: "光伏爬坡",
      text: "太陽升起，光伏逐步頂替外購電，儲能轉入待機。",
      metric: "光伏爬坡中",
    };
  if (h < 12)
    return {
      label: "光伏直供",
      text: "光伏出力覆蓋大部分負荷，綠電從屋頂直接流向產線。",
      metric: "綠電直供",
    };
  if (h < 15)
    return {
      label: "富餘入庫",
      text: "出力高峰，富餘電量優先入庫，餘量按分時價格上網。",
      metric: "餘電上網",
    };
  if (h < 18)
    return {
      label: "峰前準備",
      text: "儲能保持高 SOC 等待晚峰，需量按當日峰值預置。",
      metric: "SOC 高水位",
    };
  if (h < 21)
    return {
      label: "晚峰放電",
      text: "儲能放電頂峰，削減外購電與需量電費，園區別處不動。",
      metric: "削峰填谷",
    };
  return {
    label: "負荷回落",
    text: "班次結束，負荷回落，儲能轉入低谷補電，等待下一個日出。",
    metric: "轉入補電",
  };
}

/** 千分位，读数用 */
export function fmt(n: number, digits = 2): string {
  return n.toLocaleString("zh-Hant", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

