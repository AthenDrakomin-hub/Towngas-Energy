"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/Shell";
import { BRAND, CARDS, CASES, CONTACT, NAV, STATS } from "./content";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { BusinessGrid } from "./BusinessGrid";
import { DispatchLab } from "./DispatchLab";
import { HeroCarousel } from "./HeroCarousel";
import { ArrowUpRight } from "./icons";
import { LanguageToggle } from "@/components/LanguageProvider";
import { useReducedMotion } from "./useReducedMotion";
import styles from "./brand.module.css";

const LOGO = "/brand/tse/towngas-energy-color.png";

function StatValue({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [animated, setAnimated] = useState<number | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const el = ref.current;
    if (!el) return;
    const target = Number(value.replace(/,/g, ""));
    if (!Number.isFinite(target)) return;

    let raf = 0;
    let io: IntersectionObserver | null = null;

    const run = () => {
      const started = performance.now();
      const duration = 900;
      const tick = (t: number) => {
        const p = Math.min(1, (t - started) / duration);
        setAnimated(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    if (!("IntersectionObserver" in window)) {
      run();
      return () => cancelAnimationFrame(raf);
    }

    io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        io?.disconnect();
        run();
      },
      { threshold: 0.4 },
    );
    io.observe(el);

    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, reduce]);

  const digits = value.includes(".") ? 1 : 0;
  const text =
    animated === null
      ? value
      : animated.toLocaleString("zh-Hant", {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        });

  return <span ref={ref}>{text}</span>;
}

