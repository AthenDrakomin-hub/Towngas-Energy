"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { EChart, type EChartsOption } from "@/components/EChart";
import { COPY } from "@/lib/copy";
import { fmtInt } from "@/lib/format";
import { useIntel } from "./world-intel-context";
import { KPI_FACTOR_BP, KPI_LABEL } from "./labels";
import type { HostingDetailProduct } from "./types";
import { IntelShiftNote } from "./IntelImpact";
import { Meter, Note, Panel, Pill, SectionHeading, ShareInput } from "./shared";

/**
 * 托管多项目组合推演（Hosting Simulator）
 *
 * 在 HostingDetail 页扩展：可勾选 2–3 个托管项目，画一张组合现金流曲线；
 * 风险情景滑块让用户连续调整「实际节能率相对目标的百分比」，实时看三档 KPI 的触发；
 * 退出时间模拟展示 60/90/180 天锁定期到期还本点。
 *
 * 仅做前端展示；真实认购仍走 /api/hosting/subscribe。
 */
export function HostingSimulator({
  products,
  currentProduct,
  amount,
  onAmountChange,
  selectedCodes,
  onToggleCode,
}: {
  products: HostingDetailProduct[];
  currentProduct: HostingDetailProduct;
  amount: number;
  onAmountChange: (value: number) => void;
  selectedCodes: string[];
  onToggleCode: (code: string) => void;
}) {
  const { signals } = useIntel();
  const [riskPct, setRiskPct] = useState(100); // 实际节能率 = 目标 × riskPct/100
  const [term, setTerm] = useState<"60" | "90" | "180">("90");

  const activeProducts = useMemo(
    () => products.filter((p) => selectedCodes.includes(p.code)),
    [products, selectedCodes],
  );

  const comboOption = useMemo<EChartsOption | null>(() => {
    const codes = activeProducts.map((p) => p.code);
    if (!codes.length) return null;

    const months = Math.max(1, Math.round(Number(term) / 30));
    const termDays = Number(term);

    const buildCurve = (p: HostingDetailProduct) => {
      const ratio = p.investorSharePct / 100;
      const targetRate = p.targetRateBp / 10_000;
      const savingKwh = Math.floor(p.baselineKwhMonth * targetRate * (riskPct / 100));
      const savingAmount = Math.floor((p.baselineKwhMonth - Math.max(0, p.baselineKwhMonth - savingKwh)) * p.unitPriceFen);
      const gross = Math.floor(savingAmount * ratio);
      // 三档 KPI 概率加权：当前 riskPct 决定落在哪一档
      const rateBp = Math.floor(p.targetRateBp * (riskPct / 100));
      const factorBp =
        rateBp >= p.targetRateBp
          ? KPI_FACTOR_BP.met
          : rateBp >= p.targetRateBp * 0.8
            ? KPI_FACTOR_BP.near
            : KPI_FACTOR_BP.miss;
      const perMonth = Math.floor((gross * factorBp) / 10_000);
      const myShare = p.code === currentProduct.code ? amount : 0;
      const perMonthMine = Math.floor((perMonth * myShare) / Math.max(1, p.raised + myShare));

      return Array.from({ length: months + 1 }, (_, m) => [
        Math.round((m / months) * termDays),
        m * perMonthMine,
      ]) as [number, number][];
    };

    const lineColors = ["#1a6fb4", "#00a650", "#f5a623"];
    type LineSeries = {
      name: string;
      type: "line";
      smooth?: boolean;
      symbolSize?: number;
      lineStyle?: { width?: number; color?: string; type?: string };
      itemStyle?: { color?: string };
      data: [number, number][];
      step?: string;
      symbol?: string;
    };
    const series: LineSeries[] = activeProducts.map((p, i) => {
      const points = buildCurve(p);
      return {
        name: p.name,
        type: "line",
        smooth: true,
        symbolSize: 4,
        lineStyle: { width: 2, color: lineColors[i] },
        itemStyle: { color: lineColors[i] },
        data: points,
      };
    });

    // 本金返还阶梯线（仅当前项目有认购额）
    if (amount > 0) {
      series.push({
        name: "本金返还（到期）",
        type: "line",
        step: "end",
        symbol: "none",
        lineStyle: { type: "dashed", width: 1, color: "#1890ff" },
        itemStyle: { color: "#1890ff" },
        data: [[0, 0], [termDays, amount]],
      });
    }

    return {
      grid: { left: 56, right: 16, top: 30, bottom: 32, containLabel: false },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line" },
        formatter: (params: unknown) => {
          const arr = params as Array<{ marker?: string; seriesName: string; value: [number, number] }>;
          if (!Array.isArray(arr) || !arr.length) return "";
          const day = arr[0]?.value[0] ?? 0;
          const lines = arr
            .filter((p) => p.seriesName !== "本金返还（到期）")
            .map((p) => `${p.marker ?? ""}${p.seriesName}：${fmtInt(p.value[1])} 积分`);
          const principalRow = arr.find((p) => p.seriesName === "本金返还（到期）");
          if (principalRow && principalRow.value[1] > 0) lines.push(`本金返还：${fmtInt(principalRow.value[1])} 积分`);
          return `第 ${day} 天<br/>` + lines.join("<br/>");
        },
      },
      legend: {
        show: true,
        bottom: 0,
        left: "center",
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { fontSize: 10, color: "var(--color-text-3, #9ca3af)" },
      },
      xAxis: {
        type: "value",
        min: 0,
        max: termDays,
        name: "天",
        nameTextStyle: { fontSize: 9, color: "var(--color-text-4, #d1d5db)" },
        axisLine: { lineStyle: { color: "var(--color-line, #e5e7eb)" } },
        axisLabel: { fontSize: 9, color: "var(--color-text-4, #9ca3af)", fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "var(--color-line, #f3f4f6)" } },
      },
      yAxis: {
        type: "value",
        name: "累计积分",
        nameTextStyle: { fontSize: 9, color: "var(--color-text-4, #d1d5db)" },
        axisLine: { show: false },
        axisLabel: { fontSize: 9, color: "var(--color-text-4, #9ca3af)", fontFamily: "JetBrains Mono, monospace" },
        splitLine: { lineStyle: { color: "var(--color-line, #f3f4f6)" } },
      },
      series,
    };
  }, [activeProducts, currentProduct.code, amount, riskPct, term]);

  const riskNote = useMemo(() => {
    const signal = signals.find(
      (s) =>
        selectedCodes.includes(s.hostingCode ?? "") &&
        s.impact === "down" &&
        s.strength >= 2,
    );
    return signal ? signal.summary : null;
  }, [signals, selectedCodes]);

  return (
    <Panel className="mt-4">
      <SectionHeading
        title="托管组合推演"
        hint="勾选 2–3 个项目画组合现金流；拖动风险情景查看 KPI 档位变化。"
        right={
          <Pill tone="blue">
            {selectedCodes.length} 个项目 · {term} 天
          </Pill>
        }
      />

      <IntelShiftNote hostingCode={currentProduct.code} />

      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_1fr]">
        {/* 左侧：项目选择 + 风险滑块 */}
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 text-[10px] font-medium tracking-[0.08em] text-text-3">选择项目（最多 3 个）</div>
            <div className="flex flex-wrap gap-1.5">
              {products.slice(0, 6).map((p) => {
                const active = selectedCodes.includes(p.code);
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => onToggleCode(p.code)}
                    className={clsx(
                      "rounded-md border px-2 py-1 text-[10px] font-medium transition",
                      active
                        ? "border-primary bg-primary/8 text-primary-dark"
                        : "border-line text-text-3 hover:border-primary/40",
                    )}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[10px] text-text-3">
              <span>风险情景</span>
              <span className="num text-text-2">目标节能率 × {(riskPct / 100).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={50}
              max={120}
              step={1}
              value={riskPct}
              onChange={(e) => setRiskPct(Number(e.target.value))}
              className="w-full accent-primary"
            />
            <div className="mt-1 flex justify-between text-[9px] text-text-4">
              <span>50%</span>
              <span>100%</span>
              <span>120%</span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-medium tracking-[0.08em] text-text-3">退出时间</div>
            <div className="flex gap-1.5">
              {(["60", "90", "180"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTerm(t)}
                  className={clsx(
                    "num rounded-md border px-2.5 py-1 text-[10px] font-medium transition",
                    term === t ? "border-primary bg-primary/8 text-primary-dark" : "border-line text-text-3 hover:border-primary/40",
                  )}
                >
                  {t} 天
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-line bg-bg-2 p-3">
            <div className="text-[10px] font-medium text-text-3">情报提示</div>
            <p className="mt-1 text-[11px] leading-relaxed text-text-3">
              {riskNote ?? "当前所选托管项目未匹配到强风险信息。"}
            </p>
          </div>

          <Note className="border-line bg-bg-2">
            <span className="font-medium text-text-2">口径：</span>
            组合曲线仅展示当前情景下「我的分成 + 本金返还」，不计算项目间联动；真实认购与分账仍按 <span className="num">/api/hosting/subscribe</span> 执行。
          </Note>
        </div>

        {/* 右侧：组合现金流曲线 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-[0.08em] text-text-3">组合现金流曲线</span>
            <span className="num text-[10px] text-text-4">
              KPI：{riskPct >= 100 ? KPI_LABEL.met : riskPct >= 80 ? KPI_LABEL.near : KPI_LABEL.miss}
            </span>
          </div>
          {activeProducts.length ? (
            <EChart option={comboOption!} height={240} />
          ) : (
            <div className="flex h-[240px] items-center justify-center rounded-lg border border-line bg-bg-2 text-[11px] text-text-3">
              勾选左侧项目以查看组合曲线
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
