"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";
import { HoloPageShell } from "./HoloPageShell";
import { HoloPanel, Pill } from "./ui";
import { useSession } from "@/components/Shell";
import { useOverview } from "@/components/invest/hooks";
import { fmtInt } from "@/lib/format";
import { sectorLabel } from "./scene-data";
import { KYC_STATUS_TEXT, type KycStatus } from "@/lib/kyc";
import { AppIcon } from "@/components/AppIcon";
import { BrandAvatar } from "@/components/BrandAvatar";

type SectorTicketRow = {
  id: number;
  roundId: number;
  roundCode: string;
  sectorKeys: string[];
  count: number;
  stakePerSector: number;
  totalStake: number;
  odds: number;
  status: string;
  payout: number;
  createdAt: string;
  settledAt: string | null;
  settleTime: string;
  winners: string[] | null;
  leader: string | null;
};

type LedgerRow = {
  id: number;
  amount: number;
  type: string;
  refId: string | null;
  balanceAfter: number | null;
  remark: string | null;
  createdAt: string;
};

type MeProfile = {
  id: number;
  username: string;
  nickname: string;
  role: string;
  status: string;
  balance: number;
  frozen: number;
  kycStatus?: string;
  kycReviewNote?: string;
};

type RechargeChannel = {
  id: string;
  name: string;
  accountName: string;
  accountNo: string;
  bankName: string;
  qrCodeUrl: string;
  note: string;
  enabled: boolean;
};

const KYC_TONE: Record<KycStatus, "cyan" | "amber" | "green" | "red"> = {
  unverified: "cyan",
  pending: "amber",
  verified: "green",
  rejected: "red",
};

const LEDGER_TYPE_TEXT: Record<string, string> = {
  grant: "积分发放",
  bet: "竞标参与",
  payout: "竞标激励",
  refund: "份额退回",
  rake: "服务费",
  deposit: "积分入账",
  withdraw: "积分转出",
  hosting_subscribe: "托管认购",
  hosting_refund: "托管认购退回",
  hosting_yield: "节能效益分享",
  hosting_principal: "托管本金返还",
  signin: "签到奖励",
  task: "任务奖励",
  invite: "邀请奖励",
  adjust: "平台调整",
};

function clientLedgerRemark(type: string, remark: string | null | undefined) {
  const text = (remark ?? "").trim().replace(/碳积分/g, "平台积分");
  if (!text) return LEDGER_TYPE_TEXT[type] ?? "积分变动";
  if (/后台|管理端|管理员|平台管理员|测试|模拟|mock|admin/i.test(text)) {
    return LEDGER_TYPE_TEXT[type] ?? "积分变动";
  }
  return text;
}

const BET_STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: "待公布", cls: sub.tagGold },
  won: { label: "中标", cls: sub.tagRed },
  lost: { label: "未中标", cls: sub.tagGreen },
};

