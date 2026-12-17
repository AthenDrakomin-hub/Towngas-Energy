"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import holo from "@/components/holo/holo.module.css";
import sub from "@/components/holo/subpage.module.css";
import { HoloPageShell } from "@/components/holo/HoloPageShell";
import { HoloPanel, Pill } from "@/components/holo/ui";
import { useSession } from "@/components/Shell";
import { KYC_STATUS_TEXT, type KycStatus } from "@/lib/kyc";
import { AppIcon } from "@/components/AppIcon";

type KycData = {
  status: KycStatus;
  kycStatus: KycStatus;
  realName: string;
  idCardMasked: string;
  bankName: string;
  bankCardMasked: string;
  agreementSignedAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string;
};

const STATUS_TONE: Record<KycStatus, "green" | "amber" | "red" | "cyan"> = {
  unverified: "cyan",
  pending: "amber",
  verified: "green",
  rejected: "red",
};

const STEPS: { key: KycStatus; label: string }[] = [
  { key: "unverified", label: "填写资料" },
  { key: "pending", label: "平台审核" },
  { key: "verified", label: "认证通过" },
];

function fmtTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function KycPage() {
  const sessionQ = useSession();
  const me = sessionQ.data?.data ?? null;
  const kycQ = useQuery<{ ok: boolean; data?: KycData; message?: string }>({
    queryKey: ["kyc-me"],
    enabled: Boolean(me),
    queryFn: async () => (await fetch("/api/kyc", { cache: "no-store" })).json(),
    refetchInterval: 8000,
  });
  const [realName, setRealName] = useState<string | null>(null);
  const [idCard, setIdCard] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankCard, setBankCard] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const kyc = kycQ.data?.data;
  const status: KycStatus = kyc?.status ?? "unverified";
  const nameValue = realName ?? kyc?.realName ?? "";

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/kyc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          realName: nameValue,
          idCard,
          bankName,
          bankCard: bankCard.replace(/\s+/g, ""),
          agreementSigned: agreed,
        }),
      });
      const json = (await res.json()) as { ok: boolean; data?: KycData; message?: string };
      if (!json.ok) {
        setMsg({ tone: "err", text: json.message ?? "提交失败，请检查填写内容" });
        return;
      }
      setMsg({ tone: "ok", text: "资料已提交，等待平台审核" });
      setIdCard("");
      await kycQ.refetch();
    } catch {
      setMsg({ tone: "err", text: "网络异常，请稍后重试" });
    } finally {
      setBusy(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    height: 38,
    borderRadius: 6,
    border: "1px solid rgba(56,189,248,0.35)",
    background: "rgba(4,13,26,0.8)",
    color: "var(--text1)",
    padding: "0 11px",
    fontSize: 13,
    outline: "none",
  };

  return (
    <HoloPageShell active="portfolio">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>IDENTITY VERIFICATION · PLATFORM REVIEW</span>
          <h1 className={sub.pageTitle}>实名认证</h1>
          <p className={sub.pageDesc}>
            提交真实姓名、身份证号，绑定本人银行卡并签署《港华能源投资保密协议》电子签；审核结果与原因会在本页同步展示，未通过可修改后重新提交。
          </p>
        </div>
        <div className={sub.headActions}>
          <Link href="/me" className={sub.heroBack}>
            <AppIcon name="arrowLeft" size={13} />
            我的持仓
          </Link>
        </div>
      </div>

      {sessionQ.isLoading ? (
        <HoloPanel title="实名认证" en="LOADING">
          <div className={sub.emptyState}>正在读取登录状态…</div>
        </HoloPanel>
      ) : !me ? (
        <HoloPanel title="登录后完成实名认证" en="LOGIN REQUIRED">
          <div className={sub.emptyState}>
            <div style={{ color: "var(--text1)", marginBottom: 12 }}>请先登录后再提交实名认证资料</div>
            <Link href="/login?next=%2Fkyc" className={holo.primaryBtn}>
              登录 / 注册
            </Link>
          </div>
        </HoloPanel>
      ) : kycQ.isLoading ? (
        <HoloPanel title="实名认证" en="LOADING">
          <div className={sub.emptyState}>正在读取认证状态…</div>
        </HoloPanel>
      ) : kycQ.isError || !kyc ? (
        <HoloPanel title="实名认证" en="ERROR">
          <div className={sub.emptyState}>
            实名状态读取失败
            <div className={sub.actionRow} style={{ justifyContent: "center", marginTop: 12 }}>
              <button type="button" className={holo.secondaryBtn} onClick={() => void kycQ.refetch()}>
                重试
              </button>
            </div>
          </div>
        </HoloPanel>
      ) : (
        <>
          <div className={sub.statGrid}>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>当前状态</div>
              <div className={`${sub.statValue}`} style={{ fontSize: 20 }}>
                {KYC_STATUS_TEXT[status]}
              </div>
              <div className={sub.statSub}>平台审核流程</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>真实姓名</div>
              <div className={`${sub.statValue}`} style={{ fontSize: 20 }}>
                {kyc.realName || "—"}
              </div>
              <div className={sub.statSub}>仅用于实名审核</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>身份证号</div>
              <div className={`${sub.statValue} num`} style={{ fontSize: 18 }}>
                {kyc.idCardMasked || "—"}
              </div>
              <div className={sub.statSub}>页面脱敏展示</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>绑定银行卡</div>
              <div className={`${sub.statValue} num`} style={{ fontSize: 15 }}>
                {kyc.bankCardMasked || "—"}
              </div>
              <div className={sub.statSub}>{kyc.bankName || "待绑定"} · 电子签 {kyc.agreementSignedAt ? "已签署" : "未签署"}</div>
            </div>
          </div>

          <div className={sub.twoCol}>
            <HoloPanel
              title="认证状态"
              en="KYC STATUS"
              right={<Pill tone={STATUS_TONE[status]}>{KYC_STATUS_TEXT[status]}</Pill>}
            >
              <div className={sub.profileList}>
                {STEPS.map((step, i) => {
                  const active = step.key === status || (status === "rejected" && step.key === "pending");
                  const done =
                    (status === "pending" && i < 1) ||
                    (status === "verified" && i <= 1) ||
                    status === "rejected";
                  return (
                    <div key={step.key} className={sub.profileRow}>
                      <span>
                        {i + 1}. {step.label}
                      </span>
                      <span className={done ? sub.stepDone : active ? sub.amber : sub.muted}>
                        {done ? "已完成" : active ? "进行中" : "待开始"}
                      </span>
                    </div>
                  );
                })}
                {status === "pending" ? (
                  <div className={sub.summaryBox} style={{ marginTop: 8 }}>
                    资料已提交，平台运营会在审核列表处理；审核结果与备注会自动同步到本页。
                  </div>
                ) : null}
                {status === "verified" ? (
                  <div className={sub.summaryBox} style={{ marginTop: 8 }}>
                    已通过平台审核，无需重复提交。
                  </div>
                ) : null}
                {status === "rejected" ? (
                  <div className={sub.toastBox} style={{ marginTop: 8, borderColor: "rgba(244,63,94,0.4)", background: "rgba(244,63,94,0.1)", color: "#fecdd3" }}>
                    未通过原因：{kyc.reviewNote || "资料不清晰或信息不一致"}。请修改后重新提交。
                  </div>
                ) : null}
              </div>
            </HoloPanel>

            <HoloPanel title="提交资料" en="SUBMIT">
              {status === "verified" ? (
                <div className={sub.emptyState}>
                  已完成实名认证
                  <div className={sub.actionRow} style={{ justifyContent: "center", marginTop: 12 }}>
                    <Link href="/me" className={holo.secondaryBtn}>
                      <AppIcon name="arrowLeft" size={13} />
                      返回我的持仓
                    </Link>
                  </div>
                </div>
              ) : status === "pending" ? (
                <div className={sub.emptyState}>
                  实名资料审核中
                  <br />
                  提交时间：{fmtTime(kyc.submittedAt)}
                  <div className={sub.actionRow} style={{ justifyContent: "center", marginTop: 12 }}>
                    <button type="button" className={holo.secondaryBtn} onClick={() => void kycQ.refetch()}>
                      刷新状态
                    </button>
                  </div>
                </div>
              ) : (
                <div className={sub.subscribeBox}>
                  <label className="flex flex-col gap-1.5 text-[10px] text-[var(--text3)]">
                    真实姓名
                    <input
                      value={nameValue}
                      onChange={(e) => setRealName(e.target.value)}
                      placeholder="请输入身份证上的姓名"
                      style={inputStyle}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[10px] text-[var(--text3)]">
                    身份证号
                    <input
                      value={idCard}
                      onChange={(e) => setIdCard(e.target.value.replace(/[^\dXx]/g, "").slice(0, 18).toUpperCase())}
                      placeholder="请输入 18 位身份证号"
                      style={inputStyle}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[10px] text-[var(--text3)]">
                    开户银行
                    <input
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value.slice(0, 30))}
                      placeholder="例如：中国工商银行深圳分行"
                      style={inputStyle}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[10px] text-[var(--text3)]">
                    本人银行卡号
                    <input
                      value={bankCard}
                      onChange={(e) => setBankCard(e.target.value.replace(/[^\d\s]/g, "").slice(0, 23))}
                      placeholder="请输入本人银行卡号"
                      inputMode="numeric"
                      style={inputStyle}
                    />
                  </label>
                  <div className={sub.confirmBox}>
                    <div className={sub.confirmTitle}>港华能源投资保密协议 · 电子签</div>
                    <p className={sub.note} style={{ margin: 0 }}>
                      签署人确认提交的实名信息、银行卡信息真实有效，对参与能源板块竞标及节能托管项目中知悉的
                      项目资料、定价与结算信息承担保密义务，不向第三方披露或用于与本平台无关的用途。
                    </p>
                    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--text1)]">
                      <input
                        type="checkbox"
                        checked={agreed}
                        onChange={(e) => setAgreed(e.target.checked)}
                        className="h-4 w-4 accent-[#38bdf8]"
                      />
                      我已阅读并同意签署《港华能源投资保密协议》电子签
                    </label>
                  </div>
                  {msg ? (
                    <div className={`${sub.toastBox} ${msg.tone === "ok" ? sub.toastOk : sub.toastErr}`}>{msg.text}</div>
                  ) : null}
                  <button
                    type="button"
                    className={`${holo.primaryBtn} ${holo.primaryBtnWide}`}
                    disabled={busy || !nameValue.trim() || idCard.length < 15 || !bankName.trim() || bankCard.replace(/\s+/g, "").length < 12 || !agreed}
                    onClick={() => void submit()}
                  >
                    {busy ? "提交中…" : status === "rejected" ? "重新提交实名认证" : "提交实名认证"}
                  </button>
                  <p className={sub.note}>
                    提交后进入待审核状态，由平台运营审核通过或驳回；银行卡仅用于入金与结算，页面脱敏展示。
                  </p>
                </div>
              )}
            </HoloPanel>
          </div>
        </>
      )}
    </HoloPageShell>
  );
}
