"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";

type FieldDef = { key: string; label: string; min: number; max: number };
type LabelRow = { key: string; label: string; group: string };
type Rule = { from: string; to: string };

type ConfigData = {
  config: Record<string, number>;
  system: Record<string, string | number>;
  fields: FieldDef[];
  labels: LabelRow[];
  sensitiveReplacements: Rule[];
  defaultSensitiveReplacements: Rule[];
};

const inputCls =
  "rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]";

export default function AdminSystemConfigPage() {
  const [cfgDraft, setCfgDraft] = useState<Record<string, string>>({});
  const [rulesDraft, setRulesDraft] = useState<Rule[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [labelQuery, setLabelQuery] = useState("");

  const query = useQuery({
    queryKey: ["admin-system-config"],
    queryFn: async () => {
      const res = await fetch("/api/admin/system-config", { cache: "no-store" });
      return (await res.json()) as { ok: boolean; data?: ConfigData; message?: string };
    },
  });
  const data = query.data?.data;
  const rules = rulesDraft ?? data?.sensitiveReplacements ?? [];

  useEffect(() => {
    if (!data) return;
    setCfgDraft((prev) => {
      if (Object.keys(prev).length) return prev;
      const init: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.config)) init[k] = String(v);
      return init;
    });
  }, [data]);

  const groupedLabels = useMemo(() => {
    const map = new Map<string, LabelRow[]>();
    const q = labelQuery.trim().toLowerCase();
    for (const row of data?.labels ?? []) {
      if (q && !row.key.toLowerCase().includes(q) && !row.label.toLowerCase().includes(q)) continue;
      const list = map.get(row.group) ?? [];
      list.push(row);
      map.set(row.group, list);
    }
    return [...map.entries()];
  }, [data?.labels, labelQuery]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setMsg(null);
    try {
      const config: Record<string, number> = {};
      for (const field of data?.fields ?? []) {
        config[field.key] = Number(cfgDraft[field.key] ?? data?.config[field.key] ?? 0);
      }
      const res = await fetch("/api/admin/system-config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ config, sensitiveReplacements: rules }),
      });
      const json = (await res.json()) as { ok: boolean; data?: ConfigData; message?: string };
      if (!json.ok) {
        setMsg(json.message ?? "保存失败");
        return;
      }
      setMsg("系统配置已保存并立即生效");
      setRulesDraft(null);
      await query.refetch();
    } finally {
      setSaving(false);
    }
  };

  const setRule = (index: number, key: keyof Rule, value: string) => {
    setRulesDraft(rules.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  };
  const addRule = () => setRulesDraft([...rules, { from: "", to: "" }]);
  const removeRule = (index: number) => setRulesDraft(rules.filter((_, i) => i !== index));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">系统配置</h1>
        <Badge tone="success">主线：板块竞标 + 节能托管</Badge>
        {msg && <Badge tone="warning">{msg}</Badge>}
        <div className="ml-auto">
          <Button variant="primary" disabled={saving || !data} onClick={() => void save()}>
            {saving ? "保存中…" : "保存全部配置"}
          </Button>
        </div>
      </div>

      {query.isLoading ? (
        <Card title="系统配置">正在读取配置…</Card>
      ) : query.isError || !data ? (
        <Card title="系统配置">系统配置读取失败</Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              ["平台名称", data.system.platformName],
              ["节点", data.system.node],
              ["版本", data.system.version],
              ["竞标周期", data.system.period],
              ["托管默认种子天数", `${data.system.hostingSeedDays} 天`],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="text-[11px] text-gray-400">{label}</div>
                <div className="mt-1 truncate text-sm font-semibold text-gray-800">{String(value)}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="核心业务参数" status="live" stamp="保存后立即对所有新请求生效">
              <div className="space-y-3">
                {data.fields.map((field) => (
                  <label key={field.key} className="flex items-center justify-between gap-3 text-xs text-gray-600">
                    <span>
                      {field.label}
                      <span className="ml-2 text-[10px] text-gray-400">
                        {field.min}–{field.max}
                      </span>
                    </span>
                    <input
                      type="number"
                      min={field.min}
                      max={field.max}
                      value={cfgDraft[field.key] ?? String(data.config[field.key] ?? "")}
                      onChange={(e) => setCfgDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                      className="num w-32 rounded-md border border-gray-300 px-2 py-1.5 text-right text-xs text-gray-800 outline-none focus:border-[#1a6fb4]"
                    />
                  </label>
                ))}
                <p className="text-[11px] leading-relaxed text-gray-400">
                  短信间隔与短信配置页共用同一配置项；登录会话有效期对客户端与管理后台通用，活跃访问会自动续期，最长 365 天；板块竞标周期固定为 5 分钟一期（前 4 分钟竞标 + 30 秒截止）。
                </p>
              </div>
            </Card>

            <Card title="敏感词替换" status="live" stamp="应用于日志、错误信息与额度流水备注展示">
              <div className="space-y-2">
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2 text-[10px] text-gray-400">
                  <span>敏感词 / 原文</span>
                  <span>替换为</span>
                  <span />
                </div>
                <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
                  {rules.map((rule, index) => (
                    <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2">
                      <input
                        value={rule.from}
                        onChange={(e) => setRule(index, "from", e.target.value)}
                        placeholder="原文"
                        className={`${inputCls} w-full min-w-0 py-1 text-xs`}
                      />
                      <input
                        value={rule.to}
                        onChange={(e) => setRule(index, "to", e.target.value)}
                        placeholder="替换为"
                        className={`${inputCls} w-full min-w-0 py-1 text-xs`}
                      />
                      <button
                        type="button"
                        className="h-8 rounded border border-gray-200 text-[11px] text-gray-500 hover:border-red-200 hover:text-red-500"
                        onClick={() => removeRule(index)}
                      >
                        删除
                      </button>
                    </div>
                  ))}
                  {rules.length === 0 && <div className="py-4 text-center text-xs text-gray-400">当前为空数组，保存后不执行任何替换</div>}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="secondary" onClick={addRule}>
                    ＋ 新增规则
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setRulesDraft(data.defaultSensitiveReplacements.map((r) => ({ ...r })))}
                  >
                    恢复默认规则
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          <Card
            title="后台 UI/UX 中文映射"
            status="idle"
            stamp="所有后台枚举、状态、权限、操作码的中文名称"
          >
            <div className="mb-3 flex items-center gap-2">
              <input
                value={labelQuery}
                onChange={(e) => setLabelQuery(e.target.value)}
                placeholder="搜索英文键或中文名"
                className={`${inputCls} w-56 py-1 text-xs`}
              />
              <span className="text-[11px] text-gray-400">共 {data.labels.length} 条映射</span>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {groupedLabels.map(([group, rows]) => (
                <div key={group} className="rounded-lg border border-gray-200 p-3">
                  <div className="mb-2 text-xs font-semibold text-gray-700">{group}</div>
                  <div className="space-y-1">
                    {rows.map((row) => (
                      <div key={`${group}-${row.key}`} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-mono text-gray-400">{row.key}</span>
                        <span className="shrink-0 text-gray-700">{row.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
