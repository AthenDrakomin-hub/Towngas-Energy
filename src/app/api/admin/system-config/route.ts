import { errorResponse, ok, requireScope } from "@/lib/auth";
import { writeAdminLog } from "@/lib/admin";
import { getConfig, setConfig, type PlatformConfig } from "@/lib/config";
import { logTerminal } from "@/lib/logs";
import { PLATFORM } from "@/lib/constants";
import { KYC_STATUS_TEXT } from "@/lib/kyc";
import { labelMapPreview } from "@/lib/admin-labels";
import {
  DEFAULT_SENSITIVE_REPLACEMENTS,
  getSensitiveReplacementRules,
  setSensitiveReplacementRules,
} from "@/lib/ui-text";

export const dynamic = "force-dynamic";

const NUMERIC_FIELDS: {
  key: keyof Pick<
    PlatformConfig,
    "minBet" | "maxBetPerRound" | "maxDailyStake" | "newPlayerGrant" | "smsIntervalSec" | "sessionTtlDays"
  >;
  label: string;
  min: number;
  max: number;
}[] = [
  { key: "minBet", label: "单笔最小份额", min: 10, max: 100000 },
  { key: "maxBetPerRound", label: "单期上限", min: 10, max: 1000000 },
  { key: "maxDailyStake", label: "每日竞标上限", min: 100, max: 100000000 },
  { key: "newPlayerGrant", label: "新用户初始额度（注册不再自动发放）", min: 0, max: 10000000 },
  { key: "smsIntervalSec", label: "短信发送间隔（秒）", min: 5, max: 600 },
  { key: "sessionTtlDays", label: "登录会话有效期（天）", min: 1, max: 365 },
];

async function loadData() {
  const cfg = await getConfig(true);
  const rules = await getSensitiveReplacementRules();
  return {
    config: {
      minBet: cfg.minBet,
      maxBetPerRound: cfg.maxBetPerRound,
      maxDailyStake: cfg.maxDailyStake,
      newPlayerGrant: cfg.newPlayerGrant,
      smsIntervalSec: cfg.smsIntervalSec,
      sessionTtlDays: cfg.sessionTtlDays,
    },
    system: {
      platformName: PLATFORM.fullName,
      node: PLATFORM.node,
      version: PLATFORM.version,
      period: "5 分钟一期（固定）",
      hostingSeedDays: Number(process.env.HOSTING_SEED_DAYS || 30),
    },
    fields: NUMERIC_FIELDS,
    labels: [
      ...labelMapPreview(),
      ...Object.entries(KYC_STATUS_TEXT).map(([key, label]) => ({ key, label, group: "实名状态" })),
    ],
    sensitiveReplacements: rules,
    defaultSensitiveReplacements: DEFAULT_SENSITIVE_REPLACEMENTS,
  };
}

export async function GET() {
  try {
    await requireScope("content");
    return ok(await loadData());
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireScope("content");
    const body = (await req.json().catch(() => ({}))) as {
      config?: Record<string, unknown>;
      sensitiveReplacements?: unknown;
    };

    const current = await getConfig(true);
    const patch: Partial<PlatformConfig> = {};

    if (body.config && typeof body.config === "object") {
      for (const field of NUMERIC_FIELDS) {
        const raw = body.config[field.key];
        if (raw === undefined) continue;
        const value = Math.floor(Number(raw));
        if (!Number.isFinite(value) || value < field.min || value > field.max) {
          return Response.json(
            { ok: false, message: `${field.label}需在 ${field.min}–${field.max} 之间` },
            { status: 400 },
          );
        }
        (patch as Record<string, number>)[field.key] = value;
      }
      const nextMin = patch.minBet ?? current.minBet;
      const nextMax = patch.maxBetPerRound ?? current.maxBetPerRound;
      const nextDaily = patch.maxDailyStake ?? current.maxDailyStake;
      if (nextMax < nextMin) {
        return Response.json({ ok: false, message: "单期上限不能小于单笔最小份额" }, { status: 400 });
      }
      if (nextDaily < nextMax) {
        return Response.json({ ok: false, message: "每日竞标上限不能小于单期上限" }, { status: 400 });
      }
    }

    let rulesUpdated = false;
    if (body.sensitiveReplacements !== undefined) {
      await setSensitiveReplacementRules(body.sensitiveReplacements);
      rulesUpdated = true;
    }
    if (Object.keys(patch).length) await setConfig(patch);

    await writeAdminLog(admin, "system.config.update", "platform_config", "system", {
      config: patch,
      rulesUpdated,
    });
    await logTerminal("warn", "配置", `后台更新系统配置 | ${JSON.stringify(patch)}${rulesUpdated ? " | 敏感词规则已更新" : ""}`);
    return ok(await loadData());
  } catch (err) {
    return errorResponse(err);
  }
}
