"use client";

import { useState } from "react";
import Link from "next/link";
import holo from "./holo.module.css";
import sub from "./subpage.module.css";
import { HoloPageShell } from "./HoloPageShell";
import { HoloPanel, Pill } from "./ui";
import { useHostingDetail, useOverview, useSubscribe } from "@/components/invest/hooks";
import { errorMessage, isUnauthorized } from "@/components/invest/api";
import { useSession } from "@/components/Shell";
import { fmtInt } from "@/lib/format";
import { AppIcon } from "@/components/AppIcon";
import { coverOf } from "@/components/invest/ProjectCover";

const PRODUCT_STATUS: Record<string, { label: string; tone: "green" | "cyan" | "amber" | "mute" }> = {
  funding: { label: "募集中", tone: "green" },
  running: { label: "运行中", tone: "cyan" },
  matured: { label: "已到期", tone: "mute" },
  terminated: { label: "已终止", tone: "amber" },
};

const KPI_TIERS = [
  { key: "met", label: "达标", rule: "实际节能率 ≥ 目标节能率", factor: "100%", cls: sub.kpiCardMet },
  { key: "near", label: "接近达标", rule: "≥ 目标节能率 × 80%", factor: "80%", cls: sub.kpiCardNear },
  { key: "miss", label: "未达标", rule: "< 目标节能率 × 80%", factor: "50%", cls: sub.kpiCardMiss },
];

