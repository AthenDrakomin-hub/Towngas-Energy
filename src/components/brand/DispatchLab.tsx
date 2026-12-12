"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { LAB } from "./content";
import { fmt, phaseAt, pointAt, SERIES } from "./energy";
import { useReducedMotion } from "./useReducedMotion";
import styles from "./brand.module.css";

const W = 960;
const H = 344;
const PLOT_TOP = 12;
const PLOT_H = 228;
const SOC_TOP = 276;
const SOC_H = 38;
const MIN_MW = -1.5;
const MAX_MW = 3.4;

const xOf = (h: number) => (h / 24) * W;
const yMW = (v: number) =>
  PLOT_TOP + PLOT_H - ((v - MIN_MW) / (MAX_MW - MIN_MW)) * PLOT_H;
const ySOC = (v: number) => SOC_TOP + SOC_H - v * SOC_H;

const pvVals = SERIES.map((p) => p.pv);
const loadVals = SERIES.map((p) => p.load);
const gridVals = SERIES.map((p) => p.grid);
const battVals = SERIES.map((p) => p.batt);
const socVals = SERIES.map((p) => p.soc);

const line = (vals: number[], yFn: (v: number) => number) =>
  vals
    .map((v, i) => `${i === 0 ? "M" : "L"}${xOf(SERIES[i].h).toFixed(1)} ${yFn(v).toFixed(1)}`)
    .join(" ");

const PV_LINE = line(pvVals, yMW);
const PV_AREA = `${PV_LINE} L${W} ${yMW(0).toFixed(1)} L0 ${yMW(0).toFixed(1)} Z`;
const LOAD_LINE = line(loadVals, yMW);
const GRID_LINE = line(gridVals, yMW);
const BATT_LINE = line(battVals, yMW);
const SOC_LINE = line(socVals, ySOC);
const SOC_AREA = `${SOC_LINE} L${W} ${SOC_TOP + SOC_H} L0 ${SOC_TOP + SOC_H} Z`;

const LEGEND_COLOR: Record<string, string> = {
  pv: "#00a650",
  load: "#103a6b",
  batt: "#1a6fb4",
  grid: "#9aa9b8",
};

