"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoginSequence } from "@/components/login/LoginSequence";
import { AppIcon } from "@/components/AppIcon";
import { safeNextPath } from "@/lib/safe-next";
import styles from "./login.module.css";

const COPY = {
  eyebrow: "TOWNGAS ENERGY",
  title: ["零碳智慧園區", "能源運營平台"],
  subtitle: "港華能源以綜能化、去碳化、數智化為戰略核心，讓每一度能量更智慧、更高效、更低「碳」。",
  features: [
    { title: "源網荷儲協同", desc: "分佈式光伏 · 儲能 · 充換電 · 多能聯供" },
    { title: "智慧能碳管理", desc: "能效管理 · 碳管理 · 綠電交易 · 資產托管" },
    { title: "數智化運營", desc: "碳汭星雲平台 · 負荷預測 · 智能調度" },
  ],
  stats: [
    { value: "24", label: "省 · 自治區 · 直轄市" },
    { value: "3,500+", label: "智慧能源項目" },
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

function IconPhone() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="7" y="2.5" width="10" height="19" rx="2.4" />
      <path d="M11 18.5h2" />
    </svg>
  );
}

function IconSms() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 5h16v11H8.5L4 20V5Z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </svg>
  );
}

type Intro = "idle" | "playing" | "fading" | "done";

