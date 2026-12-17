"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LoginSequence } from "@/components/login/LoginSequence";
import { AppIcon } from "@/components/AppIcon";
import { LanguageToggle } from "@/components/LanguageProvider";
import { formatSmsCodeMessage } from "@/lib/sms-template";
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
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ shown: boolean; key: number }>({ shown: false, key: 0 });
  const [smsStatus, setSmsStatus] = useState<"idle" | "arriving" | "arrived" | "verifying" | "verified">("idle");
  const [cooling, setCooling] = useState(0);
  const [smsInterval, setSmsInterval] = useState(DEFAULT_SMS_INTERVAL);
  const [intro, setIntro] = useState<Intro>("playing");
  const [introMedia, setIntroMedia] = useState({
    src: "/login/intro.mp4",
    poster: "/login/intro-poster.jpg",
    portrait: false,
  });
  const phoneRef = useRef<HTMLInputElement | null>(null);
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

  /** 記住上次登入的手機號，方便一鍵重新登入 */
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("tse.login.phone") ?? "";
      const digits = saved.replace(/\D/g, "").slice(0, 11);
      if (digits.length === 11) setPhone(digits);
    } catch {
      /* localStorage 不可用時忽略 */
    }
  }, []);

  /** 片頭結束後自動聚焦手機號（已記住號碼則聚焦驗證碼） */
  useEffect(() => {
    if (intro !== "done") return;
    const timer = window.setTimeout(() => {
      if (phone.length === 11) codeRef.current?.focus();
      else phoneRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro]);

  /** 管理後台使用獨立登入入口，客戶端不處理 /admin 回跳 */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let next = "/signal";
    try {
      next = safeNextPath(params.get("next"));
    } catch {
      next = "/signal";
    }
    if (next.startsWith("/admin")) {
      router.replace(`/admin/login?next=${encodeURIComponent(next)}`);
    }
  }, [router]);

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
      window.localStorage.setItem("tse.intro.seen", "1");
    } catch {
      /* 私隱模式下儲存可能被禁用 */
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
    let seenBefore = false;
    try {
      if (force) {
        window.sessionStorage.removeItem("tse.intro.skipUntil");
        window.localStorage.removeItem("tse.intro.seen");
      } else {
        skippedRecently = Number(window.sessionStorage.getItem("tse.intro.skipUntil") ?? 0) > Date.now();
        seenBefore = window.localStorage.getItem("tse.intro.seen") === "1";
      }
    } catch {
      skippedRecently = false;
    }

    setIntro(!adminTarget && !off && !reduce && (force || (!skippedRecently && !seenBefore)) ? "playing" : "done");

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
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setMsg(phone.length === 11 ? "請輸入正確的手機號碼" : "請輸入手機號碼");
      return;
    }
    setSending(true);
    setMsg(null);
    setSmsStatus("arriving");
    setBanner((b) => ({ ...b, shown: false }));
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
        // 模拟短信到达手机的短延迟，避免验证码与通知瞬间闪现
        await new Promise((resolve) => window.setTimeout(resolve, 700));
        setDevCode(json.data.devCode ?? null);
        setBanner((b) => ({ shown: true, key: b.key + 1 }));
        setSmsStatus("arrived");
        setSmsInterval(nextInterval);
        setCooling(nextInterval);
        try {
          window.localStorage.setItem("tse.login.phone", phone);
        } catch {
          /* ignore */
        }
      } else {
        setDevCode(null);
        setSmsStatus("idle");
        setMsg(json?.data?.message ?? "發送失敗，請稍後重試");
      }
    } catch {
      setSmsStatus("idle");
      setMsg("網絡異常，請檢查連接後重試");
    } finally {
      setSending(false);
    }
  };

  const resolveNext = () => {
    let nextPath = "/signal";
    try {
      nextPath = safeNextPath(new URLSearchParams(window.location.search).get("next"));
    } catch {
      nextPath = "/signal";
    }
    return nextPath.startsWith("/admin") ? "/signal" : nextPath;
  };

  const verifyWithCode = async (codeToUse: string) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);

    try {
      const res = await fetch("/api/auth/sms/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone, code: codeToUse }),
      });
      const json = await res.json().catch(() => null);

      if (json && json.ok && json.data) {
        setSmsStatus("verified");
        setMsg("验证成功，正在登录…");
        try {
          window.localStorage.setItem("tse.login.phone", phone);
        } catch {
          /* 忽略 */
        }
        queryClient.setQueryData(["session"], {
          ok: true,
          data: {
            id: json.data.id,
            nickname: json.data.nickname ?? "",
            role: json.data.role ?? "user",
            username: json.data.username ?? "",
            balance: json.data.balance ?? 0,
          },
        });
        await new Promise((resolve) => window.setTimeout(resolve, 650));
        router.push(resolveNext());
        router.refresh();
        return;
      }
      setMsg(json?.message ?? "驗證失敗，請檢查手機號或驗證碼");
      setSmsStatus((prev) => (prev === "verifying" || prev === "verified" ? "arrived" : prev));
    } catch {
      setMsg("網絡異常，請檢查連接後重試");
      setSmsStatus((prev) => (prev === "verifying" ? "arrived" : prev));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void verifyWithCode(code);
  };

  const confirmSms = async () => {
    if (!devCode || busy || smsStatus === "verifying" || smsStatus === "verified") return;
    setCode(devCode);
    setSmsStatus("verifying");
    // 先让验证码在输入框中可见，再进入校验
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    void verifyWithCode(devCode);
  };

  const maskedPhone = phone.length === 11 ? `${phone.slice(0, 3)}****${phone.slice(7)}` : phone;

  return (
    <div className={styles.root}>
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
          <LanguageToggle theme="dark" />
          <a href="/faq" target="_blank" rel="noreferrer"><AppIcon name="book" size={14} />幫助中心</a>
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
            <p className={styles.smsTitle}>短信通知 · 港华能源</p>
            <p className={styles.smsText}>{formatSmsCodeMessage(devCode)}</p>
            <p className={styles.smsMeta}>
              {maskedPhone || phone} · 刚刚
              {smsStatus === "verifying" ? " · 正在校验验证码…" : smsStatus === "verified" ? " · 验证成功" : ""}
            </p>
            <button
              type="button"
              className={styles.smsConfirm}
              onClick={() => void confirmSms()}
              disabled={busy || smsStatus === "verifying" || smsStatus === "verified"}
            >
              {smsStatus === "verified"
                ? "验证成功，正在进入平台…"
                : smsStatus === "verifying" || busy
                  ? "正在校验验证码…"
                  : "填入验证码并验证"}
            </button>
          </div>
          {smsStatus !== "verifying" && smsStatus !== "verified" ? (
            <button
              type="button"
              className={styles.smsClose}
              aria-label="關閉通知"
              onClick={() => {
                setBanner({ shown: false, key: banner.key });
                setSmsStatus("idle");
              }}
            >
              ×
            </button>
          ) : null}
        </div>
      ) : null}

      <div className={styles.grid}>
        <div className={styles.globeWrap} aria-hidden="true">
          <span className={styles.orbHalo} />
          <span className={styles.orbRing} />
          <span className={`${styles.orbRing} ${styles.orbRing2}`} />
          <img className={styles.orb} src="/login/globe.png" alt="" width={900} height={900} />
          {intro === "done" ? <LoginSequence className={styles.sequence} /> : null}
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
            <h2 className={styles.cardTitle}>歡迎登入</h2>
            <p className={styles.cardSub}>驗證手機號，登入港華能源零碳智慧園區運營平台</p>

            <label className={styles.field}>
              <span className={styles.fieldIcon}>
                <IconPhone />
              </span>
              <input
                ref={phoneRef}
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
            <button className={styles.submit} type="submit" disabled={busy || code.length !== 6}>
              {busy ? "處理中…" : "驗證並登入"}
              <span aria-hidden="true">→</span>
            </button>

            <p className={styles.accountHint}>
              <AppIcon name="spark" size={12} />
              未註冊手機號驗證後自動開戶，賬戶額度由後台審核入金後發放
            </p>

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