const HOSTING_STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: "持有中", cls: sub.tagGreen },
  matured: { label: "已到期", cls: sub.tag },
  terminated: { label: "已终止", cls: sub.tagRed },
};

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function HoloPortfolioPage() {
  const sessionQ = useSession();
  const me = sessionQ.data?.data ?? null;
  const loggedIn = Boolean(me);

  const profileQ = useQuery<{ ok: boolean; data?: MeProfile }>({
    queryKey: ["holo-me-profile"],
    enabled: loggedIn,
    queryFn: async () => (await fetch("/api/me")).json(),
    refetchInterval: 15000,
  });
  const overviewQ = useOverview("5m", { live: true });
  const overview = overviewQ.data;
  const overviewUnauthorized = Boolean(overviewQ.error && !overview && loggedIn);

  const sectorBetsQ = useQuery<{ ok: boolean; data?: SectorTicketRow[] }>({
    queryKey: ["holo-me-sector-bets"],
    enabled: loggedIn,
    queryFn: async () => (await fetch("/api/me/sector-bets?limit=80")).json(),
    refetchInterval: 8000,
  });
  const ledgerQ = useQuery<{ ok: boolean; data?: LedgerRow[] }>({
    queryKey: ["holo-me-ledger"],
    enabled: loggedIn,
    queryFn: async () => (await fetch("/api/me/ledger?limit=40")).json(),
    refetchInterval: 12000,
  });
  const channelsQ = useQuery<{ ok: boolean; data?: RechargeChannel[] }>({
    queryKey: ["recharge-channels"],
    queryFn: async () => (await fetch("/api/recharge-channels", { cache: "no-store" })).json(),
    refetchInterval: 15000,
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<"all" | "sector" | "hosting" | "other">("all");

  const profile = profileQ.data?.data;
  const kycStatus = (profile?.kycStatus ?? "unverified") as KycStatus;
  const channels = channelsQ.data?.data ?? [];
  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((v) => (v === id ? null : v)), 2000);
    } catch {
      /* 剪贴板不可用时忽略 */
    }
  };
  const sectorBets = sectorBetsQ.data?.data ?? [];
  const ledger = ledgerQ.data?.data ?? [];
  const isSectorLedger = (type: string) => ["bet", "payout", "refund", "rake"].includes(type);
  const isHostingLedger = (type: string) => type.startsWith("hosting_");
  const filteredLedger = ledger.filter((row) => {
    if (ledgerFilter === "all") return true;
    if (ledgerFilter === "sector") return isSectorLedger(row.type);
    if (ledgerFilter === "hosting") return isHostingLedger(row.type);
    return !isSectorLedger(row.type) && !isHostingLedger(row.type);
  });
  const subscriptions = overview?.hosting.subscriptions ?? [];
  const openBets = sectorBets.filter((b) => b.status === "open");
  const openStake = openBets.reduce((sum, b) => sum + b.totalStake, 0);
  const balance = profile?.balance ?? me?.balance;
  const frozen = profile?.frozen ?? 0;

  const spentPct =
    overview && overview.budget.limit > 0
      ? Math.min(100, Math.round((overview.budget.used / overview.budget.limit) * 1000) / 10)
      : 0;

  const kycStepIndex = kycStatus === "verified" ? 2 : kycStatus === "pending" || kycStatus === "rejected" ? 1 : 0;
  const KYC_STEPS = ["提交资料", "平台审核", "认证结果"];

  return (
    <HoloPageShell active="portfolio">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>MY ACCOUNT · ENERGY OPERATIONS</span>
          <h1 className={sub.pageTitle}>我的持仓</h1>
          <p className={sub.pageDesc}>
            港华能源能源板块竞标记录（每期 1 个中标结果，可选 1–5 个板块）、零碳智慧工业园区节能托管项目权益与积分流水集中展示。
          </p>
        </div>
        <div className={sub.headActions}>
          <Link href="/signal" className={holo.secondaryBtn}>
            <AppIcon name="arrowLeft" size={14} />
            返回运营总览
          </Link>
          <Link href="/world" className={holo.secondaryBtn}>
            <AppIcon name="globe" size={14} />
            查看全球情报
          </Link>
        </div>
      </div>

      {sessionQ.isLoading ? (
        <HoloPanel title="账户持仓" en="LOADING">
          <div className={sub.emptyState}>正在读取账户信息…</div>
        </HoloPanel>
      ) : !loggedIn ? (
        <HoloPanel title="登录后查看持仓" en="LOGIN REQUIRED">
          <div className={sub.emptyState}>
            <div style={{ fontSize: 13, color: "var(--text1)", marginBottom: 6 }}>尚未登录，登录后可查看积分、竞标记录与节能托管权益</div>
            <div style={{ marginBottom: 14 }}>未登录也可浏览运营总览与全球情报</div>
            <Link href="/login?next=%2Fme" className={holo.primaryBtn}>
              登录 / 注册
            </Link>
          </div>
        </HoloPanel>
      ) : (
        <>
          <nav className={sub.anchorNav} aria-label="我的持仓页内导航">
            {[
              ["me-overview", "账户概览"],
              ["me-bets", "竞标记录"],
              ["me-hosting", "托管持仓"],
              ["me-stats", "历史表现"],
              ["me-ledger", "积分流水"],
              ["me-kyc", "实名认证"],
            ].map(([id, label]) => (
              <a key={id} href={`#${id}`} className={sub.anchorLink}>
                {label}
              </a>
            ))}
          </nav>

          <div id="me-overview" className={sub.accountBanner}>
            <BrandAvatar size={46} />
            <div className={sub.accountInfo}>
              <div className={sub.accountName}>{profile?.nickname ?? me?.nickname ?? "港华用户"}</div>
              <div className={sub.accountMeta}>
                @{profile?.username ?? "user"} · {KYC_STATUS_TEXT[kycStatus]}
              </div>
            </div>
          </div>
          <div className={sub.statGrid}>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>可用积分</div>
              <div className={`${sub.statValue} num`}>{typeof balance === "number" ? fmtInt(balance) : "—"}</div>
              <div className={sub.statSub}>冻结 {fmtInt(frozen)} 积分</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>今日剩余额度</div>
              <div className={`${sub.statValue} num`}>
                {overview ? fmtInt(overview.budget.remaining) : "—"}
              </div>
              <div className={sub.statSub}>
                {overview ? `已用 ${fmtInt(overview.budget.used)} / ${fmtInt(overview.budget.limit)}` : "读取额度中…"}
              </div>
              {overview ? (
                <div className={sub.progressTrack} style={{ marginTop: 6 }}>
                  <span className={sub.progressFill} style={{ width: `${Math.max(2, spentPct)}%` }} />
                </div>
              ) : null}
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>托管认购本金</div>
              <div className={`${sub.statValue} num`}>
                {overview ? fmtInt(overview.hosting.principalLocked) : "—"}
              </div>
              <div className={sub.statSub}>持有中 {overview?.hosting.activeCount ?? 0} 笔</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>累计效益分享</div>
              <div className={`${sub.statValue} num ${sub.up}`}>
                {overview ? fmtInt(overview.hosting.totalYield) : "—"}
              </div>
              <div className={sub.statSub}>来自节能托管月度考核</div>
            </div>
            <div className={sub.statCard}>
              <div className={sub.statLabel}>待公布竞标单</div>
              <div className={`${sub.statValue} num ${sub.amber}`}>{openBets.length}</div>
              <div className={sub.statSub}>参与份额 {fmtInt(openStake)} 积分</div>
            </div>
          </div>

          {overviewQ.isError ? (
            <div className={sub.toastBox}>
              {overviewUnauthorized ? "登录状态已失效，请重新登录。" : "账户概览读取失败。"}
              <button
                type="button"
                className={holo.textLinkBtn}
                style={{ marginLeft: 8 }}
                onClick={() => void overviewQ.refetch()}
              >
                重试
              </button>
            </div>
          ) : null}

          <div className={sub.twoCol}>
            <HoloPanel
              id="me-bets"
              title="板块竞标记录"
              en="SECTOR RECORDS"
              right={<Pill tone={openBets.length > 0 ? "amber" : "cyan"}>待公布 {openBets.length} 单</Pill>}
            >
              {sectorBetsQ.isLoading ? (
                <div className={sub.emptyState}>正在读取竞标记录…</div>
              ) : sectorBets.length === 0 ? (
                <div className={sub.emptyState}>
                  暂无板块竞标记录。
                  <br />
                  <Link href="/signal?view=sector" className={holo.textLinkBtn}>
                    前往板块竞标参与本期 →
                  </Link>
                </div>
              ) : (
                <div className={`${sub.scrollArea}`} style={{ maxHeight: 360 }}>
                  <table className={sub.dataTable}>
                    <thead>
                      <tr>
                        <th>期号</th>
                        <th>选中板块</th>
                        <th className={sub.r}>参与份额</th>
                        <th>状态</th>
                        <th className={sub.r}>激励</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectorBets.slice(0, 40).map((ticket) => {
                        const meta = BET_STATUS[ticket.status] ?? { label: ticket.status, cls: sub.tag };
                        const hit = ticket.status === "won";
                        return (
                          <tr key={`${ticket.roundId}-${ticket.id}`}>
                            <td className={`${sub.mono} align-top`}>{ticket.roundCode.replace(/^5m-/, "")}</td>
                            <td>
                              <div className={sub.ticketSectors}>
                                {ticket.sectorKeys.map((key) => (
                                  <span key={key} className={`${sub.tag} ${sub.ticketSectorTag}`}>
                                    {sectorLabel(key)}
                                  </span>
                                ))}
                              </div>
                              <div className={sub.ticketSub}>
                                选 {ticket.count} 个 · 倍数 ×{ticket.odds}
                              </div>
                            </td>
                            <td className={`${sub.r} ${sub.mono} align-top`}>
                              {fmtInt(ticket.totalStake)}
                              <div className={sub.ticketSub}>
                                {fmtInt(ticket.stakePerSector)} × {ticket.count}
                              </div>
                            </td>
                            <td className="align-top">
                              <span className={`${sub.tag} ${meta.cls}`}>{meta.label}</span>
                            </td>
                            <td className={`${sub.r} ${sub.mono} align-top ${hit ? sub.up : ticket.status === "lost" ? sub.down : sub.muted}`}>
                              {hit ? `+${fmtInt(ticket.payout)}` : ticket.status === "lost" ? "0" : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </HoloPanel>

            <HoloPanel
              id="me-hosting"
              title="节能托管持仓"
              en="ENERGY HOSTING"
              right={<Pill tone="cyan">{overview?.hosting.activeCount ?? 0} 笔持有</Pill>}
            >
              {overviewQ.isLoading && !overview ? (
                <div className={sub.emptyState}>正在读取托管持仓…</div>
              ) : subscriptions.length === 0 ? (
                <div className={sub.emptyState}>
                  暂无节能托管持仓。
                  <br />
                  <Link href="/invest/hosting" className={holo.textLinkBtn}>
                    去节能托管查看项目 →
                  </Link>
                </div>
              ) : (
                <div className={`${sub.scrollArea}`} style={{ maxHeight: 360 }}>
                  {subscriptions.map((item) => {
                    const meta = HOSTING_STATUS[item.status] ?? { label: item.status, cls: sub.tag };
                    return (
                      <div key={item.id} className={sub.holdingCard}>
                        <div className={sub.holdingHead}>
                          <span className={sub.holdingName}>{item.productName}</span>
                          <span className={`${sub.tag} ${meta.cls}`}>{meta.label}</span>
                        </div>
                        <div className={sub.holdingMeta}>
                          <span>{item.siteName}</span>
                          <span>
                            目标 {item.targetRateBp / 100}% · 分享 {item.investorShareBp / 100}%
                          </span>
                          <span>{item.termDays} 天</span>
                        </div>
                        <div className={sub.holdingFoot}>
                          <span className={sub.mono}>
                            认购本金 {fmtInt(item.amount)} 积分 · 到期 {formatTime(item.lockedUntil)}
                          </span>
                          <Link href={`/invest/hosting/${item.productId}`} className={sub.hostingMiniLink}>
                            查看项目 →
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </HoloPanel>
          </div>

          <div className={sub.twoColEven}>
            <HoloPanel id="me-stats" title="能源板块竞标表现" en="SECTOR STATS">
              {overview ? (
                <div className={sub.profileList}>
                  <div className={sub.profileRow}>
                    <span>累计参与 / 已结算</span>
                    <span className={`${sub.mono}`}>
                      {overview.sector.bets} 单 / {overview.sector.settledBets} 单
                    </span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>中标单数</span>
                    <span className={`${sub.mono} ${sub.up}`}>{overview.sector.hits} 单</span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>历史中标率</span>
                    <span className={`${sub.mono}`}>
                      {overview.sector.settledBets > 0
                        ? `${(overview.sector.hitRate * 100).toFixed(1)}%`
                        : "—"}
                    </span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>累计参与份额</span>
                    <span className={`${sub.mono}`}>{fmtInt(overview.sector.staked)} 积分</span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>累计激励发放</span>
                    <span className={`${sub.mono}`}>{fmtInt(overview.sector.payout)} 积分</span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>净激励</span>
                    <span className={`${sub.mono} ${overview.sector.net >= 0 ? sub.up : sub.down}`}>
                      {overview.sector.net >= 0 ? "+" : ""}
                      {fmtInt(overview.sector.net)} 积分
                    </span>
                  </div>
                </div>
              ) : (
                <div className={sub.emptyState}>暂无竞标统计，结果公布后自动更新。</div>
              )}
            </HoloPanel>

            <HoloPanel id="me-ledger" title="积分流水" en="LEDGER" right={<Pill tone="cyan">最近 {filteredLedger.length} 条</Pill>}>
              <div className={sub.ledgerFilter} role="group" aria-label="积分流水类型筛选">
                {[
                  ["all", "全部"],
                  ["sector", "竞标"],
                  ["hosting", "节能托管"],
                  ["other", "其他"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`${sub.ledgerChip} ${ledgerFilter === key ? sub.ledgerChipActive : ""}`}
                    aria-pressed={ledgerFilter === key}
                    onClick={() => setLedgerFilter(key as "all" | "sector" | "hosting" | "other")}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {ledgerQ.isLoading ? (
                <div className={sub.emptyState}>正在读取积分流水…</div>
              ) : filteredLedger.length === 0 ? (
                <div className={sub.emptyState}>{ledger.length === 0 ? "暂无积分流水。" : "当前类型下暂无积分流水。"}</div>
              ) : (
                <div className={`${sub.scrollArea}`} style={{ maxHeight: 300 }}>
                  <table className={sub.dataTable}>
                    <thead>
                      <tr>
                        <th>时间</th>
                        <th>类型</th>
                        <th className={sub.r}>变动</th>
                        <th className={sub.r}>余额</th>
                        <th>备注</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLedger.slice(0, 30).map((row) => (
                        <tr key={row.id}>
                          <td className={`${sub.mono} ${sub.muted}`}>{formatTime(row.createdAt)}</td>
                          <td>{LEDGER_TYPE_TEXT[row.type] ?? row.type}</td>
                          <td className={`${sub.r} ${sub.mono} ${row.amount >= 0 ? sub.up : sub.down}`}>
                            {row.amount >= 0 ? "+" : ""}
                            {fmtInt(row.amount)}
                          </td>
                          <td className={`${sub.r} ${sub.mono}`}>
                            {typeof row.balanceAfter === "number" ? fmtInt(row.balanceAfter) : "—"}
                          </td>
                          <td className={sub.muted} title={clientLedgerRemark(row.type, row.remark)}>
                            {clientLedgerRemark(row.type, row.remark).slice(0, 26)}
                            {clientLedgerRemark(row.type, row.remark).length > 26 ? "…" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </HoloPanel>
          </div>

          <div className={sub.twoColEven}>
            <HoloPanel
              id="me-kyc"
              title="实名认证"
              en="KYC VERIFICATION"
              right={<Pill tone={KYC_TONE[kycStatus]}>{KYC_STATUS_TEXT[kycStatus]}</Pill>}
            >
              {kycStatus === "rejected" && profile?.kycReviewNote ? (
                <div className={sub.kycReject}>驳回原因：{profile.kycReviewNote}</div>
              ) : null}
              <div className={sub.kycSteps} aria-label="实名认证进度">
                {KYC_STEPS.map((label, i) => (
                  <div
                    key={label}
                    className={`${sub.kycStep} ${
                      kycStatus === "rejected" && i === 1
                        ? sub.kycStepRejected
                        : i < kycStepIndex
                          ? sub.kycStepDone
                          : i === kycStepIndex
                            ? sub.kycStepActive
                            : ""
                    }`}
                  >
                    <span className={sub.kycStepDot}>{kycStatus === "rejected" && i === 1 ? "!" : i < kycStepIndex ? "✓" : i + 1}</span>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              <div className={sub.profileList}>
                <div className={sub.profileRow}>
                  <span>认证状态</span>
                  <span>{KYC_STATUS_TEXT[kycStatus]}</span>
                </div>
                <div className={sub.profileRow}>
                  <span>真实姓名</span>
                  <span>{profile?.kycStatus === "verified" ? "已认证" : profile?.kycStatus === "pending" ? "审核中" : "—"}</span>
                </div>
                {profile?.kycReviewNote ? (
                  <div className={sub.profileRow}>
                    <span>审核备注</span>
                    <span className={sub.muted}>{profile.kycReviewNote}</span>
                  </div>
                ) : null}
              </div>
              <div className={sub.actionRow} style={{ marginTop: 10 }}>
                <Link href="/kyc" className={holo.secondaryBtn}>
                  {kycStatus === "verified" ? "查看实名信息" : kycStatus === "pending" ? "查看审核进度" : kycStatus === "rejected" ? "修改并重新提交" : "前往实名认证 →"}
                </Link>
              </div>
            </HoloPanel>

            <HoloPanel
              title="充值通道"
              en="RECHARGE CHANNELS"
              right={<Pill tone="cyan">{channels.length} 个通道</Pill>}
            >
              {channelsQ.isLoading ? (
                <div className={sub.emptyState}>正在读取充值通道…</div>
              ) : channels.length === 0 ? (
                <div className={sub.emptyState}>充值通道暂未开放，请稍后再试。</div>
              ) : (
                <>
                  <div className={`${sub.scrollArea}`} style={{ maxHeight: 280 }}>
                    {channels.map((c) => (
                      <div key={c.id} className={sub.holdingCard}>
                        <div className={sub.holdingHead}>
                          <span className={sub.holdingName}>{c.name}</span>
                          <span className={`${sub.tag} ${sub.tagGreen}`}>可用</span>
                        </div>
                        <div className={sub.holdingMeta}>
                          {c.accountName ? <span>收款方：{c.accountName}</span> : null}
                          {c.bankName ? <span>机构：{c.bankName}</span> : null}
                        </div>
                        {c.accountNo ? (
                          <div className={sub.holdingFoot}>
                            <span className={`${sub.mono}`} style={{ fontSize: 12, color: "var(--text1)" }}>
                              {c.accountNo}
                            </span>
                            <button
                              type="button"
                              className={sub.quickBtn}
                              onClick={() => void copyText(c.accountNo, c.id)}
                            >
                              {copiedId === c.id ? "已复制" : "复制账号"}
                            </button>
                          </div>
                        ) : null}
                        {c.qrCodeUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={c.qrCodeUrl}
                            alt={`${c.name} 收款二维码`}
                            style={{ width: 96, height: 96, objectFit: "contain", borderRadius: 4, background: "#fff", padding: 4 }}
                          />
                        ) : null}
                        {c.note ? <p className={sub.note}>{c.note}</p> : null}
                      </div>
                    ))}
                  </div>
                  <p className={sub.note} style={{ marginTop: 8 }}>
                    选择充值通道并完成转账后，平台核对后入账积分。
                  </p>
                </>
              )}
            </HoloPanel>
          </div>

          <div className={sub.quickGrid}>
            <Link href="/signal?view=sector" className={sub.quickCard}>
              <span className={sub.quickCardTitle}>
                <span className={sub.quickCardIcon}><AppIcon name="target" size={15} /></span>
                能源板块竞标
              </span>
              <span className={sub.quickCardSub}>5 分钟一期 · 每期公布 1 个中标板块</span>
            </Link>
            <Link href="/world" className={sub.quickCard}>
              <span className={sub.quickCardTitle}>
                <span className={sub.quickCardIcon}><AppIcon name="globe" size={15} /></span>
                全球情报
              </span>
              <span className={sub.quickCardSub}>航运 / 地缘 / 能源 / 政策情报</span>
            </Link>
            <Link href="/invest/hosting" className={sub.quickCard}>
              <span className={sub.quickCardTitle}>
                <span className={sub.quickCardIcon}><AppIcon name="leaf" size={15} /></span>
                节能托管项目
              </span>
              <span className={sub.quickCardSub}>按计划逐日推进 · 查看项目详情</span>
            </Link>
            <Link href="/history" className={sub.quickCard}>
              <span className={sub.quickCardTitle}>
                <span className={sub.quickCardIcon}><AppIcon name="history" size={15} /></span>
                历史指标
              </span>
              <span className={sub.quickCardSub}>能源板块竞标 · 频次与滚动趋势</span>
            </Link>
            <Link href="/kyc" className={sub.quickCard}>
              <span className={sub.quickCardTitle}>
                <span className={sub.quickCardIcon}><AppIcon name="kyc" size={15} /></span>
                实名认证
              </span>
              <span className={sub.quickCardSub}>{KYC_STATUS_TEXT[kycStatus]} · 平台审核</span>
            </Link>
          </div>
        </>
      )}
    </HoloPageShell>
  );
}
