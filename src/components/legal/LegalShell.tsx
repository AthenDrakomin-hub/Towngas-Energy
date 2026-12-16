import type { ReactNode } from "react";
import styles from "./legal.module.css";
import { AppIcon } from "@/components/AppIcon";
import { LanguageToggle } from "@/components/LanguageProvider";

const LOGO = "/brand/tse/towngas-energy-color.png";

type Props = {
  eyebrow: string;
  title: string;
  updated: string;
  children: ReactNode;
};

export function LegalShell({ eyebrow, title, updated, children }: Props) {
  return (
    <div className={styles.root}>
      <header className={styles.topbar}>
        <a className={styles.brand} href="/" aria-label="港華能源">
          <img className={styles.logo} src={LOGO} alt="港華能源 Towngas Energy" width={196} height={52} />
        </a>
        <div className={styles.topRight}>
          <LanguageToggle theme="light" />
          <a className={styles.back} href="/login">
            <AppIcon name="arrowLeft" size={14} />
            返回登入
          </a>
        </div>
      </header>

      <main className={styles.main}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.updated}>最後更新：{updated}</p>
        <article className={styles.body}>{children}</article>
      </main>

      <footer className={styles.foot}>
        <span>© 2026 港華能源投資有限公司 版權所有。</span>
        <span className={styles.footRight}>
          <span className={styles.footLinks}>
            <a href="/terms">用戶協議</a>
            <a href="/privacy">隱私政策</a>
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.footPartnerLogo}
            src="/brand/tse/Towngas-Smart-Energy-Logo-TC.png"
            alt="港華智慧能源 Towngas Smart Energy"
            width={717}
            height={128}
          />
        </span>
      </footer>
    </div>
  );
}