export function DispatchLab() {
  const [hour, setHour] = useState(8);
  const [playing, setPlaying] = useState(false);
  const reduce = useReducedMotion();
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!playing || reduce) return;
    const id = window.setInterval(() => {
      setHour((h) => (h + 1) % 24);
    }, 900);
    return () => window.clearInterval(id);
  }, [playing, reduce]);

  const now = pointAt(hour);
  const phase = phaseAt(hour);
  const battLabel = now.batt >= 0 ? "充電" : "放電";
  const gridLabel = now.grid >= 0 ? "購電" : "上網";
  const clock = `${String(hour).padStart(2, "0")}:00`;

  const scrub = (event: ReactPointerEvent<SVGSVGElement>) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    const next = Math.max(0, Math.min(23, Math.round(ratio * 24)));
    setPlaying(false);
    setHour(next);
  };

  return (
    <section id="system" className={styles.lab} aria-labelledby="lab-title">
      <div className={styles.wrap}>
        <div className={styles.labHead}>
          <h2 className={styles.labTitle} id="lab-title">
            {LAB.title}
          </h2>
          <p className={styles.labIntro}>{LAB.intro}</p>
        </div>

        <div className={styles.labBody}>
          <div>
            <div className={styles.chartBox} data-ui="">
              <svg
                ref={svgRef}
                className={styles.chartSvg}
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={`源網荷儲 24 小時曲線，當前 ${clock}：光伏 ${fmt(now.pv, 2)} 兆瓦，負荷 ${fmt(now.load, 2)} 兆瓦`}
                onPointerMove={scrub}
              >
                <path d={PV_AREA} fill="rgba(0,166,80,0.14)" />
                <path d={SOC_AREA} fill="rgba(26,111,180,0.10)" />

                <path d={PV_LINE} fill="none" stroke="#00a650" strokeWidth={2.2} strokeLinecap="round" />
                <path d={LOAD_LINE} fill="none" stroke="#103a6b" strokeWidth={2.2} strokeLinecap="round" />
                <path d={GRID_LINE} fill="none" stroke="#9aa9b8" strokeWidth={1.6} strokeLinecap="round" strokeOpacity={0.9} />
                <path d={BATT_LINE} fill="none" stroke="#1a6fb4" strokeWidth={1.8} strokeLinecap="round" strokeOpacity={0.9} />
                <path d={SOC_LINE} fill="none" stroke="#7d9dc4" strokeWidth={1.4} strokeLinecap="round" strokeOpacity={0.65} />

                <line
                  x1={xOf(hour)}
                  x2={xOf(hour)}
                  y1={PLOT_TOP}
                  y2={SOC_TOP + SOC_H}
                  stroke="rgba(16,58,107,0.25)"
                  strokeWidth={1}
                />
                <circle cx={xOf(hour)} cy={yMW(now.pv)} r={4.5} fill="#00a650" stroke="#fff" strokeWidth={2} />
                <circle cx={xOf(hour)} cy={yMW(now.load)} r={4.5} fill="#103a6b" stroke="#fff" strokeWidth={2} />

                {[0, 6, 12, 18, 24].map((tick) => (
                  <text
                    key={tick}
                    x={xOf(tick)}
                    y={H - 6}
                    fontSize={13}
                    fill="#41586f"
                    textAnchor={tick === 0 ? "start" : tick === 24 ? "end" : "middle"}
                  >
                    {tick}:00
                  </text>
                ))}
              </svg>
            </div>

            <div className={styles.legend}>
              {LAB.legend.map((item) => (
                <span key={item.key} className={styles.legendItem}>
                  <span
                    className={styles.swatch}
                    style={{ background: LEGEND_COLOR[item.key] }}
                    aria-hidden="true"
                  />
                  {item.label}
                  <span style={{ color: "#41586f" }}>{item.unit}</span>
                </span>
              ))}
              <span className={styles.legendItem}>
                <span className={styles.swatch} style={{ background: "#7d9dc4" }} aria-hidden="true" />
                儲能荷電狀態 %
              </span>
            </div>
          </div>

          <div>
            <div className={styles.readouts}>
              <div>
                <div className={styles.readoutV}>
                  {fmt(now.pv, 2)}
                  <span className={styles.readoutUnit}>MW</span>
                </div>
                <div className={styles.readoutL}>光伏出力</div>
              </div>
              <div>
                <div className={styles.readoutV}>
                  {fmt(now.load, 2)}
                  <span className={styles.readoutUnit}>MW</span>
                </div>
                <div className={styles.readoutL}>園區負荷</div>
              </div>
              <div>
                <div className={styles.readoutV}>
                  {fmt(Math.abs(now.batt), 2)}
                  <span className={styles.readoutUnit}>MW</span>
                </div>
                <div className={styles.readoutL}>儲能 · {battLabel}</div>
              </div>
              <div>
                <div className={styles.readoutV}>
                  {fmt(Math.abs(now.grid), 2)}
                  <span className={styles.readoutUnit}>MW</span>
                </div>
                <div className={styles.readoutL}>電網 · {gridLabel}</div>
              </div>
            </div>

            <div className={styles.control}>
              <input
                className={styles.range}
                type="range"
                min={0}
                max={23}
                step={1}
                value={hour}
                aria-label="選擇時刻"
                onChange={(event) => {
                  setPlaying(false);
                  setHour(Number(event.target.value));
                }}
              />
              <div className={styles.controlRow}>
                <span className={styles.controlClock}>{clock}</span>
                <button
                  type="button"
                  className={styles.controlBtn}
                  onClick={() => setPlaying((p) => !p)}
                  aria-pressed={playing}
                >
                  {playing ? "暫停" : "自動播放這一天"}
                </button>
              </div>
            </div>

            <div className={styles.log}>
              <span className={styles.logLabel}>{phase.label}</span>
              <p className={styles.logText}>{phase.text}</p>
              <span className={styles.logMetric}>{phase.metric}</span>
            </div>
          </div>
        </div>

        <p className={styles.assumptions}>{LAB.assumptions}</p>
      </div>
    </section>
  );
}