const DEFAULT_SMS_INTERVAL = 60;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"sms" | "password">("sms");
  const [adminEntry, setAdminEntry] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ shown: boolean; key: number }>({ shown: false, key: 0 });
  const [cooling, setCooling] = useState(0);
  const [smsInterval, setSmsInterval] = useState(DEFAULT_SMS_INTERVAL);
  const [intro, setIntro] = useState<Intro>("playing");
  const [introMedia, setIntroMedia] = useState({
    src: "/login/intro.mp4",
    poster: "/login/intro-poster.jpg",
    portrait: false,
  });
  const codeRef = useRef<HTMLInputElement | null>(null);
  const introTimer = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  /** 讀取後端配置的短信發送間隔（mock 通道也共用該配置） */
  useEffect(() => {
    let alive = true;
    fetch("/api/config/public", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: { ok?: boolean; data?: { smsIntervalSec?: number } }) => {
        const value = Number(json?.data?.smsIntervalSec);
        if (alive && Number.isFinite(value) && value >= 5 && value <= 600) setSmsInterval(Math.floor(value));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  /** 進入管理後台時預設帳號密碼登入，立即收掉片頭 */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let next = "/signal";
    try {
      next = safeNextPath(params.get("next"));
    } catch {
      next = "/signal";
    }
    const isAdmin = next.startsWith("/admin");
    setAdminEntry(isAdmin);
    const wanted = params.get("mode");
    if (wanted === "password" || wanted === "sms") setMode(wanted);
    else setMode(isAdmin ? "password" : "sms");
    try {
      const saved = window.localStorage.getItem("tse.login.username");
      if (saved) setUsername(saved);
    } catch {
      /* 忽略 */
    }
  }, []);

  /** 重發倒數：冷卻期內按鈕鎖住，歸零後恢復可點 */
  useEffect(() => {
    if (cooling <= 0) return;
    const t = window.setInterval(() => {
      setCooling((v) => {
        if (v <= 1) {
          window.clearInterval(t);
          return 0;
        }
        return v - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooling]);

  /** 短信到達橫幅：停留 18 秒後自動收掉，避免擋住表單 */
  useEffect(() => {
    if (!banner.shown) return;
    const t = window.setTimeout(() => setBanner({ shown: false, key: banner.key }), 18_000);
    return () => window.clearTimeout(t);
  }, [banner]);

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
    let adminTarget = false;
    try {
      adminTarget = safeNextPath(params.get("next")).startsWith("/admin");
    } catch {
      adminTarget = false;
    }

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

    setIntro(!adminTarget && !off && !reduce && (force || !skippedRecently) ? "playing" : "done");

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

  const sendCode = async () => {
    if (sending || cooling > 0) return;
    setSending(true);
    setMsg(null);
    try {
      const res = await fetch("/api/auth/sms/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const json = await res.json().catch(() => null);
      if (json && json.data && json.data.sent) {
        const interval = Number(json.data.intervalSec);
        const nextInterval = Number.isFinite(interval) && interval >= 5 && interval <= 600 ? Math.floor(interval) : smsInterval;
        setDevCode(json.data.devCode ?? null);
        setBanner((b) => ({ shown: true, key: b.key + 1 }));
        setSmsInterval(nextInterval);
        setCooling(nextInterval);
      } else {
        setDevCode(null);
        setMsg(json?.data?.message ?? "發送失敗，請稍後重試");
      }
    } catch {
      setMsg("網絡異常，請檢查連接後重試");
    } finally {
      setSending(false);
    }
  };

  const resolveNext = (role: string) => {
    let nextPath = "/signal";
    try {
      nextPath = safeNextPath(new URLSearchParams(window.location.search).get("next"));
    } catch {
      nextPath = "/signal";
    }
    const staff = ["super", "admin", "ops", "finance"].includes(role);
    if (staff) return nextPath.startsWith("/admin") ? nextPath : "/admin";
    return nextPath.startsWith("/admin") ? "/signal" : nextPath;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);

    try {
      if (mode === "password") {
        const name = username.trim();
        if (!name || !password) return;
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username: name, password }),
        });
        const json = await res.json().catch(() => null);
        if (json && json.ok && json.data) {
          try {
            window.localStorage.setItem("tse.login.username", name);
          } catch {
            /* 忽略 */
          }
          router.push(resolveNext(json.data.role ?? "user"));
          router.refresh();
          return;
        }
        setMsg(json?.message ?? "帳號或密碼錯誤");
        return;
      }

      const res = await fetch("/api/auth/sms/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone, code }),
      });
      const json = await res.json().catch(() => null);

      if (json && json.ok && json.data) {
        try {
          window.localStorage.setItem("tse.login.phone", phone);
        } catch {
          /* 忽略 */
        }
        router.push(resolveNext(json.data.role ?? "user"));
        router.refresh();
        return;
      }
      setMsg(json?.message ?? "驗證失敗，請檢查手機號或驗證碼");
    } catch {
      setMsg("網絡異常，請檢查連接後重試");
    } finally {
      setBusy(false);
    }
  };

  const maskedPhone = phone.length === 11 ? `${phone.slice(0, 3)}****${phone.slice(7)}` : phone;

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
          <img className={styles.mark} src="/brand/tse/mark-energy.png" alt="" width={62} height={52} />
          <span className={styles.brandText}>
            <b>港華能源</b>
            <i>Towngas Energy</i>
          </span>
        </div>
        <div className={styles.topMeta}>
          <a href="/faq"><AppIcon name="book" size={14} />幫助中心</a>
          <span aria-hidden="true">|</span>
          <a href="/"><AppIcon name="external" size={14} />返回官網</a>
        </div>
      </header>

      {/* 模擬短信到達橫幅 */}
      {banner.shown && devCode ? (
        <div className={styles.smsBanner} key={banner.key} role="status" aria-live="polite">
          <span className={styles.smsIcon}>
            <IconSms />
          </span>
          <div className={styles.smsBody}>
            <p className={styles.smsTitle}>新短信 · 驗證碼通知</p>
            <p className={styles.smsText}>
              【港華能源】您的驗證碼是 <b>{devCode}</b>，5 分鐘內有效，請勿泄露。
            </p>
            <p className={styles.smsMeta}>{maskedPhone || phone} · 剛剛</p>
          </div>
          <button
            type="button"
            className={styles.smsClose}
            aria-label="關閉通知"
            onClick={() => setBanner({ shown: false, key: banner.key })}
          >
            ×
          </button>
        </div>
      ) : null}

      <div className={styles.grid}>
        <div className={styles.globeWrap} aria-hidden="true">
          <span className={styles.orbHalo} />
          <span className={styles.orbRing} />
          <span className={`${styles.orbRing} ${styles.orbRing2}`} />
          <img className={styles.orb} src="/login/globe.png" alt="" width={900} height={900} />
          {intro === "done" ? <LoginSequence className={styles.sequence} /> : null}
          <div className={styles.beats}>
            <span className={styles.beatA}>佈局全國 24 個省 · 自治區 · 直轄市</span>
            <span className={styles.beatB}>超過 3,500 個智慧能源項目</span>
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

        <section className={styles.cardWrap} aria-label="登入">
          <form className={styles.card} onSubmit={submit}>
            <div className={styles.tabs} role="tablist" aria-label="登入方式">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "sms"}
                className={`${styles.tab} ${mode === "sms" ? styles.tabOn : ""}`}
                onClick={() => {
                  setMode("sms");
                  setMsg(null);
                }}
              >
                手機驗證碼
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "password"}
                className={`${styles.tab} ${mode === "password" ? styles.tabOn : ""}`}
                onClick={() => {
                  setMode("password");
                  setMsg(null);
                }}
              >
                {adminEntry ? "管理員登入" : "帳號密碼"}
              </button>
              <span className={`${styles.tabBar} ${mode === "password" ? styles.tabBarRight : ""}`} aria-hidden="true" />
            </div>

            <h2 className={styles.cardTitle}>
              {mode === "password" ? (adminEntry ? "管理員登入" : "帳號密碼登入") : "歡迎登入"}
            </h2>
            <p className={styles.cardSub}>
              {mode === "password"
                ? adminEntry
                  ? "請使用管理員帳號與密碼登入港華能源管理後台"
                  : "請輸入平台帳號與密碼登入"
                : "手機號驗證後即可接入港華能源零碳智慧工業園區能源運營平台，未註冊的手機會自動建立帳號"}
            </p>

            {mode === "password" ? (
              <>
                <label className={styles.field}>
                  <span className={styles.fieldIcon}>
                    <AppIcon name="user" size={18} />
                  </span>
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder={adminEntry ? "請輸入管理員帳號" : "請輸入帳號"}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.slice(0, 64))}
                    required
                    maxLength={64}
                  />
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldIcon}>
                    <AppIcon name="shield" size={18} />
                  </span>
                  <input
                    type={showPwd ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="請輸入密碼"
                    value={password}
                    onChange={(e) => setPassword(e.target.value.slice(0, 128))}
                    required
                    maxLength={128}
                  />
                  <button
                    type="button"
                    className={styles.eyeBtn}
                    aria-label={showPwd ? "隱藏密碼" : "顯示密碼"}
                    onClick={() => setShowPwd((v) => !v)}
                  >
                    <AppIcon name={showPwd ? "eyeOff" : "eye"} size={17} />
                  </button>
                </label>

                <button
                  className={styles.submit}
                  type="submit"
                  disabled={busy || !username.trim() || !password}
                >
                  {busy ? "登入中…" : adminEntry ? "登入管理後台" : "登入"}
                  <span aria-hidden="true">→</span>
                </button>
              </>
            ) : (
              <>
                <label className={styles.field}>
                  <span className={styles.fieldIcon}>
                    <IconPhone />
                  </span>
                  <input
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    inputMode="numeric"
                    placeholder="請輸入 11 位手機號"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 11))}
                    required
                    minLength={11}
                    maxLength={11}
                  />
                </label>

                <div className={styles.codeRow}>
                  <label className={styles.field}>
                    <span className={styles.fieldIcon}>
                      <IconSms />
                    </span>
                    <input
                      ref={codeRef}
                      type="text"
                      name="code"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      placeholder="驗證碼"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                      minLength={6}
                    />
                  </label>
                  <button
                    type="button"
                    className={styles.codeBtn}
                    onClick={sendCode}
                    disabled={sending || cooling > 0 || phone.length !== 11}
                  >
                    {cooling > 0 ? `${cooling}s 重發` : sending ? "發送中…" : "發送驗證碼"}
                  </button>
                </div>
                <p style={{ margin: "6px 2px 0", fontSize: 11, opacity: 0.65, textAlign: "right" }}>
                  模擬短信通道 · 每 {smsInterval} 秒可重發
                </p>

                <button className={styles.submit} type="submit" disabled={busy || code.length !== 6}>
                  {busy ? "處理中…" : "驗證並登入"}
                  <span aria-hidden="true">→</span>
                </button>
              </>
            )}

            <p className={styles.error} role="alert">
              {msg ?? ""}
            </p>

            <p className={styles.legal}>
              登入即表示同意
              <a href="/terms">《用戶協議》</a>和<a href="/privacy">《隱私政策》</a>
            </p>
          </form>
        </section>
      </div>

      <footer className={styles.foot}>
        © 2026 Towngas Energy. All Rights Reserved. 港華能源投資有限公司
      </footer>
    </div>
  );
}
