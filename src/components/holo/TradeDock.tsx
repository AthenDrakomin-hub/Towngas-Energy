"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import s from "./holo.module.css";
import { HoloPanel, PHASE_TEXT, Pill, formatSignedBp } from "./ui";
import { apiPost, errorMessage, isUnauthorized } from "@/components/invest/api";
import { useIntel } from "@/components/invest/world-intel-context";
import { sectorIntelShiftBp, type WorldIntelSignal } from "@/lib/world-intel";
import { HOLO_SECTORS, sectorShort } from "./scene-data";
import { useHoloDeckStore } from "./store";
import { useFocusTrap } from "./useFocusTrap";
import type { HoloSectorSnapshot } from "./useHoloInvestData";
import type { Me } from "@/components/Shell";
import { fmtInt } from "@/lib/format";

const QUICK_STAKES = [500, 1000, 5000];

export function TradeDock({
  snapshot,
  loading,
  error,
  onRetry,
  me,
  authLoading,
}: {
  snapshot: HoloSectorSnapshot | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  me: Me | null;
  authLoading: boolean;
}) {
  const { signals } = useIntel();
  const showToast = useHoloDeckStore((st) => st.showToast);
  const queryClient = useQueryClient();

  const selected = useHoloDeckStore((st) => st.selectedSectorKeys);
  const stake = useHoloDeckStore((st) => st.stake);
  const setStake = useHoloDeckStore((st) => st.setStake);
  const toggleSector = useHoloDeckStore((st) => st.toggleSector);
  const clearSectors = useHoloDeckStore((st) => st.clearSectors);
  const removeSector = useHoloDeckStore((st) => st.removeSector);
  const openDrawer = useHoloDeckStore((st) => st.openDrawer);
  const syncRound = useHoloDeckStore((st) => st.syncRound);
  const focusedSignalId = useHoloDeckStore((st) => st.focusedSignalId);

  const maxPicks = snapshot?.maxPicks ?? 5;
  const minStake = snapshot?.minStake ?? 100;
  const maxStake = snapshot?.maxStake ?? 50000;
  const odds = snapshot?.odds ?? 1.95;
  const phase = snapshot?.phase ?? null;
  const betting = phase === "betting";
  const loggedIn = Boolean(me);

  const [stakeText, setStakeText] = useState(String(stake));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef(false);

  const clampStake = (v: number) => {
    if (!Number.isFinite(v)) return minStake;
    const stepped = Math.round(v / 100) * 100;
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

  const focusedSignal = useMemo(
    () => (focusedSignalId ? signals.find((sg) => sg.id === focusedSignalId) ?? null : null),
    [focusedSignalId, signals],
  );

  const sectorShifts = useMemo(() => {
    const map: Record<string, { bp: number; count: number; top?: string }> = {};
    for (const item of HOLO_SECTORS) {
      const { shiftBp, contributions } = sectorIntelShiftBp(signals, item.key);
      map[item.key] = {
        bp: shiftBp,
        count: contributions.length,
        top: contributions[0]?.title,
      };
    }
    return map;
  }, [signals]);

  const riskNote = useMemo(() => {
    for (const key of selected) {
      const { contributions } = sectorIntelShiftBp(signals, key);
      const down = contributions.find((c) => c.impact === "down" && c.strength >= 2);
      if (down) {
        return `${sectorShort(key)} 受「${down.title}」影响：参考修正 ${formatSignedBp(down.shiftBp)}（仅参考）`;
      }
    }
    return null;
  }, [selected, signals]);

  const totalStake = selected.length * effectiveStake;
  const winReturn = Math.floor(totalStake * odds);

  const submit = useMutation({
    mutationFn: async () => {
      const picked = [...selected];
      const stakeVal = clampStake(stake);
      const results: { key: string; ok: boolean; message?: string; unauthorized?: boolean }[] = [];
      for (let i = 0; i < picked.length; i += 1) {
        const key = picked[i];
        try {
          await apiPost("/api/sector/bets", { period: "5m", sectorKey: key, stake: stakeVal });
          results.push({ key, ok: true });
        } catch (err) {
          const unauthorized = isUnauthorized(err);
          results.push({
            key,
            ok: false,
            unauthorized,
            message: unauthorized ? "登录状态已失效，请重新登录" : errorMessage(err, "提交失败"),
          });
          if (unauthorized) {
            for (const rest of picked.slice(i + 1)) {
              results.push({ key: rest, ok: false, unauthorized: true, message: "登录状态已失效，未提交" });
            }
            break;
          }
        }
      }
      return results;
    },
    onSuccess: (results) => {
      const okKeys = results.filter((r) => r.ok).map((r) => r.key);
      const failed = results.filter((r) => !r.ok);
      const unauthorized = failed.some((r) => r.unauthorized);
      if (failed.length === 0) {
        showToast(`已提交 ${results.length} 个板块，每份 ${fmtInt(stake)} 积分`, "success");
        clearSectors();
      } else if (unauthorized) {
        // 登录失效：清空残留选择并回到登录引导；已成功的板块已落账，不回滚
        clearSectors();
        showToast(
          `登录状态已失效，${failed.length} 个板块未提交${okKeys.length ? `（已成功 ${okKeys.length} 个）` : ""}，请重新登录`,
          "danger",
          5000,
        );
      } else {
        for (const key of okKeys) removeSector(key);
        const failedLabels = failed
          .map((f) => {
            const meta = HOLO_SECTORS.find((x) => x.key === f.key);
            return `${meta?.short ?? f.key}：${f.message ?? "提交失败"}`;
          })
          .join("；");
        if (okKeys.length > 0) {
          showToast(
            `已提交 ${okKeys.length} 个板块；${failed.length} 个未成功（${failedLabels}）`,
            "warning",
            6000,
          );
        } else {
          showToast(failedLabels || "提交失败，请稍后重试", "danger", 6000);
        }
      }
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["holo-sector", "5m"] });
      void queryClient.invalidateQueries({ queryKey: ["holo-sector-history"] });
      void queryClient.invalidateQueries({ queryKey: ["invest-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    },
    onError: (err) => {
      showToast(errorMessage(err, "提交失败，请稍后重试"), "danger", 5000);
      setConfirmOpen(false);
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
      if (!submit.isPending) showToast("本期已封盘，确认弹窗已关闭", "warning");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmOpen, phase]);

  const canSubmit = loggedIn && betting && selected.length > 0 && effectiveStake >= minStake && !authLoading;

  const primaryContent = (() => {
    if (authLoading) return { label: "读取账户中…", mode: "disabled" as const };
    if (!loggedIn) return { label: "登录后参与竞标", mode: "login" as const };
    if (!snapshot) return { label: loading ? "读取本期快照…" : "本期暂未开盘", mode: "disabled" as const };
    if (!betting) {
      return {
        label: phase === "settled" ? "本期已出清 · 等待下一期" : "本期已封盘 · 等待出清",
        mode: "disabled" as const,
      };
    }
    if (selected.length === 0) return { label: "请先选择 1–5 个板块", mode: "disabled" as const };
    if (effectiveStake < minStake) return { label: `每份份额至少 ${fmtInt(minStake)} 积分`, mode: "disabled" as const };
    return {
      label: `提交本期竞标 · ${selected.length} 个板块 × ${fmtInt(effectiveStake)}`,
      mode: "submit" as const,
    };
  })();

  const selectedSectorsMeta = selected.map((key) => HOLO_SECTORS.find((x) => x.key === key)).filter(Boolean);

  return (
    <HoloPanel
      id="holo-tradedock"
      title="本期投资行动台"
      en="TRADE DOCK"
      className="panelTrade"
      right={
        <span className={s.tradeCount}>
          <b className="num">{selected.length}</b> / {maxPicks} 已选
        </span>
      }
      bodyClassName={s.tradeBody}
    >
      <div className={s.tradeFieldHead}>
        <span>选择板块（最多 {maxPicks} 个）</span>
        <span className={s.tradeFieldHint}>{phase ? PHASE_TEXT[phase] ?? phase : "—"}</span>
      </div>

      <div className={s.sectorGrid} role="group" aria-label="选择竞标板块">
        {HOLO_SECTORS.map((item) => {
          const isPicked = selected.includes(item.key);
          const shift = sectorShifts[item.key];
          const intelFocused = Boolean(
            focusedSignal &&
              (focusedSignal.sectorKeys.includes(item.key) || focusedSignal.sectorKeys.includes("all")),
          );
          const intelTone = intelFocused
            ? focusedSignal?.impact === "up"
              ? s.sectorChipIntelUp
              : focusedSignal?.impact === "down"
                ? s.sectorChipIntelDown
                : s.sectorChipIntelFlat
            : "";
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleToggle(item.key)}
              className={`${s.sectorChip} ${isPicked ? s.sectorChipPicked : ""} ${
                intelFocused ? `${s.sectorChipIntel} ${intelTone}` : ""
              }`}
              aria-pressed={isPicked}
              aria-current={intelFocused ? "true" : undefined}
              title={
                intelFocused
                  ? `当前情报关联板块：${item.label}（参考 ${formatSignedBp(shift?.bp ?? 0)}）`
                  : shift?.count
                    ? `${item.label} · 情报 ${shift.count} 条：${shift.top ?? ""}（参考 ${formatSignedBp(shift.bp)}）`
                    : item.label
              }
            >
              <span>{item.short}</span>
              {isPicked ? (
                <span className={s.chipCheck} aria-hidden>
                  ✓
                </span>
              ) : shift?.count ? (
                <span
                  className={`${s.chipIntel} ${shift.bp >= 0 ? s.txtUp : s.txtDown}`}
                  aria-label={`情报参考修正 ${formatSignedBp(shift.bp)}`}
                >
                  {shift.bp >= 0 ? "▲" : "▼"}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <p className={`${s.tradeNote} ${riskNote ? s.tradeNoteWarn : ""}`}>
        {riskNote ? `⚠ ${riskNote}` : selected.length > 0 ? "当前所选板块未匹配到强风险情报" : "点击左侧情报或地球热点，可查看关联板块与参考修正"}
      </p>

      <div className={s.stakeBlock}>
        <div className={s.stakeHead}>
          <label htmlFor="holo-stake-input">每份份额（积分）</label>
          <span className={s.stakeRange}>
            {fmtInt(minStake)}–{fmtInt(maxStake)}
          </span>
        </div>
        <div className={s.stakeRow}>
          <div className={s.stepper}>
            <button
              type="button"
              className={s.stepBtn}
              onClick={() => applyStake(effectiveStake - 100)}
              aria-label="减少 100 积分"
              disabled={effectiveStake <= minStake}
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
              aria-label="每份份额"
            />
            <button
              type="button"
              className={s.stepBtn}
              onClick={() => applyStake(effectiveStake + 100)}
              aria-label="增加 100 积分"
              disabled={effectiveStake >= maxStake}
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
                className={`${s.quickBtn} ${stake === v ? s.quickBtnActive : ""}`}
              >
                {fmtInt(v)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={s.tradeSummary}>
        <div className={s.tradeSummaryRow}>
          <span>合计保证金</span>
          <b className="num">{fmtInt(totalStake)} 积分</b>
        </div>
        <div className={s.tradeSummaryRow}>
          <span>全部命中可回</span>
          <b className={`num ${s.txtUp}`}>
            {fmtInt(winReturn)} 积分（×{odds.toFixed(2)}）
          </b>
        </div>
      </div>

      {primaryContent.mode === "login" ? (
        <Link href="/login?next=%2Fsignal" className={`${s.primaryBtn} ${s.primaryBtnWide}`}>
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
          本期快照读取失败
          <button type="button" className={s.textLinkBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : null}
      {error && snapshot ? (
        <div className={s.tradeInlineError}>
          快照刷新失败，当前显示上次数据
          <button type="button" className={s.textLinkBtn} onClick={onRetry}>
            重试
          </button>
        </div>
      ) : null}

      <div className={s.tradeActions}>
        <button type="button" className={s.secondaryBtn} onClick={() => openDrawer("simulate")}>
          打开推演画布
        </button>
        <Link href="/invest" className={s.secondaryBtn}>
          前往完整交易台 →
        </Link>
      </div>

      <p className={s.tradeFoot}>提交前确认 · 截止后不可修改 · 结算以平台口径为准</p>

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
              <span className="num">{fmtInt(effectiveStake)}</span> 积分 · 命中返还 ×{odds.toFixed(2)}
            </p>
            <ul className={s.modalList}>
              {(selectedSectorsMeta.length ? selectedSectorsMeta : []).map((item) =>
                item ? (
                  <li key={item.key}>
                    <span>{item.label}</span>
                    <span className="num">
                      {fmtInt(effectiveStake)} 积分
                      {sectorShifts[item.key]?.count ? (
                        <em className={`${s.modalIntel} ${sectorShifts[item.key].bp >= 0 ? s.txtUp : s.txtDown}`}>
                          情报参考 {formatSignedBp(sectorShifts[item.key].bp)}
                        </em>
                      ) : null}
                    </span>
                  </li>
                ) : null,
              )}
            </ul>
            <div className={s.modalTotals}>
              <div>
                <span>合计保证金</span>
                <b className="num">{fmtInt(totalStake)} 积分</b>
              </div>
              <div>
                <span>全部命中可回</span>
                <b className={`num ${s.txtUp}`}>{fmtInt(winReturn)} 积分</b>
              </div>
            </div>
            {riskNote ? <p className={s.modalWarn}>⚠ {riskNote}</p> : null}
            <p className={s.modalNote}>
              未中标板块的保证金将没收；提交后本期截止前不可撤销。情报参考修正不改变实际返还倍数与结算规则。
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
                    showToast("本期已封盘，停止提交", "warning");
                    setConfirmOpen(false);
                    return;
                  }
                  submit.mutate();
                }}
              >
                {submit.isPending
                  ? "提交中…"
                  : !betting
                    ? "本期已封盘"
                    : `确认提交 ${selected.length} 个板块`}
              </button>
            </div>
          </div>
        </div>,
            document.getElementById("holo-root") ?? document.body,
          )
        : null}
    </HoloPanel>
  );
}

export function topRiskSummary(signals: WorldIntelSignal[], selected: string[]): string | null {
  for (const key of selected) {
    const { contributions } = sectorIntelShiftBp(signals, key);
    const down = contributions.find((c) => c.impact === "down" && c.strength >= 2);
    if (down) return `${sectorShort(key)}：${down.title}`;
  }
  return null;
}
