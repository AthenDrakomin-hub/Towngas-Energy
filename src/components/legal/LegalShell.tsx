import type { ReactNode } from "react";
import styles from "./legal.module.css";

const LOGO = "/brand/tse/Towngas-Smart-Energy-Logo-TC.png";

type Props = {
  eyebrow: string;
  title: string;
  updated: string;
  children: ReactNode;
};

export function LegalShell({ eyebrow, title, updated, children }: Props) {
  return (
    <div className={styles.root} lang="zh-Hant-HK">
      <header className={styles.topbar}>
        <a className={styles.brand} href="/" aria-label="港華智慧能源">
          <img className={styles.logo} src={LOGO} alt="港華智慧能源 Towngas Smart Energy" width={717} height={128} />
        </a>
        <a className={styles.back} href="/login">
          返回登入
        </a>
      </header>

      <main className={styles.main}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.updated}>最後更新：{updated}</p>
        <article className={styles.body}>{children}</article>
      </main>

      <footer className={styles.foot}>
        <span>© 2026 港華智慧能源有限公司 版權所有。</span>
        <span className={styles.footRight}>
          <span className={styles.footLinks}>
            <a href="/terms">用戶協議</a>
            <a href="/privacy">隱私政策</a>
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.footPartnerLogo}
            src="/brand/tse/towngas-energy.png"
            alt="港華能源 Towngas Energy"
            width={650}
            height={110}
          />
        </span>
      </footer>
    </div>
  );
}
