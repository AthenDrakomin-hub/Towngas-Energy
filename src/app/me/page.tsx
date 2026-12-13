"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Shell, useSession } from "@/components/Shell";
import { Button } from "@/components/ui/form/Button";
import { EChart } from "@/components/EChart";
import type { EChartsOption } from "echarts";
import { COPY, LEDGER_COPY } from "@/lib/copy";
import { fmtInt, fmtPct, fmtSigned } from "@/lib/format";
import { recordStatusText, sideText } from "@/components/hall/labels";
import { ColorCard, Tag, Progress, Empty, Alert } from "@/components/ui/enterprise";

const MENU = [
  { key: "info", label: "账户信息", icon: "👤" },
  { key: "manage", label: "账户管理", icon: "⚙️" },
  { key: "funds", label: "碳积分账户", icon: "🪙" },
  { key: "trades", label: "参与记录", icon: "📊" },
] as const;

type MenuKey = (typeof MENU)[number]["key"];

const SUB_TABS = [
  { key: "bets", label: "研判记录" },
  { key: "ledger", label: "积分流水" },
  { key: "curve", label: "激励曲线" },
] as const;

type SubTabKey = (typeof SUB_TABS)[number]["key"];

/** 贡献徽章（原「成就墙」） */
const ACH_NAMES: Record<string, { name: string; icon: string }> = {
  first_step: { name: "首次研判", icon: "◈" },
  ten_rounds: { name: "周期常客", icon: "◇" },
  half_century: { name: "长期观察者", icon: "◉" },
  sharp_eye: { name: "结构洞察", icon: "◆" },
  profit_10k: { name: "节能贡献者", icon: "★" },
  volume_100k: { name: "长期参与者", icon: "▣" },
};

