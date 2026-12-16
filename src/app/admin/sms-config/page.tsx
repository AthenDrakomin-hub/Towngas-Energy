"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { Button } from "@/components/ui/form/Button";
import { SMS_SIGNATURE, SMS_TEMPLATE_ID, formatSmsCodeMessage } from "@/lib/sms-template";

export default function AdminSmsConfigPage() {
  const [interval, setIntervalSec] = useState("60");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/sms-config", { cache: "no-store" })
      .then((r) => r.json())
      .then((json: { ok: boolean; data?: { intervalSec: number }; message?: string }) => {
        if (json.ok && json.data) setIntervalSec(String(json.data.intervalSec));
        else setMsg(json.message ?? "读取配置失败");
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    const value = Number(interval);
    if (!Number.isInteger(value) || value < 5 || value > 600) {
      setMsg("短信间隔需为 5–600 秒的整数");
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/sms-config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ intervalSec: value }),
      });
      const json = (await res.json()) as { ok: boolean; data?: { intervalSec: number }; message?: string };
      if (json.ok && json.data) {
        setIntervalSec(String(json.data.intervalSec));
        setMsg(`已保存：登录页发送间隔为 ${json.data.intervalSec} 秒`);
      } else {
        setMsg(json.message ?? "保存失败");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold text-gray-800">短信配置</h1>
        <Badge tone="success">当前为 mock 通道（登录页模拟展示验证码）</Badge>
      </div>

      <Card title="短信验证码发送间隔" status="live" stamp="后端配置，前端登录页读取并倒计时">
        {loading ? (
          <div className="py-6 text-xs text-gray-400">正在读取配置…</div>
        ) : (
          <div className="max-w-md space-y-4">
            <label className="flex flex-col gap-1 text-xs text-gray-500">
              发送间隔（秒，5–600）
              <input
                type="number"
                min={5}
                max={600}
                value={interval}
                onChange={(e) => setIntervalSec(e.target.value.replace(/[^\d]/g, ""))}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-800 outline-none focus:border-[#1a6fb4]"
              />
            </label>
            <p className="text-[11px] leading-relaxed text-gray-400">
              登录页会自动读取该间隔并据此进行重发倒计时；当前短信通道按要求保留 mock，验证码通过登录页短信通知横幅展示，不真实发送短信。
            </p>
            <div className="flex items-center gap-3">
              <Button variant="primary" disabled={saving} onClick={() => void save()}>
                {saving ? "保存中…" : "保存配置"}
              </Button>
              {msg && <span className="text-xs text-gray-500">{msg}</span>}
            </div>
          </div>
        )}
      </Card>

      <Card title="模拟短信签名与模板" status="idle" stamp={`模板编号 ${SMS_TEMPLATE_ID}`}>
        <div className="space-y-3 text-xs text-gray-600">
          <div>
            <span className="text-gray-400">短信签名：</span>
            <span className="font-medium text-gray-800">【{SMS_SIGNATURE}】</span>
          </div>
          <div>
            <span className="text-gray-400">模板内容：</span>
            <div className="mt-1 rounded-md bg-gray-50 px-3 py-2 font-mono text-[11px] leading-relaxed text-gray-700">
              {formatSmsCodeMessage("123456")}
            </div>
          </div>
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
            基础防护：同一手机号发送间隔按上方配置执行，验证码 5 分钟有效且只保留最新一条，单个验证码最多尝试 5 次；单手机号 24 小时最多发送 10 次，单 IP 每小时最多发送 20 次；登录失败过多会触发 15 分钟限流。
          </div>
        </div>
      </Card>
    </div>
  );
}
