"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/Shell";
import styles from "./support-widget.module.css";

type Message = {
  id: number;
  senderRole: string;
  content: string;
  createdAt: string;
};

type SupportData = {
  conversation: { id: number; status: string } | null;
  messages: Message[];
};

const VISITOR_KEY = "tse.support.visitor";

function getVisitorKey(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const key =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(VISITOR_KEY, key);
    return key;
  } catch {
    return `v-${Date.now()}`;
  }
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const HIDDEN_PREFIXES = ["/admin", "/faq", "/terms", "/privacy"];
const SEEN_KEY = "tse.support.seen";

const QUICK_QUESTIONS = [
  { label: "登录 / 验证码", text: "我想咨询登录和验证码问题" },
  { label: "平台额度", text: "我想了解平台额度的使用规则" },
  { label: "竞标规则", text: "请介绍能源板块竞标的规则" },
  { label: "实名认证", text: "我想咨询实名认证流程" },
];

export function SupportWidget() {
  const pathname = usePathname();
  const sessionQ = useSession();
  const loggedIn = Boolean(sessionQ.data?.data);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<SupportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const hidden = !pathname || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));

  const markSeen = useCallback((messages: Message[]) => {
    const maxId = messages.reduce((max, m) => Math.max(max, m.id), 0);
    if (maxId > 0) {
      try {
        window.localStorage.setItem(SEEN_KEY, String(maxId));
      } catch {
        /* ignore */
      }
    }
    setUnread(0);
  }, []);

  const load = useCallback(
    async (markRead = false) => {
      try {
        const res = await fetch("/api/support", {
          headers: { "x-support-visitor": getVisitorKey() },
          cache: "no-store",
        });
        const json = (await res.json()) as { ok: boolean; data?: SupportData };
        if (!json.ok || !json.data) return;
        setData(json.data);
        const messages = json.data.messages ?? [];
        if (markRead) {
          markSeen(messages);
        } else {
          let seen = 0;
          try {
            seen = Number(window.localStorage.getItem(SEEN_KEY) || 0);
          } catch {
            seen = 0;
          }
          setUnread(messages.filter((m) => m.senderRole === "support" && m.id > seen).length);
        }
      } catch {
        /* 网络异常时保持当前消息 */
      }
    },
    [markSeen],
  );

  useEffect(() => {
    if (hidden) return;
    if (open) setLoading(true);
    void load(open).finally(() => setLoading(false));
    const timer = window.setInterval(() => void load(open), open ? 4000 : 20000);
    return () => window.clearInterval(timer);
  }, [open, hidden, loggedIn, load]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, data?.messages.length]);

  useEffect(() => {
    if (hidden) setOpen(false);
  }, [hidden]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "content-type": "application/json", "x-support-visitor": getVisitorKey() },
        body: JSON.stringify({ content }),
      });
      const json = (await res.json()) as { ok: boolean; data?: SupportData; message?: string };
      if (json.ok && json.data) {
        setData(json.data);
        markSeen(json.data.messages ?? []);
        setText("");
      } else {
        setError(json.message ?? "发送失败，请稍后重试");
      }
    } catch {
      setError("发送失败，请稍后重试");
    } finally {
      setSending(false);
    }
  };

  if (hidden) return null;

  const messages = data?.messages ?? [];
  const raised = pathname === "/signal";

  return (
    <>
      {open ? (
        <section className={`${styles.panel} ${raised ? styles.panelRaised : ""}`} role="dialog" aria-label="在线客服">
          <header className={styles.head}>
            <div>
              <div className={styles.headTitle}>
                <span className={styles.dot} aria-hidden />
                在线客服
              </div>
              <div className={styles.headSub}>
                {loggedIn ? "已接入账户，客服可查看您的服务记录" : "访客咨询 · 登录后可关联账户"} · 通常 5 分钟内回复
              </div>
            </div>
            <button type="button" className={styles.close} aria-label="关闭客服" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>

          <div ref={listRef} className={styles.list}>
            {loading && messages.length === 0 ? (
              <div className={styles.empty}>正在连接客服…</div>
            ) : messages.length === 0 ? (
              <div className={styles.welcome}>
                您好，欢迎咨询港华能源在线客服。请描述您遇到的账户、能源板块竞标或节能托管问题，客服会尽快回复您。
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`${styles.msgRow} ${m.senderRole === "user" ? styles.msgRowUser : ""}`}
                >
                  <div className={`${styles.bubble} ${m.senderRole === "user" ? styles.bubbleUser : styles.bubbleSupport}`}>
                    {m.content}
                  </div>
                  <span className={styles.time}>{fmtTime(m.createdAt)}</span>
                </div>
              ))
            )}
          </div>

          {error ? <div className={styles.error}>{error}</div> : null}

          <div className={styles.quickRow}>
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q.label}
                type="button"
                className={styles.quickChip}
                onClick={() => {
                  setText(q.text);
                  inputRef.current?.focus();
                }}
              >
                {q.label}
              </button>
            ))}
          </div>

          <form className={styles.form} onSubmit={submit}>
            <input
              ref={inputRef}
              className={styles.input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="请输入您的问题…"
              maxLength={600}
              aria-label="输入咨询内容"
            />
            <button className={styles.send} type="submit" disabled={sending || !text.trim()}>
              {sending ? "…" : "发送"}
            </button>
          </form>
          <div className={styles.foot}>
            <a href="/faq" target="_blank" rel="noreferrer">
              查看常见问题
            </a>
            <span>客服在线时段：工作日 09:00–18:00</span>
          </div>
        </section>
      ) : null}

      <div className={`${styles.fabWrap} ${raised ? styles.fabRaised : ""}`}>
        <button
          type="button"
          className={styles.fab}
          title={open ? "关闭在线客服" : "在线客服"}
          aria-label={open ? "关闭在线客服" : "打开在线客服"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z" />
            <path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01" />
          </svg>
          <span className={styles.fabLabel}>在线客服</span>
          {unread > 0 ? <span className={styles.fabBadge}>{unread > 9 ? "9+" : unread}</span> : null}
        </button>
      </div>
    </>
  );
}
