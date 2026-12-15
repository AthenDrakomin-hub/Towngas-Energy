"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, TouchEvent } from "react";
import { HERO_CTA, HERO_LINES, HERO_SUB, SLIDES } from "./content";
import { ArrowUpRight } from "./icons";
import { useReducedMotion } from "./useReducedMotion";
import styles from "./brand.module.css";

const AUTOPLAY_MS = 7000;

export function HeroCarousel({ ctaHref }: { ctaHref: string }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();

  const remaining = useRef(AUTOPLAY_MS);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback((next: number) => {
    setIndex(((next % SLIDES.length) + SLIDES.length) % SLIDES.length);
  }, []);

  const select = useCallback(
    (next: number) => {
      remaining.current = AUTOPLAY_MS;
      go(next);
    },
    [go],
  );

  // 每张图重新计时
  useEffect(() => {
    remaining.current = AUTOPLAY_MS;
  }, [index]);

  // 自动播放：暂停时记下剩余时间，恢复后接着走
  useEffect(() => {
    if (paused || reduce) return;
    const started = Date.now();
    const id = window.setTimeout(() => go(index + 1), remaining.current);
    return () => {
      window.clearTimeout(id);
      remaining.current = Math.max(1400, remaining.current - (Date.now() - started));
    };
  }, [paused, index, reduce, go]);

  // 切到后台标签页时停住
  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      select(index + 1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      select(index - 1);
    }
  };

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    const t = event.touches[0];
    touch.current = { x: t.clientX, y: t.clientY };
  };

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = touch.current;
    if (!start) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    touch.current = null;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy)) return;
    select(dx < 0 ? index + 1 : index - 1);
  };

  return (
    <section
      id="hero"
      className={styles.hero}
      aria-label="港華能源零碳智慧工業園區業務場景"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={styles.heroStage}>
        {SLIDES.map((slide, i) => (
          <div
            key={slide.id}
            className={`${styles.slide} ${i === index ? styles.slideOn : ""}`}
            aria-hidden={i !== index}
          >
            <img
              className={styles.slideImg}
              src={slide.src}
              alt={slide.alt}
              width={1920}
              height={1280}
              style={{ objectPosition: slide.position }}
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : "auto"}
              decoding="async"
            />
          </div>
        ))}
        <div className={styles.scrim} aria-hidden="true" />
      </div>

      <div className={styles.heroFoot}>
        <h1 className={styles.heroTitle} key={index}>
          {HERO_LINES.map((line, i) => (
            <span
              key={line}
              className={`${styles.line} ${i > 0 ? styles.lineMid : styles.hl}`}
              style={{ "--d": `${i * 80}ms` } as CSSProperties}
            >
              {line}
            </span>
          ))}
        </h1>

        <p className={styles.heroSub} key={`sub-${index}`}>
          {HERO_SUB}
        </p>

        <div className={styles.heroActions} key={`act-${index}`}>
          <a className={styles.cta} href={ctaHref}>
            {HERO_CTA}
            <span className={styles.ctaArrow} aria-hidden="true">
              <ArrowUpRight size={18} />
            </span>
          </a>
        </div>
      </div>

      <p className={styles.heroCaption} aria-live="polite">
        {SLIDES[index].caption}
      </p>

      <div className={styles.segments} data-paused={paused} aria-label="切換場景">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            className={`${styles.seg} ${i === index ? styles.segOn : ""}`}
            aria-label={`${i + 1} / ${SLIDES.length}：${slide.caption}`}
            aria-current={i === index}
            onClick={() => select(i)}
          >
            <span className={styles.segFill} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}



