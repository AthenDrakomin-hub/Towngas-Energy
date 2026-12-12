"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoginSequence } from "@/components/login/LoginSequence";
import styles from "./login.module.css";

const COPY = {
  eyebrow: "TOWNGAS SMART ENERGY",
  title: ["一站式", "智慧能源系統"],
  subtitle: "讓每一度能量更智慧、更高效、更低「碳」。",
  features: [
    { title: "實時監測", desc: "全景掌握能源運行狀態" },
    { title: "智能分析", desc: "數據驅動，決策更快" },
    { title: "在線服務", desc: "數據跑通，協同更順" },
  ],
  stats: [
    { value: "25+", label: "覆蓋省級地區" },
    { value: "3,000+", label: "工業客戶" },
    { value: "128", label: "零碳智慧工業園區" },
  ],
};

function IconMonitor() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12h4l2-6 3 12 2.5-7 2 4H22" />
    </svg>
  );
}

function IconAnalyse() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 17l5-6 4 3 5-8" />
      <path d="M17 6h4v4" />
    </svg>
  );
}

function IconService() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}

function IconUser() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

function IconLock() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function IconEye({ off }: { off: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.6" />
      {off ? <path d="M3 21 21 3" /> : null}
    </svg>
  );
}

type Mode = "login" | "register";
type Intro = "idle" | "playing" | "fading" | "done";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [intro, setIntro] = useState<Intro>("playing");
  const [introMedia, setIntroMedia] = useState({
    src: "/login/intro.mp4",
    poster: "/login/intro-poster.jpg",
    portrait: false,
  });
  const introTimer = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  /**
   * 收掉片頭。只有「用戶主動跳過」「視頻沒播起來」才記住 10 分鐘；
   * 正常播完不記，所以重新整理 / 強制刷新都會再放一次。
   * `?intro=1` 強制播放，`?intro=0` 直接跳過。
   */
  const endIntro = useCallback((skipped = false) => {
    setIntro((prev) => (prev === "playing" ? "fading" : prev));
    try {
      if (skipped) {
        window.sessionStorage.setItem("tse.intro.skipUntil", String(Date.now() + 10 * 60_000));
      }
    } catch {
      /* 私隱模式下 sessionStorage 可能被禁用 */
    }
    if (introTimer.current) window.clearTimeout(introTimer.current);
    introTimer.current = window.setTimeout(() => setIntro("done"), 760);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const force = params.get("intro") === "1";
    const off = params.get("intro") === "0";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const portrait = window.innerHeight > window.innerWidth;

    setIntroMedia(
      portrait
        ? {
            src: "/login/intro-portrait.mp4",
            poster: "/login/intro-portrait-poster.jpg",
            portrait: true,
          }
        : { src: "/login/intro.mp4", poster: "/login/intro-poster.jpg", portrait: false },
    );

    let skippedRecently = false;
    try {
      if (force) window.sessionStorage.removeItem("tse.intro.skipUntil");
      else skippedRecently = Number(window.sessionStorage.getItem("tse.intro.skipUntil") ?? 0) > Date.now();
    } catch {
      skippedRecently = false;
    }

    setIntro(!off && !reduce && (force || !skippedRecently) ? "playing" : "done");

    return () => {
      if (introTimer.current) window.clearTimeout(introTimer.current);
    };
  }, []);

  // 看門狗：片頭絕不能把登入框困住
  // 1. 2.2 秒內視頻還沒真正開播（自動播放被攔、網速太慢）→ 直接收掉
  // 2. 9.5 秒硬上限（片長 7.9 秒 + 淡出）
  useEffect(() => {
    if (intro !== "playing") return;
    const guard = window.setTimeout(() => {
      const video = videoRef.current;
      if (!video || video.paused || video.readyState < 2) endIntro(true);
    }, 2200);
    const cap = window.setTimeout(() => endIntro(true), 9500);
    return () => {
      window.clearTimeout(guard);
      window.clearTimeout(cap);
    };
  }, [intro, endIntro]);

  useEffect(() => {
    if (intro !== "playing") return;
    const onKey = () => endIntro(true);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [intro, endIntro]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("tse.login.username");
      if (saved) {
        setUsername(saved);
        setRemember(true);
      }
    } catch {
      /* 私隱模式下 localStorage 可能被禁用 */
    }
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password, nickname }),
      });

      let json: {
        ok?: boolean;
        message?: string;
        data?: { role?: string; nickname?: string };
      } | null = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }

      if (!json) {
        setMsg(
          res.ok
            ? "回應格式異常，請稍後再試"
            : `服務暫時不可用（HTTP ${res.status}），請稍後再試`,
        );
        return;
      }

      if (json.ok) {
        try {
          if (remember) window.localStorage.setItem("tse.login.username", username);
          else window.localStorage.removeItem("tse.login.username");
        } catch {
          /* 忽略 */
        }
        const role = json.data?.role ?? "user";
        const staff = ["super", "admin", "ops", "finance"].includes(role);
        router.push(staff ? "/admin" : "/signal");
        router.refresh();
        return;
      }
      setMsg(json.message ?? "帳號或密碼不正確");
    } catch {
      setMsg("網絡異常，請檢查連接後重試");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.root} lang="zh-Hant-HK">
      <div className={styles.aurora} aria-hidden="true" />

      {intro === "playing" || intro === "fading" ? (
        <div
          className={`${styles.intro} ${intro === "fading" ? styles.introFade : ""}`}
          onClick={() => endIntro(true)}
          role="presentation"
        >
          <video
            key={introMedia.src}
            ref={videoRef}
            className={`${styles.introVideo} ${introMedia.portrait ? styles.introVideoPortrait : ""}`}
            src={introMedia.src}
            poster={introMedia.poster}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={() => endIntro(false)}
            onError={() => endIntro(true)}
          />
          <button
            type="button"
            className={styles.introSkip}
            onClick={(e) => {
              e.stopPropagation();
              endIntro(true);
            }}
          >
            跳過
          </button>
        </div>
      ) : null}

      <header className={styles.topbar}>
        <div className={styles.brand}>
          <img className={styles.mark} src="/brand/tse/mark.png" alt="" width={80} height={80} />
          <span className={styles.brandText}>
            <b>港華智慧能源</b>
            <i>Towngas Smart Energy</i>
          </span>
        </div>
        <div className={styles.topMeta}>
          <a href="/faq">幫助中心</a>
          <span aria-hidden="true">|</span>
          <a href="/">返回官網</a>
        </div>
      </header>

      <div className={styles.grid}>
        <div className={styles.globeWrap} aria-hidden="true">
          <span className={styles.orbHalo} />
          <span className={styles.orbRing} />
          <span className={`${styles.orbRing} ${styles.orbRing2}`} />
          <img className={styles.orb} src="/login/globe.png" alt="" width={900} height={900} />
          {intro === "done" ? <LoginSequence className={styles.sequence} /> : null}
          <div className={styles.beats}>
            <span className={styles.beatA}>覆蓋全國 25+ 省級地區</span>
            <span className={styles.beatB}>服務超 3,000+ 工業客戶</span>
            <span className={styles.beatC}>落實發展 128 個零碳智慧工業園區</span>
          </div>
        </div>

        <section className={styles.copy}>
          <p className={styles.eyebrow}>{COPY.eyebrow}</p>
          <h1 className={styles.title}>
            <span>{COPY.title[0]}</span>
            <span className={styles.titleAccent}>{COPY.title[1]}</span>
          </h1>
          <p className={styles.subtitle}>{COPY.subtitle}</p>

          <ul className={styles.features}>
            {COPY.features.map((item, i) => (
              <li key={item.title} className={styles.feature}>
                <span className={styles.featureIcon}>
                  {i === 0 ? <IconMonitor /> : i === 1 ? <IconAnalyse /> : <IconService />}
                </span>
                <span className={styles.featureTitle}>{item.title}</span>
                <span className={styles.featureDesc}>{item.desc}</span>
              </li>
            ))}
          </ul>

          <div className={styles.stats}>
            {COPY.stats.map((stat) => (
              <div key={stat.label} className={styles.stat}>
                <span className={styles.statValue}>{stat.value}</span>
                <span className={styles.statLabel}>{stat.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.cardWrap} aria-label={mode === "login" ? "登入" : "註冊"}>
          <form className={styles.card} onSubmit={submit}>
            <div className={styles.tabs} role="tablist" aria-label="登入或註冊">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={`${styles.tab} ${mode === "login" ? styles.tabOn : ""}`}
                onClick={() => {
                  setMode("login");
                  setMsg(null);
                }}
              >
                登入
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={`${styles.tab} ${mode === "register" ? styles.tabOn : ""}`}
                onClick={() => {
                  setMode("register");
                  setMsg(null);
                }}
              >
                註冊
              </button>
              <span
                className={`${styles.tabBar} ${mode === "register" ? styles.tabBarRight : ""}`}
                aria-hidden="true"
              />
            </div>

            <h2 className={styles.cardTitle}>{mode === "login" ? "歡迎登入" : "建立帳號"}</h2>
            <p className={styles.cardSub}>
              {mode === "login"
                ? "登入港華智慧能源一站式智慧能源系統"
                : "註冊後即可接入能源交易平台"}
            </p>

            <label className={styles.field}>
              <span className={styles.fieldIcon}>
                <IconUser />
              </span>
              <input
                type="text"
                name="username"
                autoComplete="username"
                placeholder="請輸入手機號 / 用戶名"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </label>

            {mode === "register" ? (
              <label className={styles.field}>
                <span className={styles.fieldIcon}>
                  <IconUser />
                </span>
                <input
                  type="text"
                  name="nickname"
                  autoComplete="nickname"
                  placeholder="請輸入暱稱"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </label>
            ) : null}

            <label className={styles.field}>
              <span className={styles.fieldIcon}>
                <IconLock />
              </span>
              <input
                type={showPwd ? "text" : "password"}
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="請輸入密碼"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className={styles.eyeBtn}
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? "隱藏密碼" : "顯示密碼"}
                aria-pressed={showPwd}
              >
                <IconEye off={showPwd} />
              </button>
            </label>

            {mode === "login" ? (
              <div className={styles.row}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  記住帳號
                </label>
                <a className={styles.link} href="/forgot">
                  忘記密碼？
                </a>
              </div>
            ) : (
              <div className={styles.row}>
                <span className={styles.check}>密碼不少於 6 位</span>
              </div>
            )}

            <button className={styles.submit} type="submit" disabled={busy}>
              {busy ? "處理中…" : mode === "login" ? "登入" : "註冊"}
              <span aria-hidden="true">→</span>
            </button>

            <p className={styles.error} role="alert">
              {msg ?? ""}
            </p>

            <p className={styles.hint}>
              {mode === "login" ? "還沒有帳號？" : "已經有帳號？"}
              <button
                type="button"
                className={styles.link}
                style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setMsg(null);
                }}
              >
                {mode === "login" ? "立即註冊" : "返回登入"}
              </button>
            </p>

            <p className={styles.legal}>
              登入即表示同意
              <a href="/terms">《用戶協議》</a>和<a href="/privacy">《隱私政策》</a>
            </p>
          </form>
        </section>
      </div>

      <footer className={styles.foot}>
        © 2026 Towngas Smart Energy. All Rights Reserved. 港華智慧能源有限公司
      </footer>
    </div>
  );
}