export function BrandLanding() {
  const { data } = useSession();
  const me = data?.data ?? null;
  const platformHref = me ? "/signal" : "/login?next=%2Fsignal";
  const platformLabel = me ? "進入運營平台" : "登入 / 註冊";

  const reduce = useReducedMotion();
  const [solid, setSolid] = useState(false);
  const [anim, setAnim] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.classList.add("brand-landing-body");
    return () => document.body.classList.remove("brand-landing-body");
  }, []);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 72);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(`.${styles.reveal}`));
    if (reduce || !("IntersectionObserver" in window)) {
      nodes.forEach((node) => node.classList.add(styles.in));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add(styles.in);
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.12 },
    );

    nodes.forEach((node) => {
      const rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        node.classList.add(styles.in);
      } else {
        io.observe(node);
      }
    });

    setAnim(true);
    return () => io.disconnect();
  }, [reduce]);

  const mailHref = `mailto:${CONTACT.email}?subject=${encodeURIComponent(
    CONTACT.ctaMailSubject,
  )}&body=${encodeURIComponent(CONTACT.ctaMailBody.replace(/%0D%0A/g, "\n"))}`;

  return (
    <div className={styles.root} data-anim={anim ? "ready" : undefined}>
      <nav className={`${styles.nav} ${solid ? styles.navSolid : ""}`} aria-label="主導航">
        <div className={`${styles.wrap} ${styles.navBar}`}>
          <a className={styles.brand} href="#hero" aria-label={BRAND.name}>
            <img
              className={styles.logo}
              src={LOGO}
              alt={`${BRAND.name} ${BRAND.en}`}
              width={196}
              height={52}
            />
          </a>

          <div className={styles.navLinks}>
            {NAV.map((item) => {
              const icon: IconName = item.id === "business" ? "leaf" : item.id === "system" ? "bolt" : "building";
              return (
                <a key={item.id} className={styles.navLink} href={`#${item.id}`}>
                  <AppIcon name={icon} size={14} />
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className={styles.navMeta}>
            <LanguageToggle theme="light" />
            <span className={styles.navTicker}>{BRAND.ticker}</span>
            <button
              type="button"
              className={styles.navMenuBtn}
              aria-label={menuOpen ? "關閉導航選單" : "打開導航選單"}
              aria-expanded={menuOpen}
              aria-controls="mobile-site-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <AppIcon name={menuOpen ? "close" : "menu"} size={20} />
            </button>
            <a className={styles.navAction} href={platformHref}>
              {platformLabel}
            </a>
          </div>
        </div>
        {menuOpen ? (
          <div id="mobile-site-menu" className={styles.mobileMenu} aria-label="手機導航">
            {NAV.map((item) => {
              const icon: IconName = item.id === "business" ? "leaf" : item.id === "system" ? "bolt" : "building";
              return (
                <a
                  key={item.id}
                  className={styles.mobileMenuLink}
                  href={`#${item.id}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <AppIcon name={icon} size={17} />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        ) : null}
      </nav>

      <HeroCarousel ctaHref={platformHref} />

      <section className={styles.strip} aria-label="關鍵數據">
        <div className={styles.wrap}>
          <div className={styles.stripGrid}>
            {STATS.map((stat) => (
              <div key={stat.label} className={styles.stat}>
                <div className={styles.statValue}>
                  <StatValue value={stat.value} />
                  <span className={styles.statUnit}>{stat.unit}</span>
                </div>
                <div className={styles.statLabel}>{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="business" className={styles.section} aria-labelledby="business-title">
        <div className={styles.wrap}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="business-title">
              六大業務，把一座園區變成零碳智慧工業園區
            </h2>
            <p className={styles.sectionIntro}>
              園區是零碳的最小單元。港華能源以「零碳智慧工業園區」為核心場景，從能源基礎設施投資建設運營到能效、碳管理、綠電交易與資產托管，把六件事做成一條可以複製的鏈路；懸停或點擊卡片，看它們各自的讀數。
            </p>
          </div>

          <BusinessGrid />
        </div>
      </section>

      <DispatchLab />

      <section id="cases" className={styles.section} aria-labelledby="cases-title">
        <div className={styles.wrap}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle} id="cases-title">
              從一座園區，到一座城市
            </h2>
            <p className={styles.sectionIntro}>
              同一套源網荷儲的方法，落在不同的地方解決不同的問題：深圳把它做成城市級智能微網與虛擬電廠，馬鞍山把它做成 100.5 MWh 的用戶側儲能，銅陵把它做成源網荷儲一體化的零碳製造標杆。
            </p>
          </div>
        </div>

        <div className={styles.band}>
          {CASES.map((item) => (
            <div key={item.city} className={styles.panel}>
              <img
                className={styles.panelImg}
                src={item.src}
                alt={item.alt}
                width={1200}
                height={864}
                loading="lazy"
                decoding="async"
                style={{ objectPosition: item.position }}
              />
              <div className={styles.panelScrim} aria-hidden="true" />
              <div className={styles.panelText}>
                <p className={styles.panelCity}>{item.city}</p>
                <p className={styles.panelKind}>{item.title}</p>
                <p className={styles.panelDesc}>{item.text}</p>
                <p className={styles.panelKpi}>{item.kpi}</p>
              </div>
            </div>
          ))}
        </div>

      </section>

      <section className={styles.moment} aria-labelledby="moment-title">
        <img
          className={styles.momentBg}
          src="/hero/blueflame.jpg"
          alt="燃氣灶上穩定燃燒的藍色火焰"
          width={2560}
          height={1464}
          loading="lazy"
          decoding="async"
        />
        <div className={styles.momentScrim} aria-hidden="true" />
        <div className={styles.momentInner}>
          <h2 className={styles.momentTitle} id="moment-title">
            {CONTACT.ctaTitle}
          </h2>
          <p className={styles.momentText}>{CONTACT.ctaText}</p>
          <div className={styles.momentActions}>
            <a className={styles.cta} href={platformHref}>
              {platformLabel}
              <span className={styles.ctaArrow} aria-hidden="true">
                <ArrowUpRight size={18} />
              </span>
            </a>
            <a className={styles.ctaGhost} href={`mailto:${CONTACT.email}`}>
              聯絡我們
              <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <div className={styles.footTop}>
            <div className={styles.footBrand}>
              <div className={styles.footLogos}>
                <img
                  className={styles.footLogo}
                  src={LOGO}
                  alt={`${BRAND.name} ${BRAND.en}`}
                  width={196}
                  height={52}
                />
                <span className={styles.footLogoDivider} aria-hidden="true" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className={styles.footPartnerLogo}
                  src="/brand/tse/Towngas-Smart-Energy-Logo-TC.png"
                  alt="港華智慧能源 Towngas Smart Energy"
                  width={717}
                  height={128}
                />
              </div>
              <p className={styles.footTagline}>{BRAND.tagline}</p>
              <p className={styles.footSlogan}>{BRAND.slogan}</p>
            </div>

            <a className={styles.footCta} href={platformHref}>
              {platformLabel}
              <ArrowUpRight size={18} />
            </a>
          </div>

          <div className={styles.footGrid}>
            <div>
              <h3 className={styles.footH}>業務矩陣</h3>
              <ul className={styles.footList}>
                {CARDS.map((card) => (
                  <li key={card.id}>
                    <a href="#business">{card.tag}</a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className={styles.footH}>聯絡</h3>
              <ul className={styles.footList}>
                <li>
                  零碳業務與園區合作查詢：
                  <a href={mailHref}>{CONTACT.email}</a>
                </li>

                <li>地址：{CONTACT.address}</li>
              </ul>
            </div>

            <div>
              <h3 className={styles.footH}>關於</h3>
              <ul className={styles.footList}>
                <li>{BRAND.legalName}</li>
                <li>{BRAND.group}</li>
                <li>{BRAND.since}</li>
                <li>{BRAND.positioning}</li>
                <li>
                  <a href="/faq">幫助中心</a>
                </li>
                <li>
                  <a href={platformHref}>{platformLabel}</a>
                </li>
              </ul>
            </div>
          </div>


          <div className={styles.legal}>
            <span>© 2026 {BRAND.legalName} 版權所有。</span>
            <span>
              港華智慧能源股份代號 {BRAND.ticker} · <a href="/terms">免責聲明及使用條款</a> ·{" "}
              <a href="/privacy">隱私政策</a>
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}


