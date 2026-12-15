"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ROUND_PHASE_LABEL, ROUND_STATUS_LABEL, labelOf } from "@/lib/admin-labels";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";

type Sector = { key: string; label: string; short: string };
type SectorState = {
  round: { id: number; code: string; status: string };
  sectors: Sector[];
  presetWinners: string[];
  snapshot: {
    phase: string;
    secondsToLock: number;
    secondsToDraw: number;
    winners: string[];
    ranking: { key: string; label: string; rank: number; delta: number }[];
  } | null;
};

export default function AdminSectorControl() {
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const query = useQuery({
    queryKey: ["admin-sector"],
    queryFn: async () => {
      const res = await fetch("/api/admin/sector", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: SectorState; message?: string };
    },
    refetchInterval: 3000,
  });

  const data = query.data?.data;

  useEffect(() => {
    if (!data) return;
    setPicked((prev) => {
      if (prev.length > 0) return prev;
      return data.presetWinners ?? [];
    });
  }, [data]);

  const flash = (text: string) => {
    setMsg(text);
    window.setTimeout(() => setMsg(null), 3500);
  };

  const toggle = (key: string) => {
    setPicked((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      if (prev.length >= 5) {
        flash("最多选 5 个中标板块");
        return prev;
      }
      return [...prev, key];
    });
  };

  const save = async (winners: string[] | null) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/sector", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ winners }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      flash(json.ok ? (winners ? "已保存本期中标预设" : "已清除预设，改为随机抽取") : json.message ?? "保存失败");
      if (json.ok) {
        if (!winners) setPicked([]);
        await query.refetch();
      }
    } finally {
      setSaving(false);
    }
  };

  const forceSettle = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/rounds/current/force-settle", { method: "POST" });
      const json = (await res.json()) as { ok: boolean; message?: string };
      flash(json.ok ? "已强制封盘并公布结果" : json.message ?? "操作失败");
      await query.refetch();
    } finally {
      setSaving(false);
    }
  };

  const sectors = data?.sectors ?? [];
  const snap = data?.snapshot;
  const winningSet = new Set(data?.presetWinners ?? []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">10 选 5 控盘</h1>
        <Badge tone={snap?.phase === "betting" ? "success" : "warning"} dot>
          {snap?.phase ? labelOf(ROUND_PHASE_LABEL, snap.phase) : labelOf(ROUND_STATUS_LABEL, data?.round.status)}
        </Badge>
        <span className="text-xs text-gray-400">
          当前期 {data?.round.code ?? "--"}
          {snap ? ` · 封盘 ${snap.secondsToLock}s · 开奖 ${snap.secondsToDraw}s` : ""}
        </span>
        {msg && <Badge tone="warning">{msg}</Badge>}
        <Link href="/admin/sector-history" className="ml-auto rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-600 hover:border-[#1a6fb4] hover:text-[#1a6fb4]">
          历史中标与趋势 →
        </Link>
      </div>

      <Card title="本期中标预设" status="live" stamp="3s 刷新">
        <p className="mb-3 text-xs leading-relaxed text-gray-500">
          选中 5 个板块并保存后，本期开奖将直接以这 5 个板块为中标板块；不设置则从 10 个板块里随机抽 5 个。预设只对当前这一期生效，下一期自动恢复随机。
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {sectors.map((s) => {
            const active = picked.includes(s.key);
            const preset = winningSet.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggle(s.key)}
                aria-pressed={active}
                className={[
                  "rounded-lg border px-3 py-3 text-sm font-medium transition-colors",
                  active
                    ? "border-amber-500 bg-amber-50 text-amber-800"
                    : preset
                      ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300",
                ].join(" ")}
              >
                {s.label}
                {preset ? <span className="ml-1 text-[10px]">预设</span> : null}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400">
            已选 {picked.length} / 5
            {data?.presetWinners?.length
              ? ` · 当前预设：${data.presetWinners.map((k) => sectors.find((s) => s.key === k)?.label ?? k).join("、")}`
              : " · 当前未预设（随机抽取）"}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" disabled={saving} onClick={() => save(null)}>
              清除预设（随机）
            </Button>
            <Button
              variant="primary"
              disabled={saving || picked.length !== 5}
              onClick={() => save(picked)}
            >
              {saving ? "保存中…" : "保存预设（本期这 5 个中标）"}
            </Button>
            <Button variant="success" disabled={saving} onClick={forceSettle}>
              强制封盘并开奖
            </Button>
          </div>
        </div>
      </Card>

      <Card title="当前展示榜单（不参与开奖）" status="idle">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {(snap?.ranking ?? []).map((row) => (
            <div key={row.key} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
              <div className="flex items-center justify-between text-[10px] text-gray-400">
                <span>#{row.rank}</span>
                {winningSet.has(row.key) ? <span className="text-emerald-600">预设中标</span> : null}
              </div>
              <div className="mt-1 text-sm font-medium text-gray-800">{row.label}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
