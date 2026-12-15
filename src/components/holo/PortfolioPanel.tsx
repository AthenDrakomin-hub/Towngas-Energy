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
}: {
  me: Me | null;
  authLoading: boolean;
  unauthorized: boolean;
  overview?: Overview;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  snapshot: HoloSectorSnapshot | null;
}) {
  const sessionExpired = Boolean(me) && unauthorized;
  const loggedIn = Boolean(me) && !unauthorized;
  const overviewReady = Boolean(overview);
  const used = overview?.budget.used ?? 0;
  const limit = overview?.budget.limit ?? 0;
  const usedPct = overviewReady && limit > 0 ? Math.min(100, Math.round((used / limit) * 1000) / 10) : 0;

  const balanceText = typeof me?.balance === "number" ? fmtInt(me.balance) : "—";
  const usedText = overviewReady ? fmtInt(used) : "—";
  const limitText = overviewReady ? fmtInt(limit) : "—";
  const principalText = overviewReady ? fmtInt(overview?.hosting.principalLocked ?? 0) : "—";
  const yieldText = overviewReady ? fmtInt(overview?.hosting.totalYield ?? 0) : "—";
  const activeBetsText = snapshot ? String(snapshot.myBets.length > 0 ? 1 : 0) : "—";
  const activeHostingText = overviewReady ? String(overview?.hosting.activeCount ?? 0) : "—";

  return (
    <HoloPanel
      id="holo-portfolio"
      title="我的持仓概览"
      en="PORTFOLIO"
      className="panelPortfolio"
      bodyClassName={s.portfolioBody}
    >
      {authLoading ? (
        <SkeletonRows rows={2} />
      ) : !loggedIn ? (
        <div className={s.portfolioLogin}>
          <div className={s.portfolioLoginIcon} aria-hidden>
            ◈
          </div>
          <div>
            <p className={s.portfolioLoginTitle}>
              {sessionExpired ? "登录状态已失效，请重新登录" : "登录后查看积分、额度与持仓"}
            </p>
            <p className={s.portfolioLoginSub}>未登录也可浏览全息沙盘与公开行情</p>
          </div>
          <Link href="/login?next=%2Fsignal" className={`${s.primaryBtn} ${s.primaryBtnWide}`}>
            登录 / 注册
          </Link>
        </div>
      ) : (
        <>
          <div className={s.portfolioGrid}>
            <div className={s.portfolioTile}>
              <span>可用积分</span>
              <b className="num">{balanceText}</b>
            </div>
            <div className={s.portfolioTile}>
              <span>今日已用额度</span>
              <b className="num">{usedText}</b>
            </div>
            <div className={s.portfolioTile}>
              <span>托管认购本金</span>
              <b className="num">{principalText}</b>
            </div>
            <div className={s.portfolioTile}>
              <span>累计效益分享</span>
              <b className={`num ${s.txtUp}`}>{yieldText}</b>
            </div>
          </div>

          <div className={s.portfolioBudget}>
            <div className={s.portfolioBudgetHead}>
              <span>今日参与额度</span>
              <span className="num">
                {usedText} / {limitText}
              </span>
            </div>
            <div className={s.progressTrack}>
              <span className={s.progressFill} style={{ width: `${overviewReady ? Math.max(1.5, usedPct) : 0}%` }} />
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
              进行中竞标 <b className="num">{activeBetsText}</b> 笔 · 托管持仓 <b className="num">{activeHostingText}</b> 个
            </span>
            <Link href="/me" className={s.textLink}>
              我的账户 →
            </Link>
          </div>
        </>
      )}
    </HoloPanel>
  );
}
