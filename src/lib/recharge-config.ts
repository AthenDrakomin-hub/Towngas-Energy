import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { platformConfig } from "@/db/schema";

const RECHARGE_CONFIG_KEY = "recharge.channels";

export type RechargeChannel = {
  id: string;
  /** 通道名称，例如 银行转账 / 支付宝 / 微信 */
  name: string;
  /** 收款方名称 */
  accountName: string;
  /** 收款账号 / 卡号 */
  accountNo: string;
  /** 开户行 / 所属机构 */
  bankName: string;
  /** 收款二维码图片地址（可选） */
  qrCodeUrl: string;
  /** 充值说明 */
  note: string;
  /** 是否在前端展示 */
  enabled: boolean;
};

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeChannel(raw: unknown, index: number): RechargeChannel | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const name = str(obj.name, 40);
  const accountName = str(obj.accountName, 60);
  const accountNo = str(obj.accountNo, 80);
  const bankName = str(obj.bankName, 80);
  const qrCodeUrl = str(obj.qrCodeUrl, 300);
  const note = str(obj.note, 300);
  if (!name) return null;
  if (!accountName && !accountNo && !qrCodeUrl) return null;
  const id = str(obj.id, 60) || `ch_${index + 1}`;
  return {
    id,
    name,
    accountName,
    accountNo,
    bankName,
    qrCodeUrl: /^https?:\/\//i.test(qrCodeUrl) ? qrCodeUrl : "",
    note,
    enabled: obj.enabled !== false,
  };
}

/** 读取充值通道配置（默认只返回启用的通道） */
export async function getRechargeChannels(includeDisabled = false): Promise<RechargeChannel[]> {
  try {
    const rows = await db
      .select({ value: platformConfig.value })
      .from(platformConfig)
      .where(eq(platformConfig.key, RECHARGE_CONFIG_KEY))
      .limit(1);
    const list = Array.isArray(rows[0]?.value) ? rows[0].value : [];
    const normalized = list
      .map((item, index) => normalizeChannel(item, index))
      .filter((item): item is RechargeChannel => Boolean(item));
    return includeDisabled ? normalized : normalized.filter((item) => item.enabled);
  } catch {
    return [];
  }
}

/** 保存充值通道配置（整体覆盖） */
export async function setRechargeChannels(input: unknown): Promise<RechargeChannel[]> {
  const list = Array.isArray(input) ? input : [];
  const normalized = list
    .map((item, index) => normalizeChannel(item, index))
    .filter((item): item is RechargeChannel => Boolean(item))
    .slice(0, 20)
    .map((item, index) => ({ ...item, id: item.id || `ch_${index + 1}`, name: item.name || `充值通道 ${index + 1}` }));

  await db
    .insert(platformConfig)
    .values({ key: RECHARGE_CONFIG_KEY, value: normalized })
    .onConflictDoUpdate({
      target: platformConfig.key,
      set: { value: normalized, updatedAt: sql`now()` },
    });
  return normalized;
}
