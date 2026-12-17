"use client";

import Link from "next/link";
import s from "./holo.module.css";
import { HoloPanel, SkeletonRows } from "./ui";
import { fmtInt } from "@/lib/format";
import type { Me } from "@/components/Shell";
import type { Overview } from "@/components/invest/types";
import type { HoloSectorSnapshot } from "./useHoloInvestData";

export function PortfolioPanel({
  me,
  authLoading,
  unauthorized,
  overview,
  loading,
  error,
  onRetry,
  snapshot,
  embedded = false,
}: {
  me: Me | null;
  authLoading: boolean;
  unauthorized: boolean;
  overview?: Overview;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  snapshot: HoloSectorSnapshot | null;
  embedded?: boolean;
}) {
  const sessionExpired = Boolean(me) && unauthorized;
  const loggedIn = Boolean(me) && !unauthorized;
  const overviewReady = Boolean(overview);
  const used = overview?.budget.used ?? 0;

  const balanceText = typeof me?.balance === "number" ? fmtInt(me.balance) : "—";
  const usedText = overviewReady ? fmtInt(used) : "—";
  const activeBetsText = snapshot ? String(snapshot.myBets.length > 0 ? 1 : 0) : "—";
  const hostingText = overviewReady ? String(overview?.hosting.activeCount ?? 0) : "—";

  const content = authLoading ? (
    <SkeletonRows rows={2} />
  ) : !loggedIn ? (
    embedded ? (
      <div className={s.portfolioGuest}>
        <div className={s.portfolioGrid}>
          {["可用额度", "今日已用", "待公布竞标单", "持有托管"].map((label) => (
            <div key={label} className={s.portfolioTile}>
              <span>{label}</span>
              <b className="num">—</b>
            </div>
          ))}
        </div>
        <div className={s.portfolioLogin}>
          <div>
            <p className={s.portfolioLoginTitle}>
              {sessionExpired ? "登录状态已失效，请重新登录" : "登录后查看额度、持仓与竞标记录"}
            </p>
            <p className={s.portfolioLoginSub}>公开行情无需登录</p>
          </div>
          <Link href="/login?next=%2Fsignal" className={`${s.loginBtnOutline} ${s.primaryBtnWide}`}>
            登录 / 注册
          </Link>
        </div>
      </div>
    ) : (
      <div className={s.portfolioLogin}>
        <div>
          <p className={s.portfolioLoginTitle}>
            {sessionExpired ? "登录状态已失效，请重新登录" : "登录后查看额度、持仓与竞标记录"}
          </p>
          <p className={s.portfolioLoginSub}>公开行情无需登录</p>
        </div>
        <Link href="/login?next=%2Fsignal" className={`${s.loginBtnOutline} ${s.primaryBtnWide}`}>
          登录 / 注册
        </Link>
      </div>
    )
  ) : (
    <>
      <div className={s.portfolioGrid}>
        <div className={s.portfolioTile}>
          <span>可用额度</span>
          <b className="num">{balanceText}</b>
        </div>
        <div className={s.portfolioTile}>
          <span>今日已用</span>
          <b className="num">{usedText}</b>
        </div>
        <div className={s.portfolioTile}>
          <span>待公布竞标单</span>
          <b className="num">{activeBetsText}</b>
        </div>
        <div className={s.portfolioTile}>
          <span>持有托管</span>
          <b className="num">{hostingText}</b>
        </div>
      </div>

      {error ? (
        <div className={s.tradeInlineError}>
          账户数据读取不完整，已显示可用部分
          <button type="button" className={s.textLinkBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : loading && !overviewReady ? (
        <p className={s.panelFoot}>正在同步账户数据…</p>
      ) : !overviewReady ? (
        <p className={s.panelFoot}>账户数据暂未返回，额度与持仓显示为「—」</p>
      ) : null}

      <div className={s.portfolioFoot}>
        <span>
          待公布 <b className="num">{activeBetsText}</b> 单
        </span>
        <Link href="/me" className={s.textLink}>
          我的账户 →
        </Link>
      </div>
    </>
  );

  if (embedded) {
    return (
      <section id="holo-portfolio" className={s.embeddedPortfolio} aria-label="我的持仓概览">
        <div className={s.embeddedHead}>
          <span className={s.embeddedTitle}>竞标与持仓</span>
          <span className={s.embeddedSub}>账户额度与持仓摘要</span>
        </div>
        {content}
      </section>
    );
  }

  return (
    <HoloPanel
      id="holo-portfolio"
      title="我的持仓概览"
      en="PORTFOLIO"
      className="panelPortfolio"
      bodyClassName={s.portfolioBody}
    >
      {content}
    </HoloPanel>
  );
}
