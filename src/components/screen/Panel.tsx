"use client";

import type { ReactNode } from "react";
import styles from "./screen.module.css";

/** 发光面板：深底 + 1px 描边 + 四角装饰（对应方案里的「暗底发光」外壳） */
export function Panel({
  title,
  hint,
  children,
  style,
  bodyStyle,
}: {
  title?: string;
  hint?: ReactNode;
  children: ReactNode;
  style?: React.CSSProperties;
  bodyStyle?: React.CSSProperties;
}) {
  return (
    <section className={styles.panel} style={style}>
      {title ? (
        <header className={styles.panelTitle}>
          {title}
          {hint ? <span className={styles.panelHint}>{hint}</span> : null}
        </header>
      ) : null}
      <div style={{ padding: title ? "0 12px 12px" : 12, ...bodyStyle }}>{children}</div>
    </section>
  );
}