export default function MePage() {
  const { data: session } = useSession();
  const me = session?.data ?? null;
  const [menu, setMenu] = useState<MenuKey>("info");
  const [subTab, setSubTab] = useState<SubTabKey>("bets");
  const [days, setDays] = useState(30);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setCooldownUntil(Number(localStorage.getItem("cnx_cooldown_until") ?? 0));
  }, []);

  // 冷靜期剩餘時間：必須自己走，否則提示會一直停在「剩 N 分鐘」，到期也不消失
  const [cooldownLeft, setCooldownLeft] = useState(0);
  useEffect(() => {
    const update = () => setCooldownLeft(Math.max(0, cooldownUntil - Date.now()));
    update();
    if (!cooldownUntil) return;
    const timer = setInterval(update, 15000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const stats = useQuery({
    queryKey: ["me-stats"],
    enabled: Boolean(me),
    queryFn: async () => (await fetch("/api/me/stats")).json(),
    refetchInterval: 10000,
  });
  const bets = useQuery({
    queryKey: ["me-bets"],
    enabled: Boolean(me),
    queryFn: async () => (await fetch("/api/me/bets?limit=80")).json(),
    refetchInterval: 12000,
  });
  const ledger = useQuery({
    queryKey: ["me-ledger"],
    enabled: Boolean(me),
    queryFn: async () => (await fetch("/api/me/ledger?limit=80")).json(),
    refetchInterval: 12000,
  });
  const curve = useQuery({
    queryKey: ["me-curve", days],
    enabled: Boolean(me) && subTab === "curve",
    queryFn: async () => (await fetch(`/api/me/curve?days=${days}`)).json(),
  });
  const tasks = useQuery({
    queryKey: ["me-tasks"],
    enabled: Boolean(me),
    queryFn: async () => (await fetch("/api/tasks")).json(),
    refetchInterval: 20000,
  });
  const achievements = useQuery({
    queryKey: ["me-ach"],
    enabled: Boolean(me),
    queryFn: async () => (await fetch("/api/me/achievements")).json(),
  });

  if (!me) {
    return (
      <Shell>
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
          <p className="text-sm text-gray-500">尚未接入平台，登录后可查看碳积分与研判记录</p>
          <Link href="/login">
            <Button>接入平台</Button>
          </Link>
        </div>
      </Shell>
    );
  }

  const s = stats.data?.data ?? {};
  const curveRows: { day: string; profit: number }[] = curve.data?.data ?? [];
  const curveOption: EChartsOption | null = curveRows.length
    ? {
        backgroundColor: "transparent",
        grid: { left: 52, right: 14, top: 24, bottom: 26 },
        tooltip: { trigger: "axis", backgroundColor: "rgba(255,255,255,0.98)", borderColor: "#e5e7eb", textStyle: { fontSize: 11, color: "#1f2937" } },
        xAxis: { type: "category", data: curveRows.map((r) => r.day), axisLine: { lineStyle: { color: "#e5e7eb" } }, axisLabel: { color: "#9ca3af", fontSize: 10 }, splitLine: { show: false } },
        yAxis: { type: "value", axisLine: { show: false }, axisLabel: { color: "#9ca3af", fontSize: 10 }, splitLine: { lineStyle: { color: "#f3f4f6" } } },
        series: [
          {
            name: "累计净能效激励",
            type: "line",
            data: curveRows.reduce<number[]>((acc, r) => [...acc, (acc[acc.length - 1] ?? 0) + r.profit], []),
            smooth: true,
            symbol: "none",
            lineStyle: { color: "#1a6fb4", width: 2 },
            areaStyle: { color: "rgba(0,166,80,0.08)" },
          },
        ],
      }
    : null;

  const doSignin = async () => {
    const res = await fetch("/api/signin", { method: "POST" });
    const json = await res.json();
    setToast(json.ok ? `签到成功 +${fmtInt(json.data.reward)} ${COPY.entity.point}` : json.message);
    setTimeout(() => setToast(null), 3000);
  };

  const claim = async (code: string) => {
    const res = await fetch(`/api/tasks/${code}/claim`, { method: "POST" });
    const json = await res.json();
    setToast(json.ok ? `任务激励 +${fmtInt(json.data.reward)} ${COPY.entity.point}` : json.message);
    setTimeout(() => setToast(null), 3000);
    tasks.refetch();
  };


  return (
    <Shell>
      <div className="mx-auto max-w-7xl">
        {toast && (
          <div className="mb-4 rounded-lg border border-[#f5a623]/30 bg-[#f5a623]/5 px-4 py-2.5 text-sm text-[#b45309]">
            {toast}
          </div>
        )}

        {cooldownLeft > 0 && (
          <Alert type="warning" message={`冷静期生效中 · 剩余 ${Math.ceil(cooldownLeft / 60000)} 分钟，期间不接受新的研判提交。`} />
        )}

        <div className="flex flex-col gap-5 lg:flex-row">
          {/* ========== 左侧：账户卡片 + 菜单 ========== */}
          <div className="w-full shrink-0 lg:w-64">
            {/* 账户卡片 */}
            <div className="rounded-lg bg-[#1a6fb4] p-5 text-white shadow-md">
              <div className="text-[10px] font-medium uppercase tracking-wider text-white/60">个人中心 · 首页</div>
              <div className="mt-3 flex justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20 text-2xl font-bold backdrop-blur-sm">
                  {me.nickname?.[0]?.toUpperCase() || "U"}
                </div>
              </div>
              <div className="mt-3 text-center text-sm font-medium">{me.nickname} · {COPY.role.user}</div>
              <div className="mt-1 flex items-baseline justify-center gap-1">
                <span className="num text-xl font-semibold">{fmtInt(me.balance ?? 0)}</span>
                <span className="text-[10px] text-white/60">{COPY.entity.pointUnit}</span>
              </div>
              <div className="mt-3 flex items-center justify-center gap-2">
                <Link
                  href="/wallet"
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-[#1a6fb4] shadow-sm transition-transform hover:scale-105"
                >
                  碳积分账户
                </Link>
                <Link
                  href="/history"
                  className="rounded-full border border-white/40 px-4 py-1.5 text-xs font-medium text-white transition-transform hover:scale-105"
                >
                  参与记录
                </Link>
              </div>
            </div>

            {/* 菜单 */}
            <nav className="mt-4 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
              {MENU.map((item, idx) => (
                <button
                  key={item.key}
                  onClick={() => setMenu(item.key)}
                  className={clsx(
                    "flex w-full items-center gap-2.5 border-l-2 px-4 py-2.5 text-sm transition-colors",
                    menu === item.key
                      ? "border-[#1a6fb4] bg-[#1a6fb4]/10 font-medium text-[#1a6fb4]"
                      : "border-transparent text-gray-600 hover:bg-gray-50",
                    idx > 0 && "border-t border-gray-100",
                  )}
                >
                  <span className="text-base">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </nav>

            {/* 签到按钮 */}
            <button
              onClick={doSignin}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#1a6fb4] px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#103a6b]"
            >
              📅 每日签到
            </button>
          </div>

          {/* ========== 右侧：功能卡片 + 内容区 ========== */}
          <div className="min-w-0 flex-1 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <ColorCard title="节能托管" subtitle="收益权认购 · 节能量分成" action="查看项目" color="pink" icon="🏭" />
              <ColorCard title="通知中心" subtitle="平台公告与结算通知" action="查看更多" color="orange" icon="🔔" />
              <ColorCard title="园区服务" subtitle="7×24 能源运营支持" action="开启对话" color="blue" icon="💬" />
            </div>

            {/* 内容区 — 根据菜单切换 */}
            <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
              {/* 账户信息 */}
              {menu === "info" && (
                <div className="p-5">
                  <h2 className="mb-4 text-base font-semibold text-gray-800">账户信息</h2>

                  {/* 核心指标 */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      { label: COPY.risk.balance, value: fmtInt(me.balance ?? 0), color: "text-[#f5a623]" },
                      { label: "累计研判份额", value: fmtInt(s.volume), color: "text-gray-800" },
                      { label: "净能效激励", value: fmtSigned(s.profit), color: (s.profit ?? 0) >= 0 ? "text-[#00a650]" : "text-[#ff4d4f]" },
                      { label: COPY.action.accuracy, value: fmtPct(s.winRate), color: "text-[#00a650]" },
                      { label: "研判周期", value: fmtInt(s.rounds), color: "text-gray-800" },
                    ].map((m) => (
                      <div key={m.label} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                        <div className="text-[11px] text-gray-500">{m.label}</div>
                        <div className={clsx("num mt-1 text-lg font-semibold", m.color)}>{m.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* 参与统计 */}
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-gray-100 p-3">
                      <div className="text-[11px] text-gray-500">已结算研判</div>
                      <div className="num mt-1 text-base font-semibold text-gray-800">{fmtInt(s.settledBets)}</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-3">
                      <div className="text-[11px] text-gray-500">激励周期</div>
                      <div className="num mt-1 text-base font-semibold text-[#00a650]">{fmtInt(s.wonRounds)}</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-3">
                      <div className="text-[11px] text-gray-500">激励产出比</div>
                      <div className={clsx("num mt-1 text-base font-semibold", (s.roi ?? 0) >= 0 ? "text-[#00a650]" : "text-[#ff4d4f]")}>{fmtPct(s.roi)}</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-3">
                      <div className="text-[11px] text-gray-500">单期最高激励</div>
                      <div className="num mt-1 text-base font-semibold text-[#f5a623]">{fmtSigned(s.bestRound)}</div>
                    </div>
                  </div>

                  {/* 贡献徽章 */}
                  <h3 className="mb-3 mt-6 text-sm font-semibold text-gray-700">贡献徽章</h3>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {Object.entries(ACH_NAMES).map(([code, meta]) => {
                      const unlocked = (achievements.data?.data ?? []).some((a: { achievementCode: string }) => a.achievementCode === code);
                      return (
                        <div
                          key={code}
                          className={clsx(
                            "rounded-lg p-3 text-center transition-all",
                            unlocked ? "border border-[#f5a623]/30 bg-[#f5a623]/5" : "border border-gray-200 opacity-45",
                          )}
                        >
                          <div className={clsx("text-2xl", unlocked ? "text-[#f5a623]" : "text-gray-400")}>{meta.icon}</div>
                          <div className="mt-1.5 text-[11px] font-medium text-gray-700">{meta.name}</div>
                          <div className="mt-0.5 text-[9px] text-gray-400">{unlocked ? "已解锁" : "未解锁"}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 账户管理 */}
              {menu === "manage" && (
                <div className="p-5">
                  <h2 className="mb-4 text-base font-semibold text-gray-800">账户管理</h2>

                  <div className="mb-6 flex flex-col items-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-600 text-xl font-bold text-white">
                      {me.nickname?.[0]?.toUpperCase() || "U"}
                    </div>
                    <div className="mt-2 text-base font-semibold text-gray-800">{me.nickname}</div>
                    <div className="mt-1 flex flex-wrap items-center justify-center gap-6 text-xs text-gray-500">
                      <span>{COPY.role.user}: <span className="font-medium text-gray-700">{me.username}</span></span>
                      <span>所属园区: <span className="font-medium text-gray-700">零碳园区 · CN-SZ-07</span></span>
                    </div>
                  </div>

                  <div className="divide-y divide-gray-100 border-t border-gray-100">
                    {[
                      { icon: "🔒", title: "登录密码", desc: "6-16 位字符", action: "修改登录密码" },
                      { icon: "🏢", title: "企业主体信息", desc: "园区 / 用能主体备案", action: "维护主体信息" },
                      { icon: "🔑", title: "兑换密码", desc: "用于能效权益兑换", action: "修改兑换密码" },
                      { icon: "📋", title: COPY.risk.kyc, desc: "提升账户与结算安全等级", action: `进行${COPY.risk.kyc}` },
                    ].map((item) => (
                      <div key={item.title} className="flex items-center gap-3 py-3.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-lg">{item.icon}</div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-gray-800">{item.title}</div>
                          <div className="text-[11px] text-gray-400">{item.desc}</div>
                        </div>
                        <button className="text-xs text-[#1a6fb4] transition-colors hover:text-[#103a6b]">{item.action}</button>
                      </div>
                    ))}
                  </div>

                  {/* 参与保护 */}
                  <div className="mt-6 rounded-lg border border-gray-100 bg-gray-50 p-4">
                    <h3 className="mb-2 text-sm font-semibold text-gray-700">参与保护</h3>
                    <ul className="space-y-1 text-[11px] leading-relaxed text-gray-500">
                      <li>· 单期研判份额上限、每日参与上限由平台统一配置，超限将拒绝提交。</li>
                      <li>· 连续在线 30 分钟弹出一次提醒，可随时开启 30 分钟冷静期。</li>
                      <li>· {COPY.platform.disclaimer}</li>
                    </ul>
                    <button
                      onClick={() => {
                        const until = Date.now() + 30 * 60 * 1000;
                        localStorage.setItem("cnx_cooldown_until", String(until));
                        setCooldownUntil(until);
                        setToast("冷静期已开启（30 分钟），期间不接受新的研判提交");
                        setTimeout(() => setToast(null), 3000);
                      }}
                      className="mt-3 rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-600 transition-colors hover:bg-gray-100"
                    >
                      开启 30 分钟冷静期
                    </button>
                  </div>
                </div>
              )}

              {/* 碳积分账户 */}
              {menu === "funds" && (
                <div className="p-5">
                  <h2 className="mb-4 text-base font-semibold text-gray-800">碳积分账户</h2>

                  <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-center">
                      <div className="text-[11px] text-gray-500">{COPY.risk.balance}</div>
                      <div className="num mt-1 text-lg font-semibold text-[#f5a623]">{fmtInt(me.balance ?? 0)}</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-center">
                      <div className="text-[11px] text-gray-500">累计激励入账</div>
                      <div className="num mt-1 text-lg font-semibold text-[#00a650]">{fmtInt(s.totalIn ?? 0)}</div>
                    </div>
                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-center">
                      <div className="text-[11px] text-gray-500">累计兑换 / 回收</div>
                      <div className="num mt-1 text-lg font-semibold text-[#ff4d4f]">{fmtInt(s.totalOut ?? 0)}</div>
                    </div>
                  </div>

                  {/* 运营任务 */}
                  <h3 className="mb-3 text-sm font-semibold text-gray-700">运营任务</h3>
                  <div className="space-y-2">
                    {(tasks.data?.data ?? []).map((t: { code: string; name: string; progress: number; target: number; reward: number; claimed: boolean }) => (
                      <div key={t.code} className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-gray-800">{t.name}</div>
                          <div className="mt-1.5">
                            <Progress percent={(t.progress / t.target) * 100} size="sm" showText={false} />
                          </div>
                          <div className="num mt-1 text-[10px] text-gray-400">{t.progress}/{t.target}</div>
                        </div>
                        <div className="text-right">
                          <div className="num text-sm font-semibold text-[#f5a623]">+{fmtInt(t.reward)}</div>
                          <button
                            disabled={t.claimed || t.progress < t.target}
                            onClick={() => claim(t.code)}
                            className={clsx(
                              "mt-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors",
                              t.claimed
                                ? "cursor-not-allowed bg-gray-100 text-gray-400"
                                : t.progress >= t.target
                                  ? "bg-[#1a6fb4] text-white hover:bg-[#103a6b]"
                                  : "cursor-not-allowed bg-gray-100 text-gray-400",
                            )}
                          >
                            {t.claimed ? "已领" : "领取"}
                          </button>
                        </div>
                      </div>
                    ))}
                    {!(tasks.data?.data ?? []).length && <Empty text="暂无运营任务" />}
                  </div>
                </div>
              )}

              {/* 参与记录 */}
              {menu === "trades" && (
                <div className="p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-gray-800">参与记录</h2>
                    <div className="flex gap-1">
                      {SUB_TABS.map((t) => (
                        <button
                          key={t.key}
                          onClick={() => setSubTab(t.key)}
                          className={clsx(
                            "rounded px-3 py-1.5 text-xs font-medium transition-colors",
                            subTab === t.key ? "bg-[#1a6fb4]/10 text-[#1a6fb4]" : "text-gray-500 hover:text-gray-800",
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {subTab === "curve" && (
                    <div>
                      <div className="mb-3 flex gap-1">
                        {[{ d: 7, l: "7D" }, { d: 30, l: "30D" }, { d: 90, l: "90D" }].map((o) => (
                          <button
                            key={o.d}
                            onClick={() => setDays(o.d)}
                            className={clsx(
                              "rounded px-2.5 py-1 text-[11px] font-medium transition-colors",
                              days === o.d ? "bg-[#1a6fb4] text-white" : "text-gray-500 hover:bg-gray-100",
                            )}
                          >
                            {o.l}
                          </button>
                        ))}
                      </div>
                      {curveOption ? <EChart option={curveOption} height={280} /> : <Empty text="暂无激励曲线数据" />}
                    </div>
                  )}

                  {subTab === "bets" && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-gray-200 bg-gray-50">
                            <th className="px-3 py-2.5 text-left font-semibold text-gray-500">周期</th>
                            <th className="px-3 py-2.5 text-left font-semibold text-gray-500">研判方向</th>
                            <th className="px-3 py-2.5 text-right font-semibold text-gray-500">份额</th>
                            <th className="px-3 py-2.5 text-right font-semibold text-gray-500">激励发放</th>
                            <th className="px-3 py-2.5 text-left font-semibold text-gray-500">状态</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(bets.data?.data ?? []).map((b: { id: number; roundCode: string; side: string; amount: number; payout: number; status: string }) => (
                            <tr key={b.id} className="border-b border-gray-100 hover:bg-gray-50">
                              <td className="num px-3 py-2.5 text-gray-800">{b.roundCode}</td>
                              <td className={clsx("px-3 py-2.5 font-medium", b.side === "up" ? "text-[#00a650]" : "text-[#ff4d4f]")}>
                                {b.side === "up" ? `▲ ${sideText("up")}` : `▼ ${sideText("down")}`}
                              </td>
                              <td className="num px-3 py-2.5 text-right text-gray-600">{fmtInt(b.amount)}</td>
                              <td className="num px-3 py-2.5 text-right text-[#f5a623]">{fmtInt(b.payout)}</td>
                              <td className="px-3 py-2.5">
                                <Tag color={b.status === "settled" ? "green" : b.status === "pending" ? "orange" : "gray"}>
                                  {recordStatusText(b.status)}
                                </Tag>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!(bets.data?.data ?? []).length && <Empty text="暂无研判记录" />}
                    </div>
                  )}

                  {subTab === "ledger" && (
                    <div className="space-y-1">
                      {(ledger.data?.data ?? []).map((l: { id: number; amount: number; type: string; remark: string; balanceAfter: number; createdAt: string }) => (
                        <div key={l.id} className="flex items-center gap-3 rounded border-b border-gray-100 px-1 py-2.5 text-xs hover:bg-gray-50">
                          <span className="num w-28 shrink-0 text-gray-400">{new Date(l.createdAt).toISOString().slice(5, 16).replace("T", " ")}</span>
                          <Tag color="blue">{LEDGER_COPY[l.type] ?? l.type}</Tag>
                          <span className={clsx("num w-24 shrink-0 text-right font-medium", l.amount >= 0 ? "text-[#00a650]" : "text-[#ff4d4f]")}>{fmtSigned(l.amount)}</span>
                          <span className="num w-24 shrink-0 text-right text-gray-400">余 {fmtInt(l.balanceAfter)}</span>
                          <span className="min-w-0 flex-1 truncate text-gray-500">{l.remark}</span>
                        </div>
                      ))}
                      {!(ledger.data?.data ?? []).length && <Empty text="暂无积分流水" />}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}

