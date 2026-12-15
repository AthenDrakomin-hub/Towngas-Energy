"use client";

import { useMemo, useState } from "react";
import { CARDS } from "./content";
import type { Card } from "./content";
import { areaPath, curvePath, fmt, pointAt, valuesOf } from "./energy";
import type { CurveKey } from "./energy";
import { ArrowUpRight } from "./icons";
import styles from "./brand.module.css";

const SPARK_W = 220;
const SPARK_H = 44;

function Spark({ curve }: { curve: CurveKey }) {
  const { line, area } = useMemo(() => {
    const values = valuesOf(curve);
    return {
      line: curvePath(values, SPARK_W, SPARK_H, 4),
      area: areaPath(values, SPARK_W, SPARK_H),
    };
  }, [curve]);

  return (
    <svg
      className={styles.spark}
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path className={styles.sparkFill} d={area} />
      <path className={styles.sparkLine} d={line} />
    </svg>
  );
}

function Kpis({ card }: { card: Card }) {
  return (
    <span className={styles.kpiRow}>
      {card.kpis.map((kpi) => (
        <span key={kpi.l}>
          <b className={styles.kpiV}>{kpi.v}</b>
          <span className={styles.kpiL}>{kpi.l}</span>
        </span>
      ))}
    </span>
  );
}

/** 智慧平台卡片：不铺照片，给一块真实界面片段 */
function PlatformPanel({ card }: { card: Card }) {
  const now = pointAt(19);
  return (
    <span className={styles.panelDash}>
      <span className={styles.panelDashHead}>
        <span>零碳智慧園區 · 今日</span>
        <span>碳汭星雲 · 預測運行中</span>
      </span>
      <Spark curve="grid" />
      <span className={styles.panelRows}>
        <span className={styles.panelRow}>
          <span>負荷預測 19:00</span>
          <b>{fmt(now.load, 2)} MW</b>
        </span>
        <span className={styles.panelRow}>
          <span>電力現貨價</span>
          <b>{fmt(now.price, 2)} 元</b>
        </span>
        <span className={styles.panelRow}>
          <span>儲能荷電狀態</span>
          <b>{Math.round(now.soc * 100)}%</b>
        </span>
      </span>
    </span>
  );
}

export function BusinessGrid() {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className={styles.grid}>
      {CARDS.map((card) => {
        const open = openId === card.id;
        return (
          <button
            key={card.id}
            type="button"
            className={`${styles.card} ${open ? styles.cardOn : ""} ${styles.reveal}`}
            aria-expanded={open}
            aria-controls={`card-detail-${card.id}`}
            onClick={() => setOpenId(open ? null : card.id)}
          >
            {card.panel ? (
              <span className={styles.panelCardBody}>
                <PlatformPanel card={card} />
                <span className={styles.cardBody}>
                  <span className={styles.cardTag}>{card.tag}</span>
                  <span className={styles.cardTitle}>{card.title}</span>
                  <span className={styles.cardDesc}>{card.desc}</span>
                  <span className={styles.cardShort}>{card.short}</span>
                </span>
              </span>
            ) : (
              <>
                <img
                  className={styles.cardImg}
                  src={card.image}
                  alt={card.alt ?? ""}
                  width={1200}
                  height={800}
                  loading="lazy"
                  decoding="async"
                />
                <span className={styles.cardScrim} aria-hidden="true" />
                <span className={styles.cardBody}>
                  <span className={styles.cardTag}>{card.tag}</span>
                  <span className={styles.cardTitle}>{card.title}</span>
                  <span className={styles.cardDesc}>{card.desc}</span>
                  <span className={styles.cardShort}>{card.short}</span>
                </span>
              </>
            )}

            <span className={styles.cardArrow} aria-hidden="true">
              <ArrowUpRight size={20} />
            </span>

            <span className={styles.cardReveal} id={`card-detail-${card.id}`}>
              <Kpis card={card} />
              <span className={styles.cardNote}>{card.note}</span>
              <Spark curve={card.curve} />
            </span>
          </button>
        );
      })}
    </div>
  );
}


