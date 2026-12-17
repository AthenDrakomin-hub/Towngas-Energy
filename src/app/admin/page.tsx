"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { fmtInt } from "@/lib/format";
import { sectorLabel } from "@/components/holo/scene-data";
import { HOSTING_STATUS_LABEL, ROUND_STATUS_LABEL, labelOf } from "@/lib/admin-labels";
import { AppIcon, type IconName } from "@/components/AppIcon";

type Overview = {
  round: { id: number; code: string; status: string; startTime: string; settleTime: string; sectorWinners: string[] | null } | null;
  sectorStats: { bets: number; participants: number; stake: number };
  recentRounds: { id: number; code: string; status: string; settleTime: string; sectorWinners: string[] | null }[];
  hosting: {
    products: { id: number; code: string; name: string; status: string; raised: number; totalQuota: number; remaining: number; progressBp: number; seedPaused: boolean }[];
    fundingCount: number;
    runningCount: number;
    raised: number;
    quota: number;
    planTotal: number;
    planPending: number;
  };
  users: { total: number; active: number; users: number; pendingKyc: number; todayNew: number };
};


export default function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () => {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: Overview; message?: string };
    },
    refetchInterval: 8000,
  });
  const data = query.data?.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">数据看板</h1>
        <Badge tone="success">主线：板块竞标 + 节能托管</Badge>
        <div className="ml-auto">
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            刷新
          </Button>
        </div>
      </div>

      {query.isLoading ? (
        <Card title="总览">正在读取当前主线数据…</Card>
      ) : query.isError || !data ? (
        <Card title="总览">
          <div className="flex items-center gap-3 text-xs text-red-500">
            总览数据读取失败
            <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
              重试
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "当前期号", value: data.round?.code ?? "—", sub: data.round ? labelOf(ROUND_STATUS_LABEL, data.round.status) : "暂无期次" },
              { label: "本期参与人数", value: fmtInt(data.sectorStats.participants), sub: `选中 ${data.sectorStats.bets} 个板块 / 份额 ${fmtInt(data.sectorStats.stake)}` },
              { label: "本期预设中标", value: data.round?.sectorWinners?.length ? `${data.round.sectorWinners.length} 个已预设` : "随机抽取", sub: data.round?.sectorWinners?.length ? data.round.sectorWinners.slice(0, 3).map(sectorLabel).join(" / ") : "未设置后台预设" },
              { label: "待审核实名", value: fmtInt(data.users.pendingKyc), sub: `注册用户 ${fmtInt(data.users.users)} / 今日新增 ${fmtInt(data.users.todayNew)}` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="text-[11px] text-gray-400">{item.label}</div>
                <div className="num mt-1 truncate text-xl font-bold text-gray-800">{item.value}</div>
                <div className="mt-1 truncate text-[10px] text-gray-400">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="节能托管项目" status="live" stamp={`${data.hosting.products.length} 个项目`}>
              <div className="mb-3 flex flex-wrap gap-2 text-xs text-gray-500">
                <Badge tone="success">募集中 {data.hosting.fundingCount}</Badge>
                <Badge tone="primary">运行中 {data.hosting.runningCount}</Badge>
                <span>
                  已募 {fmtInt(data.hosting.raised)} / {fmtInt(data.hosting.quota)}
                </span>
                <span>
                  种子计划 待执行 {data.hosting.planPending} / 总 {data.hosting.planTotal}
                </span>
              </div>
              <div className="space-y-2">
                {data.hosting.products.map((p) => (
                  <div key={p.id} className="rounded-lg border border-gray-100 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="truncate text-xs font-medium text-gray-800">
                        {p.name} <span className="font-mono text-[10px] text-gray-400">{p.code}</span>
                      </div>
                      <Badge tone={p.status === "funding" ? "success" : p.status === "running" ? "primary" : "mute"}>
                        {labelOf(HOSTING_STATUS_LABEL, p.status)}
                      </Badge>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: `${Math.max(2, Math.min(100, p.progressBp / 100))}%` }} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-gray-400">
                      <span>
                        已募 {fmtInt(p.raised)} / {fmtInt(p.totalQuota)}（{(p.progressBp / 100).toFixed(2)}%）
                      </span>
                      <span>{p.seedPaused ? "种子进度已暂停" : "种子进度自动推进"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="板块竞标最近期次" status="live" stamp="5 分钟一期">
              <div className="overflow-auto">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead className="text-gray-400">
                    <tr>
                      <th className="py-2 pr-3">期号</th>
                      <th className="py-2 pr-3">状态</th>
                      <th className="py-2">中标板块</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentRounds.map((r) => (
                      <tr key={r.id} className="border-t border-gray-100 text-gray-600">
                        <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px]">{r.code}</td>
                        <td className="whitespace-nowrap py-2 pr-3">{labelOf(ROUND_STATUS_LABEL, r.status)}</td>
                        <td className="py-2">
                          {r.sectorWinners?.length ? r.sectorWinners.map(sectorLabel).join(" / ") : "等待公布"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card title="快捷入口" status="idle">
            <div className="grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
              {([
                ["/admin/sector", "板块竞标控盘", "target"],
                ["/admin/hosting", "项目管理", "hosting"],
                ["/admin/kyc", "实名认证审核", "kyc"],
                ["/admin/users", "用户管理", "users"],
                ["/admin/support", "在线客服", "mail"],
                ["/admin/points", "额度控制台", "points"],
                ["/admin/payment-config", "充值通道配置", "payment"],
                ["/admin/announcements", "平台公告", "bell"],
                ["/admin/sms-config", "短信配置", "sms"],
                ["/admin/system-config", "系统配置", "settings"],
                ["/admin/logs", "管理日志", "logs"],
                ["/admin/login-logs", "登录日志", "shield"],
              ] as [string, string, IconName][]).map(([href, label, icon]) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-gray-600 hover:border-[#1a6fb4] hover:text-[#1a6fb4]"
                >
                  <AppIcon name={icon} size={14} />
                  {label}
                </Link>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
