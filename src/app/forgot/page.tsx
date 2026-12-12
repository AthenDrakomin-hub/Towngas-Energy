"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import styles from "./forgot.module.css";

type State =
  | { kind: "form" }
  | { kind: "sending" }
  | { kind: "done"; ref: string }
  | { kind: "error"; message: string };

export default function ForgotPage() {
  const [username, setUsername] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<State>({ kind: "form" });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state.kind === "sending") return;
    setState({ kind: "sending" });

    try {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, note }),
      });
      let json: { ok?: boolean; message?: string; data?: { ref?: string } } | null = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      if (!json) {
        setState({
          kind: "error",
          message: res.ok
            ? "回應格式異常，請稍後再試"
            : `服務暫時不可用（HTTP ${res.status}），請稍後再試`,
        });
        return;
      }
      if (json.ok) {
        setState({ kind: "done", ref: json.data?.ref ?? "—" });
        return;
      }
      setState({ kind: "error", message: json.message ?? "提交失敗，請稍後再試" });
    } catch {
      setState({ kind: "error", message: "網絡異常，請檢查連接後重試" });
    }
  };

  return (
    <div className={styles.root} lang="zh-Hant-HK">
      <div className={styles.aurora} aria-hidden="true" />

      <header className={styles.topbar}>
        <a className={styles.brand} href="/" aria-label="港華智慧能源">
          <img className={styles.mark} src="/brand/tse/mark.png" alt="" width={80} height={80} />
          <span className={styles.brandText}>
            <b>港華智慧能源</b>
            <i>Towngas Smart Energy</i>
          </span>
        </a>
        <a className={styles.back} href="/login">
          返回登入
        </a>
      </header>

      <main className={styles.main}>
        <section className={styles.card}>
          <p className={styles.eyebrow}>ACCOUNT RECOVERY</p>
          <h1 className={styles.title}>重設密碼</h1>
          <p className={styles.lead}>
            出於資金與交易安全，密碼由管理員重設。提交後申請會直接進入管理員的通知中心，無需另外寄信。
          </p>

          {state.kind === "done" ? (
            <div className={styles.done}>
              <p className={styles.doneTitle}>申請已送達</p>
              <p className={styles.doneRef}>
                申請編號 <b>{state.ref}</b>
              </p>
              <p className={styles.doneText}>
                管理員會在你的帳戶上執行重設，並透過你既有的聯絡渠道告知新密碼。收到後即可用新密碼登入，原密碼同時失效。
              </p>
              <a className={styles.primary} href="/login">
                返回登入
              </a>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setState({ kind: "form" })}
              >
                再提交一筆
              </button>
            </div>
          ) : (
            <form onSubmit={submit}>
              <label className={styles.field}>
                <span className={styles.label}>帳號</span>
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

              <label className={styles.field}>
                <span className={styles.label}>備註（可選）</span>
                <input
                  type="text"
                  name="note"
                  placeholder="例如：所屬園區 / 對接人 / 帳號綁定的手機尾號"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={60}
                />
              </label>

              <button className={styles.primary} type="submit" disabled={state.kind === "sending"}>
                {state.kind === "sending" ? "提交中…" : "提交申請"}
              </button>

              <p className={styles.hint}>
                提交後會生成申請編號，管理員在後台「通知中心」可見；處理完成前請勿重複提交。
              </p>

              {state.kind === "error" ? (
                <p className={styles.error} role="alert">
                  {state.message}
                </p>
              ) : null}
            </form>
          )}
        </section>

        <p className={styles.aside}>
          想起密碼了？<a href="/login">返回登入</a>
        </p>
      </main>

      <footer className={styles.foot}>© 2026 港華智慧能源有限公司 版權所有。</footer>
    </div>
  );
}