const KPI_LABEL: Record<string, string> = { met: "达标", near: "接近达标", miss: "未达标" };

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function HoloHostingDetail({ code }: { code: string }) {
  const sessionQ = useSession();
  const me = sessionQ.data?.data ?? null;
  const detailQ = useHostingDetail(code);
  const overviewQ = useOverview("5m", { live: false });
  const subscribe = useSubscribe();

  const [amountInput, setAmountInput] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err" | "info"; text: string } | null>(null);

  const detail = detailQ.data;
  const product = detail?.product ?? null;
  const periods = detail?.periods ?? [];
  const statusMeta = product ? PRODUCT_STATUS[product.status] ?? { label: product.status, tone: "cyan" as const } : null;

  const amountText = amountInput ?? (product ? String(product.minAmount) : "");
  const amountNum = Math.floor(Number(amountText));
  const remaining = product?.remaining ?? 0;
  const minAmount = product?.minAmount ?? 0;
  const validAmount = Boolean(product && Number.isFinite(amountNum) && amountNum >= minAmount && amountNum <= remaining);
  const progressPct = product ? Math.min(100, product.progressBp / 100) : 0;

  const applyAmount = (v: number) => {
    setAmountInput(String(Math.max(minAmount, Math.min(remaining, Math.floor(v)))));
  };

  const doSubscribe = () => {
    if (!product || !validAmount || subscribe.isPending) return;
    if (!me) return;
    setMsg(null);
    subscribe.mutate(
      { productId: product.id, code, amount: amountNum },
      {
        onSuccess: (result) => {
          setMsg({
            tone: "ok",
            text: `认购成功：${fmtInt(amountNum)} 积分，已募集 ${fmtInt(result.raised)} / ${fmtInt(product.totalQuota)}。`,
          });
          setAmountInput(null);
          setConfirmOpen(false);
        },
        onError: (err) => {
          setMsg({
            tone: "err",
            text: errorMessage(err) || (isUnauthorized(err) ? "请先登录" : "认购失败，请稍后重试"),
          });
        },
      },
    );
  };

  return (
    <HoloPageShell active="hosting">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>ENERGY HOSTING · EMC PROJECTS</span>
          <h1 className={sub.pageTitle}>节能托管</h1>
          <p className={sub.pageDesc}>
            面向零碳智慧工业园区与低碳工厂的合同能源管理（EMC）及能源费用托管项目：按计划逐日推进募集，到期按规则返还认购本金，节能效益按月度考核分享。
          </p>
        </div>
        <div className={sub.headActions}>
          <Link href="/invest/hosting" className={sub.heroBack}>
            <AppIcon name="arrowLeft" size={13} />
            返回节能托管
          </Link>
        </div>
      </div>

      {detailQ.isLoading ? (
        <HoloPanel title="节能托管项目详情" en="LOADING">
          <div className={sub.emptyState}>正在读取项目详情…</div>
        </HoloPanel>
      ) : detailQ.isError || !product || !statusMeta ? (
        <HoloPanel title="节能托管项目详情" en="NOT FOUND">
          <div className={sub.emptyState}>
            项目读取失败或不存在。
            <div className={sub.actionRow} style={{ justifyContent: "center", marginTop: 12 }}>
              <button type="button" className={holo.secondaryBtn} onClick={() => void detailQ.refetch()}>
                重试
              </button>
              <Link href="/invest/hosting" className={holo.secondaryBtn}>
                <AppIcon name="arrowLeft" size={13} />
                返回节能托管
              </Link>
            </div>
          </div>
        </HoloPanel>
      ) : (
        <>
          <section className={sub.hero}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverOf(product.code, product.name)} alt={`${product.name} 项目示意图`} className={sub.heroCover} />
            <div className={sub.heroOverlay} />
            <div className={sub.heroContent}>
              <div className={sub.heroTop}>
                <Link href="/invest/hosting" className={sub.heroBack}>
                  <AppIcon name="arrowLeft" size={13} />
                  节能托管
                </Link>
                <span className={sub.muted}>/</span>
                <span className={sub.muted}>节能托管</span>
                <span className={sub.muted}>/</span>
                <span className={`${sub.mono}`}>{product.code}</span>
                <Pill tone={statusMeta.tone}>{statusMeta.label}</Pill>
              </div>
              <div>
                <h2 className={sub.heroTitle}>{product.name}</h2>
                <p className={sub.heroSite}>{product.siteName}</p>
              </div>
              {product.tagline ? <p className={sub.heroTagline}>{product.tagline}</p> : null}
              <div className={sub.heroStats}>
                <div className={sub.statCard}>
                  <div className={sub.statLabel}>目标节能率</div>
                  <div className={`${sub.statValue} num`}>{product.targetRatePct}%</div>
                  <div className={sub.statSub}>月度考核基准</div>
                </div>
                <div className={sub.statCard}>
                  <div className={sub.statLabel}>效益分享</div>
                  <div className={`${sub.statValue} num`}>{product.investorSharePct}%</div>
                  <div className={sub.statSub}>节约电费分享比例</div>
                </div>
                <div className={sub.statCard}>
                  <div className={sub.statLabel}>托管期限</div>
                  <div className={`${sub.statValue} num`}>{product.termDays} 天</div>
                  <div className={sub.statSub}>到期按规则返还认购本金</div>
                </div>
                <div className={sub.statCard}>
                  <div className={sub.statLabel}>年效益参考</div>
                  <div className={`${sub.statValue} num ${sub.up}`}>{product.estimatedAnnualPct}%</div>
                  <div className={sub.statSub}>按目标节能率与分享比例测算 · 不构成收益承诺</div>
                </div>
              </div>
            </div>
          </section>

          <div className={sub.detailStickyBar}>
            <div className={sub.detailStickyInfo}>
              <b>{product.name}</b>
              <span>
                年效益参考 {product.estimatedAnnualPct}% · 剩余额度 {fmtInt(remaining)} 积分 · 托管 {product.termDays} 天
              </span>
            </div>
            {product.status === "funding" ? (
              me ? (
                <a href="#subscribe" className={`${holo.primaryBtn} ${sub.detailStickyBtn}`}>
                  立即认购
                </a>
              ) : (
                <Link
                  href={`/login?next=${encodeURIComponent(`/invest/hosting/${code}`)}`}
                  className={`${holo.primaryBtn} ${sub.detailStickyBtn}`}
                >
                  登录后认购
                </Link>
              )
            ) : (
              <Link href="/me" className={`${holo.secondaryBtn} ${sub.detailStickyBtn}`}>
                查看持仓
              </Link>
            )}
          </div>

          <div className={sub.twoCol}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
              <HoloPanel
                title="募集进度"
                en="FUNDING PROGRESS"
                right={<span className={`${sub.mono} ${sub.amber}`}>{progressPct.toFixed(2)}%</span>}
              >
                <div className={sub.progressWrap}>
                  <div className={sub.progressHead}>
                    <span>
                      已募集 <b className="num">{fmtInt(product.raised)}</b> / {fmtInt(product.totalQuota)} 积分
                    </span>
                    <span>剩余额度 {fmtInt(remaining)}</span>
                  </div>
                  <div className={sub.progressTrack}>
                    <span className={sub.progressFill} style={{ width: `${Math.max(2, progressPct)}%` }} />
                  </div>
                  <div className={sub.progressMeta}>
                    <div className={sub.progressMetaItem}>
                      <div className={sub.progressMetaLabel}>起投份额</div>
                      <div className={`${sub.progressMetaValue} num`}>{fmtInt(minAmount)}</div>
                    </div>
                    <div className={sub.progressMetaItem}>
                      <div className={sub.progressMetaLabel}>累计已分享效益</div>
                      <div className={`${sub.progressMetaValue} num ${sub.up}`}>{fmtInt(detail?.totalYield ?? 0)}</div>
                    </div>
                    <div className={sub.progressMetaItem}>
                      <div className={sub.progressMetaLabel}>参与人数</div>
                      <div className={`${sub.progressMetaValue} num`}>{detail?.subscriberCount ?? 0}</div>
                    </div>
                  </div>
                  <p className={sub.note}>
                    项目按计划逐日推进募集，募集满额后转入运行；实际进度以项目页公示为准。
                  </p>
                </div>
              </HoloPanel>

              <HoloPanel title="节能考核与效益分配" en="KPI TIERS">
                <div className={sub.kpiGrid}>
                  {KPI_TIERS.map((tier) => (
                    <div key={tier.key} className={`${sub.kpiCard} ${tier.cls}`}>
                      <div className={sub.kpiCardTitle}>{tier.label}</div>
                      <div className={`${sub.kpiCardRate} num`}>{tier.factor}</div>
                      <div className={sub.kpiCardSub}>
                        {tier.rule}
                        <br />
                        效益分配比例 = 约定分享比例 × {tier.factor}
                      </div>
                    </div>
                  ))}
                </div>
                <p className={sub.note} style={{ marginTop: 10 }}>
                  节能效益分享来自项目实际节约电费，按月度考核档位计提；页面所有金额单位为平台积分，不构成固定收益承诺。
                </p>
              </HoloPanel>

              <HoloPanel
                title="历史考核期"
                en="PERIODS"
                right={<Pill tone="cyan">{periods.length} 期</Pill>}
              >
                {periods.length === 0 ? (
                  <div className={sub.emptyState}>项目尚未产生月度考核与效益分享记录。</div>
                ) : (
                  <div className={sub.scrollArea} style={{ maxHeight: 280 }}>
                    <table className={sub.dataTable}>
                      <thead>
                        <tr>
                          <th>考核期</th>
                          <th className={sub.r}>实际节能率</th>
                          <th>KPI 档位</th>
                          <th className={sub.r}>节能效益池</th>
                          <th>状态</th>
                        </tr>
                      </thead>
                      <tbody>
                        {periods.map((p) => (
                          <tr key={p.id}>
                            <td className={`${sub.mono}`}>{p.periodKey}</td>
                            <td className={`${sub.r} ${sub.mono}`}>{(p.savingRateBp / 100).toFixed(2)}%</td>
                            <td>
                              <span
                                className={`${sub.tag} ${
                                  p.kpiTier === "met" ? sub.tagGreen : p.kpiTier === "near" ? sub.tagGold : sub.tagRed
                                }`}
                              >
                                {KPI_LABEL[p.kpiTier] ?? p.kpiTier}
                              </span>
                            </td>
                            <td className={`${sub.r} ${sub.mono}`}>{fmtInt(p.investorPool)}</td>
                            <td className={sub.muted}>{p.status === "settled" ? "已结算" : "待结算"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </HoloPanel>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
              <HoloPanel
                id="subscribe"
                title="参与认购"
                en="SUBSCRIBE"
                right={<Pill tone={product.status === "funding" ? "green" : "mute"}>{statusMeta.label}</Pill>}
              >
                {!me ? (
                  <div className={sub.emptyState}>
                    <div style={{ color: "var(--text1)", marginBottom: 6 }}>登录后参与节能托管认购</div>
                    <div style={{ marginBottom: 12 }}>未登录可浏览项目进度与考核规则</div>
                    <Link href={`/login?next=${encodeURIComponent(`/invest/hosting/${code}`)}`} className={holo.primaryBtn}>
                      登录 / 注册
                    </Link>
                  </div>
                ) : product.status !== "funding" ? (
                  <div className={sub.emptyState}>
                    项目当前状态为「{statusMeta.label}」，暂不开放认购。
                    <div className={sub.actionRow} style={{ justifyContent: "center", marginTop: 10 }}>
                      <Link href="/me" className={holo.secondaryBtn}>
                        查看我的托管持仓 →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className={sub.subscribeBox}>
                    {overviewQ.data ? (
                      <div className={sub.summaryBox}>
                        <div className={sub.summaryRow}>
                          <span>今日额度</span>
                          <span className={`${sub.mono}`}>
                            已用 {fmtInt(overviewQ.data.budget.used)} / {fmtInt(overviewQ.data.budget.limit)}
                          </span>
                        </div>
                        <div className={sub.summaryRow}>
                          <span>剩余可用额度</span>
                          <span className={sub.mono}>{fmtInt(overviewQ.data.budget.remaining)} 积分</span>
                        </div>
                      </div>
                    ) : null}

                    <div>
                      <div className={sub.fieldLabel}>
                        <span>认购份额（积分）</span>
                        <span>可认购 {fmtInt(minAmount)} – {fmtInt(remaining)}</span>
                      </div>
                      <input
                        className={sub.amountInput}
                        inputMode="numeric"
                        value={amountText}
                        onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ""))}
                        aria-label="认购积分"
                        style={{ marginTop: 6 }}
                      />
                    </div>

                    <div className={sub.quickBtns}>
                      {[minAmount, 10000, 50000, remaining]
                        .filter((v, i, arr) => v >= minAmount && v <= remaining && arr.indexOf(v) === i)
                        .map((v) => (
                          <button key={v} type="button" className={sub.quickBtn} onClick={() => applyAmount(v)}>
                            {v === remaining ? "全部剩余" : fmtInt(v)}
                          </button>
                        ))}
                    </div>

                    <div className={sub.summaryBox}>
                      <div className={sub.summaryRow}>
                        <span>本次认购</span>
                        <span className={`${sub.mono}`}>{validAmount ? `${fmtInt(amountNum)} 积分` : "金额无效"}</span>
                      </div>
                      <div className={sub.summaryRow}>
                        <span>目标节能率 / 分享比例</span>
                        <span className={`${sub.mono}`}>
                          {product.targetRatePct}% / {product.investorSharePct}%
                        </span>
                      </div>
                      <div className={sub.summaryRow}>
                        <span>托管期限</span>
                        <span className={`${sub.mono}`}>{product.termDays} 天</span>
                      </div>
                    </div>

                    {msg ? (
                      <div className={`${sub.toastBox} ${msg.tone === "ok" ? sub.toastOk : msg.tone === "err" ? sub.toastErr : ""}`}>
                        {msg.text}
                        {msg.tone === "ok" || msg.tone === "err" ? (
                          <Link href="/me" className={holo.textLinkBtn} style={{ marginLeft: 8 }}>
                            查看我的持仓
                          </Link>
                        ) : null}
                      </div>
                    ) : null}

                    {confirmOpen && validAmount ? (
                      <div className={sub.confirmBox}>
                        <div className={sub.confirmTitle}>确认认购信息</div>
                        <div className={sub.summaryBox}>
                          <div className={sub.summaryRow}>
                            <span>认购项目</span>
                            <span>{product.name}</span>
                          </div>
                          <div className={sub.summaryRow}>
                            <span>认购份额</span>
                            <span className={`${sub.mono}`}>{fmtInt(amountNum)} 积分</span>
                          </div>
                          <div className={sub.summaryRow}>
                            <span>托管期限</span>
                            <span className={`${sub.mono}`}>{product.termDays} 天</span>
                          </div>
                          <div className={sub.summaryRow}>
                            <span>年效益参考</span>
                            <span className={`${sub.mono}`}>{product.estimatedAnnualPct}%（不构成收益承诺）</span>
                          </div>
                        </div>
                        <p className={sub.note}>
                          提交后份额按项目规则锁定至到期，节能效益按月度考核分享；平台积分不可提现、不可转让。
                        </p>
                        <div className={sub.actionRow}>
                          <button
                            type="button"
                            className={holo.secondaryBtn}
                            disabled={subscribe.isPending}
                            onClick={() => setConfirmOpen(false)}
                          >
                            返回修改
                          </button>
                          <button
                            type="button"
                            className={holo.primaryBtn}
                            disabled={subscribe.isPending}
                            onClick={doSubscribe}
                          >
                            {subscribe.isPending ? "提交中…" : "确认提交认购"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`${holo.primaryBtn} ${holo.primaryBtnWide}`}
                          disabled={!validAmount || subscribe.isPending}
                          onClick={() => setConfirmOpen(true)}
                        >
                          {validAmount ? `确认认购 ${fmtInt(amountNum)} 积分` : "确认认购"}
                        </button>
                        <p className={sub.note}>
                          提交前请确认份额与期限；认购后份额按项目规则锁定至到期，节能效益按月度考核分享。平台积分不可提现、不可转让。
                        </p>
                      </>
                    )}
                  </div>
                )}
              </HoloPanel>

              <HoloPanel title="项目档案" en="PROJECT FILE">
                <div className={sub.profileList}>
                  <div className={sub.profileRow}>
                    <span>项目编号</span>
                    <span className={`${sub.mono}`}>{product.code}</span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>基准月能耗</span>
                    <span className={`${sub.mono}`}>
                      {typeof product.baselineKwhMonth === "number" ? `${fmtInt(product.baselineKwhMonth)} kWh` : "—"}
                    </span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>基准电价</span>
                    <span className={`${sub.mono}`}>
                      {typeof product.unitPriceFen === "number" ? `${(product.unitPriceFen / 100).toFixed(2)} 元/kWh` : "—"}
                    </span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>风险等级</span>
                    <span>{product.riskLevel === "low" ? "低" : product.riskLevel === "high" ? "高" : "中"}</span>
                  </div>
                  <div className={sub.profileRow}>
                    <span>创建时间</span>
                    <span className={`${sub.mono}`}>{formatDate(product.createdAt)}</span>
                  </div>
                  {product.endAt ? (
                    <div className={sub.profileRow}>
                      <span>到期时间</span>
                      <span className={`${sub.mono}`}>{formatDate(product.endAt)}</span>
                    </div>
                  ) : null}
                </div>
                <div className={sub.actionRow} style={{ marginTop: 10 }}>
                  <Link href="/me" className={holo.secondaryBtn}>
                    我的托管持仓 →
                  </Link>
                </div>
              </HoloPanel>
            </div>
          </div>
        </>
      )}
    </HoloPageShell>
  );
}
