"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import s from "./holo.module.css";
import { HoloPanel, PHASE_TEXT } from "./ui";
import { AppIcon } from "@/components/AppIcon";
import { apiPost, errorMessage, isUnauthorized } from "@/components/invest/api";
import { HOLO_SECTORS } from "./scene-data";
import { useHoloDeckStore } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import type { HoloSectorSnapshot } from "./useHoloInvestData";
import type { Me } from "@/components/Shell";
import { fmtCountdown, useServerCountdown } from "@/components/invest/useCountdown";
import { fmtInt } from "@/lib/format";

const LOT_SIZE = 1000;
const QUICK_STAKES = [1000, 5000, 10000];

export function TradeDock({
  snapshot,
  loading,
  error,
  onRetry,
  me,
  authLoading,
  portfolioSlot,
}: {
  snapshot: HoloSectorSnapshot | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  me: Me | null;
  authLoading: boolean;
  portfolioSlot?: ReactNode;
}) {
  const showToast = useHoloDeckStore((st) => st.showToast);
  const queryClient = useQueryClient();

  const selected = useHoloDeckStore((st) => st.selectedSectorKeys);
  const stake = useHoloDeckStore((st) => st.stake);
  const setStake = useHoloDeckStore((st) => st.setStake);
  const toggleSector = useHoloDeckStore((st) => st.toggleSector);
  const clearSectors = useHoloDeckStore((st) => st.clearSectors);
  const syncRound = useHoloDeckStore((st) => st.syncRound);

  const maxPicks = snapshot?.maxPicks ?? 5;
  const minStake = snapshot?.minStake ?? 100;
  const maxStake = snapshot?.maxStake ?? 50000;
  const baseOdds = snapshot?.odds ?? 1.95;
  const phase = snapshot?.phase ?? null;
  const lockTarget =
    snapshot
      ? new Date(new Date(snapshot.serverTime).getTime() + Math.max(0, snapshot.secondsToLock) * 1000).toISOString()
      : null;
  const lockLeft = useServerCountdown(lockTarget, snapshot?.serverTime, onRetry);
  const remaining = phase === "betting" ? lockLeft : null;
  const betting = phase === "betting";
  const loggedIn = Boolean(me);
  const hasSubmitted = Boolean(snapshot && snapshot.myBets.length > 0);

  const [stakeText, setStakeText] = useState(String(stake));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef(false);

  const clampStake = (v: number) => {
    if (!Number.isFinite(v)) return LOT_SIZE;
    const stepped = Math.max(LOT_SIZE, Math.round(v / LOT_SIZE) * LOT_SIZE);
    return Math.max(minStake, Math.min(maxStake, stepped));
  };

  const applyStake = (v: number, formatText = true) => {
    const next = clampStake(v);
    setStake(next);
    if (formatText) setStakeText(String(next));
  };

  // 用于计算与提交的有效份额（即使 store 里的值短暂越界，也不会提交非法值）
  const effectiveStake = clampStake(stake);

  // 换期清空选择：store 记录 roundCode，可覆盖跨路由返回/换期场景
  useEffect(() => {
    const code = snapshot?.round.code ?? null;
    if (!code) return;
    const changed = syncRound(code);
    if (changed) {
      setConfirmOpen(false);
      showToast("已进入新一期，板块选择已重置", "info");
    }
  }, [snapshot?.round.code, syncRound, showToast]);

  const handleToggle = (key: string) => {
    if (hasSubmitted) {
      showToast("本期已提交竞标，不可修改", "info");
      return;
    }
    if (selected.includes(key)) {
      toggleSector(key, maxPicks);
      return;
    }
    if (selected.length >= maxPicks) {
      showToast(`每期最多选 ${maxPicks} 个板块`, "warning");
      return;
    }
    toggleSector(key, maxPicks);
  };

  const pickCount = Math.min(maxPicks, Math.max(0, selected.length));
  const ticketOdds =
    pickCount > 0
      ? snapshot?.oddsByPicks?.[String(pickCount)] ?? Math.round(((baseOdds * maxPicks) / pickCount) * 10000) / 10000
      : baseOdds;
  const totalStake = selected.length * effectiveStake;
  const winReturn = pickCount > 0 ? Math.floor(totalStake * ticketOdds) : 0;

  const submit = useMutation({
    mutationFn: async () => {
      const picked = [...selected];
      const stakeVal = clampStake(stake);
      return apiPost<{ sectorKeys: string[]; count: number; totalStake: number; odds: number }>("/api/sector/bets", {
        period: "5m",
        sectorKeys: picked,
        stake: stakeVal,
      });
    },
    onSuccess: () => {
      showToast(`已提交本期竞标：${selected.length} 个板块，合计 ${fmtInt(totalStake)} 额度`, "success");
      clearSectors();
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["holo-sector", "5m"] });
      void queryClient.invalidateQueries({ queryKey: ["holo-sector-history"] });
      void queryClient.invalidateQueries({ queryKey: ["invest-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["holo-me-sector-bets"] });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    },
    onError: (err) => {
      const unauthorized = isUnauthorized(err);
      if (unauthorized) clearSectors();
      showToast(
        unauthorized ? "登录状态已失效，请重新登录" : errorMessage(err, "提交失败，请稍后重试"),
        "danger",
        5000,
      );
    },
  });

  useEffect(() => {
    pendingRef.current = submit.isPending;
  }, [submit.isPending]);

  // 确认弹窗：锁定背景滚动 + 焦点陷阱（ESC 由 useFocusTrap 处理）
  useEffect(() => {
    if (!confirmOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [confirmOpen]);

  useFocusTrap(confirmOpen, modalRef, {
    initialFocusRef: confirmBtnRef,
    onEscape: () => {
      if (!pendingRef.current) setConfirmOpen(false);
    },
    canEscape: () => !pendingRef.current,
  });

  // 跨过封盘时刻：自动关闭确认弹窗，提交按钮在弹窗内也按 phase 门控
  useEffect(() => {
    if (confirmOpen && phase && phase !== "betting") {
      setConfirmOpen(false);
      if (!submit.isPending) showToast("本期已截止，确认弹窗已关闭", "warning");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmOpen, phase]);

  const canSubmit = loggedIn && betting && !hasSubmitted && selected.length > 0 && effectiveStake >= minStake && !authLoading;

  const primaryContent = (() => {
    if (authLoading) return { label: "读取账户中…", mode: "disabled" as const };
    if (!loggedIn) return { label: "登录后参与竞标", mode: "login" as const };
    if (!snapshot) return { label: loading ? "读取本期数据…" : "本期暂未开始", mode: "disabled" as const };
    if (!betting) {
      return {
        label: phase === "settled" ? "本期已结算 · 等待下一期" : "本期已截止 · 等待结果公布",
        mode: "disabled" as const,
      };
    }
    if (hasSubmitted) {
      return { label: `本期已提交竞标 · ${snapshot.myBets.length} 个板块`, mode: "disabled" as const };
    }
    if (selected.length === 0) return { label: "请先选择 1–5 个板块", mode: "disabled" as const };
    if (effectiveStake < minStake) return { label: `每手至少 ${fmtInt(LOT_SIZE)} 额度`, mode: "disabled" as const };
    return {
      label: `提交竞标 · ${selected.length} 个板块 × ${Math.max(1, Math.round(effectiveStake / LOT_SIZE))} 手`,
      mode: "submit" as const,
    };
  })();

  const selectedSectorsMeta = selected.map((key) => HOLO_SECTORS.find((x) => x.key === key)).filter(Boolean);

  const mobileBarDisabled = authLoading || !betting || hasSubmitted;
  const mobileBarLabel = submit.isPending
    ? "提交中…"
    : primaryContent.mode === "submit"
      ? "提交竞标"
      : hasSubmitted
        ? "已提交"
        : !betting
          ? phase === "settled"
            ? "已结算"
            : "已截止"
          : selected.length === 0
            ? "选择板块"
            : effectiveStake < minStake
              ? "调整份额"
              : "提交竞标";
  const scrollToTrade = () => {
    document.getElementById("holo-tradedock")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
    <HoloPanel
      id="holo-tradedock"
      title="本期板块竞标台"
      en="SECTOR BIDDING"
      className="panelTrade"
      right={
        <span className={s.tradeCount}>
          <b className="num">{selected.length}</b> / {maxPicks} 已选
        </span>
      }
      bodyClassName={`${s.tradeBody} ${hasSubmitted ? s.tradeBodySubmitted : ""} ${!loggedIn ? s.tradeGuest : ""}`}
    >
      {hasSubmitted && snapshot ? (
        <div className={s.tradeSuccess} role="status">
          <div className={s.tradeSuccessMark} aria-hidden>
            ✓
          </div>
          <div className={s.tradeSuccessTitle}>本期竞标已提交</div>
          <div className={s.tradeSuccessRound}>第 {snapshot.round.code} 期 · 待公布</div>
          <div className={s.tradeSuccessRows}>
            <div>
              <span>所选板块</span>
              <b>{selectedSectorsMeta.map((x) => x!.short).join("、") || `${snapshot.myBets.length} 个板块`}</b>
            </div>
            <div>
              <span>参与金额</span>
              <b className="num">
                {fmtInt(snapshot.myBets.reduce((sum, b) => sum + b.stake, 0))} 额度
              </b>
            </div>
            <div>
              <span>当前状态</span>
              <b>{phase === "settled" ? "已结算" : "待公布"}</b>
            </div>
          </div>
          <Link href="/me" className={s.tradeSuccessLink}>
            查看竞标记录
            <AppIcon name="arrowRight" size={13} />
          </Link>
        </div>
      ) : null}

      <div className={s.tradeFieldHead}>
        <span>选择板块（最多 {maxPicks} 个）</span>
        <span className={s.tradeFieldHint}>{phase ? PHASE_TEXT[phase] ?? phase : "—"}</span>
      </div>

      <div className={s.sectorGrid} role="group" aria-label="选择竞标板块">
        {HOLO_SECTORS.map((item) => {
          const isPicked = selected.includes(item.key);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleToggle(item.key)}
              className={`${s.sectorChip} ${isPicked ? s.sectorChipPicked : ""}`}
              aria-pressed={isPicked}
              disabled={hasSubmitted || !loggedIn}
              title={item.label}
            >
              <span>{item.short}</span>
              {isPicked ? (
                <span className={s.chipCheck} aria-hidden>
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className={s.tradeBriefRow}>
        <span className={s.tradeBrief}>每期公布 1 个中标板块 · 选中即中标</span>
        <details className={s.ruleDetails}>
          <summary className={s.ruleSummary} title="查看竞标规则">
            规则
          </summary>
          <p className={s.ruleBody}>
            每 5 分钟一期，10 个能源业务板块中公布 1 个中标板块；所选板块包含该中标板块即整单中标，选中板块越少，激励倍数越高（当前
            {pickCount > 0 ? `选 ${pickCount} 个 · ×${ticketOdds}` : "可选 1–5 个"}）。截止前 30 秒停止提交。
          </p>
        </details>
      </div>

      <div className={s.stakeBlock}>
        <div className={s.stakeHead}>
          <label htmlFor="holo-stake-input">每手金额（1 手 = {fmtInt(LOT_SIZE)} 额度）</label>
          <span className={s.stakeRange}>{Math.max(1, Math.round(effectiveStake / LOT_SIZE))} 手</span>
        </div>
        <div className={s.stakeRow}>
          <div className={s.stepper}>
            <button
              type="button"
              className={s.stepBtn}
              onClick={() => applyStake(effectiveStake - LOT_SIZE)}
              aria-label="减少 1 手"
              disabled={!loggedIn || effectiveStake <= LOT_SIZE}
            >
              −
            </button>
            <input
              id="holo-stake-input"
              className={`${s.stakeInput} num`}
              inputMode="numeric"
              value={stakeText}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^\d]/g, "");
                setStakeText(raw);
                const v = Number(raw);
                if (raw !== "" && Number.isFinite(v) && v >= minStake && v <= maxStake) setStake(v);
              }}
              onBlur={() => applyStake(Number(stakeText))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyStake(Number(stakeText));
                }
              }}
              aria-label="每手金额"
              disabled={!loggedIn}
            />
            <button
              type="button"
              className={s.stepBtn}
              onClick={() => applyStake(effectiveStake + LOT_SIZE)}
              aria-label="增加 1 手"
              disabled={!loggedIn || effectiveStake >= maxStake}
            >
              +
            </button>
          </div>
          <div className={s.quickStakes}>
            {QUICK_STAKES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => applyStake(v)}
                disabled={!loggedIn}
                title={`${fmtInt(v)} 额度`}
                className={`${s.quickBtn} ${stake === v ? s.quickBtnActive : ""}`}
              >
                {v / LOT_SIZE} 手
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={s.tradeSummary}>
        <div className={s.tradeSummaryRow}>
          <span>合计参与金额</span>
          <b className="num">{fmtInt(totalStake)} 额度</b>
        </div>
        <div className={s.tradeSummaryRow}>
          <span>整单中标预计结算</span>
          <b className={`num ${s.txtUp}`}>
            {pickCount > 0 ? `${fmtInt(winReturn)} 额度（×${ticketOdds}）` : "选择板块后显示"}
          </b>
        </div>
      </div>

      {primaryContent.mode === "login" ? (
        <Link href="/login?next=%2Fsignal" className={`${s.loginBtnOutline} ${s.primaryBtnWide}`}>
          {primaryContent.label}
        </Link>
      ) : (
        <button
          type="button"
          className={`${s.primaryBtn} ${s.primaryBtnWide}`}
          disabled={!canSubmit || submit.isPending || primaryContent.mode !== "submit"}
          onClick={() => setConfirmOpen(true)}
        >
          {submit.isPending ? "提交中…" : primaryContent.label}
        </button>
      )}

      {error && !snapshot ? (
        <div className={s.tradeInlineError}>
          本期数据读取失败
          <button type="button" className={s.textLinkBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : null}
      {error && snapshot ? (
        <div className={s.tradeInlineError}>
          数据刷新失败，当前显示上次数据
          <button type="button" className={s.textLinkBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : null}

      <p className={s.tradeFoot} title="结算以平台规则为准">
        提交前确认 · 截止后不可修改
      </p>

      {portfolioSlot}

      {confirmOpen && typeof document !== "undefined"
        ? createPortal(
            <div className={s.modalBackdrop} role="presentation" onClick={() => !submit.isPending && setConfirmOpen(false)}>
              <div
                ref={modalRef}
                className={s.modal}
                role="dialog"
                aria-modal="true"
                aria-labelledby="holo-confirm-title"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
              >
                <div className={s.modalHead}>
                  <h3 id="holo-confirm-title">确认提交本期竞标</h3>
                  <button
                    type="button"
                    className={s.calloutClose}
                    onClick={() => !submit.isPending && setConfirmOpen(false)}
                    aria-label="关闭确认弹窗"
                    disabled={submit.isPending}
                  >
                    ✕
                  </button>
                </div>
                <p className={s.modalSub}>
                  期号 <span className="num">{snapshot?.round.code ?? "—"}</span> · 每份{" "}
                  <span className="num">{fmtInt(effectiveStake)}</span> 额度/板块 · 中标倍数 ×{ticketOdds}
                </p>
                <ul className={s.modalList}>
                  {selectedSectorsMeta.map((item) =>
                    item ? (
                      <li key={item.key}>
                        <span>{item.label}</span>
                        <span className="num">{fmtInt(effectiveStake)} 额度</span>
                      </li>
                    ) : null,
                  )}
                </ul>
                <div className={s.modalTotals}>
                  <div>
                    <span>合计参与份额</span>
                    <b className="num">{fmtInt(totalStake)} 额度</b>
                  </div>
                  <div>
                    <span>整单中标预计激励</span>
                    <b className={`num ${s.txtUp}`}>{fmtInt(winReturn)} 额度</b>
                  </div>
                </div>
                <p className={s.modalNote}>
                  每期仅公布 1 个中标板块；若所选板块未包含该板块，全部参与份额不予返还。提交后本期截止前不可撤销。
                </p>
                <div className={s.modalActions}>
                  <button
                    type="button"
                    className={s.secondaryBtn}
                    onClick={() => setConfirmOpen(false)}
                    disabled={submit.isPending}
                  >
                    再想想
                  </button>
                  <button
                    ref={confirmBtnRef}
                    type="button"
                    className={s.primaryBtn}
                    disabled={submit.isPending || !betting || !canSubmit}
                    onClick={() => {
                      if (!betting) {
                        showToast("本期已截止，停止提交", "warning");
                        setConfirmOpen(false);
                        return;
                      }
                      submit.mutate();
                    }}
                  >
                    {submit.isPending ? "提交中…" : !betting ? "本期已截止" : `确认提交 ${selected.length} 个板块`}
                  </button>
                </div>
              </div>
            </div>,
            document.getElementById("holo-root") ?? document.body,
          )
        : null}
    </HoloPanel>

    {typeof document !== "undefined"
      ? createPortal(
          <div className={s.mobileTradeBar} role="region" aria-label="本期竞标快捷操作">
            <div className={s.mobileTradeInfo}>
              <div className={s.mobileTradeTop}>
                <span>
                  已选 <b className="num">{selected.length}</b>/{maxPicks}
                </span>
                {remaining !== null ? (
                  <span className={`num ${remaining <= 30 ? s.mobileTradeDanger : ""}`}>
                    距截止 {fmtCountdown(remaining)}
                  </span>
                ) : (
                  <span>{phase ? PHASE_TEXT[phase] ?? phase : "读取中"}</span>
                )}
              </div>
              <div className={s.mobileTradeSub}>
                {selected.length === 0
                  ? "选 1–5 个板块 · 截止前 30 秒停止提交"
                  : `合计 ${fmtInt(totalStake)} 额度 · 预计激励 ${fmtInt(winReturn)} 额度`}
              </div>
            </div>
            {primaryContent.mode === "login" ? (
              <Link href="/login?next=%2Fsignal" className={s.mobileTradeBtn}>
                登录后参与
              </Link>
            ) : (
              <button
                type="button"
                className={s.mobileTradeBtn}
                disabled={mobileBarDisabled || submit.isPending}
                onClick={() => {
                  if (primaryContent.mode === "submit") setConfirmOpen(true);
                  else scrollToTrade();
                }}
              >
                {mobileBarLabel}
              </button>
            )}
          </div>,
          document.body,
        )
      : null}
    </>
  );
}
