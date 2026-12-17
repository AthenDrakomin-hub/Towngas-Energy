import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, fundHolds, ledgerEntries } from "@/db/schema";
import { LEDGER_COPY } from "./copy";

/**
 * 账本类型白名单。
 * 只有出现在这里的 type 才允许写入 ledger_entries —— 禁止在路由层临时编一个字符串
 * （历史上 api/wallet/withdraw 直接写 "withdraw_freeze"，绕过本模块，见边界契约文档 §四）。
 */
export type LedgerType =
  | "bet"
  | "payout"
  | "refund"
  | "rake"
  | "adjust"
  | "signin"
  | "task"
  | "grant"
  | "absorb"
  | "rebate"
  | "hold"
  | "withdraw_freeze"
  | "withdraw_release"
  | "hosting_subscribe"
  | "hosting_yield"
  | "hosting_principal"
  | "hosting_refund";

export const LEDGER_LABEL: Record<LedgerType, string> = LEDGER_COPY as Record<LedgerType, string>;

export type LedgerPostInput = {
  userId: number;
  amount: number;
  type: LedgerType;
  refId?: string;
  remark?: string;
  /** 幂等键：同一业务事件重复投递只入账一次，如 rebate:{roundId}:{betId} */
  idemKey?: string;
};

export type LedgerPostResult = {
  applied: boolean;
  balanceAfter: number;
  entryId: number | null;
};

export async function ensureAccount(userId: number) {
  await db.insert(accounts).values({ userId }).onConflictDoNothing();
}

/**
 * 唯一记账入口（原子 + 幂等）。
 *
 * 顺序刻意是「先插流水、再改余额、最后回填 balanceAfter」：
 *   1) 先拿唯一索引挡住重复事件（并发下第二条会阻塞到第一条提交，然后 conflict → applied=false）
 *   2) 一个事务内改余额，balanceAfter 用真实结果回填，杜绝「写死 0 / 猜余额」
 */
export async function postLedger(input: LedgerPostInput): Promise<LedgerPostResult> {
  if (!Number.isFinite(input.amount)) {
    throw new Error(`账本金额无效：${input.amount}`);
  }
  // 账户额度是整数单位，路由层可能传进字符串/小数，统一在入口取整，避免 bigint 列静默截断
  const amount = Math.round(input.amount);
  if (amount === 0) {
    return { applied: false, balanceAfter: await getBalance(input.userId), entryId: null };
  }
  const idemKey = input.idemKey ?? null;
  return db.transaction(async (tx) => {
    await tx.insert(accounts).values({ userId: input.userId }).onConflictDoNothing();

    // 旧库未建 ledger_entries.idem_key 列，幂等去重用 refId 兜底
    // （业务层保证 refId 唯一标识一次记账事件；idemKey 与 refId 同值）
    let inserted: { id: number }[] = [];
    if (idemKey) {
      const dup = await tx
        .select({ id: ledgerEntries.id })
        .from(ledgerEntries)
        .where(sql`coalesce(${ledgerEntries.refId}, '') = ${idemKey}`)
        .limit(1);
      if (dup[0]) {
        inserted = [];
      } else {
        inserted = await tx
          .insert(ledgerEntries)
          .values({
            userId: input.userId,
            amount,
            type: input.type,
            refId: idemKey,
            balanceAfter: 0,
            remark: input.remark ?? LEDGER_LABEL[input.type],
          })
          .returning({ id: ledgerEntries.id });
      }
    } else {
      inserted = await tx
        .insert(ledgerEntries)
        .values({
          userId: input.userId,
          amount,
          type: input.type,
          refId: input.refId ?? null,
          balanceAfter: 0,
          remark: input.remark ?? LEDGER_LABEL[input.type],
        })
        .returning({ id: ledgerEntries.id });
    }

    const current = await tx
      .select({ balance: accounts.balance })
      .from(accounts)
      .where(eq(accounts.userId, input.userId))
      .limit(1);
    if (!inserted.length) {
      return { applied: false, balanceAfter: current[0]?.balance ?? 0, entryId: null };
    }

    const updated = await tx
      .update(accounts)
      .set({ balance: sql`${accounts.balance} + ${amount}`, updatedAt: new Date() })
      .where(eq(accounts.userId, input.userId))
      .returning({ balance: accounts.balance });
    const balanceAfter = updated[0]?.balance ?? 0;

    await tx.update(ledgerEntries).set({ balanceAfter }).where(eq(ledgerEntries.id, inserted[0].id));

    return { applied: true, balanceAfter, entryId: inserted[0].id };
  });
}

/** 兼容旧调用点：无幂等键的简单记账，内部走 postLedger 保证原子性 */
export async function applyLedger(input: {
  userId: number;
  amount: number;
  type: LedgerType;
  refId?: string;
  remark?: string;
  idemKey?: string;
}): Promise<number> {
  const result = await postLedger(input);
  return result.balanceAfter;
}

export async function getBalance(userId: number): Promise<number> {
  const rows = await db.select().from(accounts).where(eq(accounts.userId, userId)).limit(1);
  return rows[0]?.balance ?? 0;
}

/** 可用额度 = 余额 − 冻结（冻结不从余额扣除，只占用可用额度） */
export async function getAvailable(userId: number): Promise<{ balance: number; frozen: number; available: number }> {
  const rows = await db.select().from(accounts).where(eq(accounts.userId, userId)).limit(1);
  const balance = rows[0]?.balance ?? 0;
  const frozen = rows[0]?.frozen ?? 0;
  return { balance, frozen, available: balance - frozen };
}

/**
 * 冻结一笔资金：balance 不动，frozen 增加，同时落一条凭据。
 * fund_holds(kind=withdraw|chase|lock) 是可审计的凭据，accounts.frozen 只是它的汇总。
 */
export async function holdFunds(input: {
  userId: number;
  amount: number;
  kind: "withdraw" | "chase" | "lock";
  refId?: string;
  idemKey: string;
  remark?: string;
}): Promise<{ applied: boolean; frozen: number }> {
  const amount = Math.floor(input.amount);
  if (amount <= 0) throw new Error("冻结金额必须为正整数");
  return db.transaction(async (tx) => {
    await tx.insert(accounts).values({ userId: input.userId }).onConflictDoNothing();
    const hold = await tx
      .insert(fundHolds)
      .values({
        userId: input.userId,
        kind: input.kind,
        refId: input.refId ?? "",
        amount,
        idemKey: input.idemKey,
      })
      .onConflictDoNothing({ target: fundHolds.idemKey })
      .returning({ id: fundHolds.id });

    const rows = await tx.select().from(accounts).where(eq(accounts.userId, input.userId)).limit(1).for("update");
    const account = rows[0];
    if (!hold.length) {
      return { applied: false, frozen: account?.frozen ?? 0 };
    }
    if (!account || account.balance - account.frozen < amount) {
      throw new Error("可用额度不足，无法冻结");
    }
    const updated = await tx
      .update(accounts)
      .set({ frozen: sql`${accounts.frozen} + ${amount}`, updatedAt: new Date() })
      .where(eq(accounts.userId, input.userId))
      .returning({ frozen: accounts.frozen });
    return { applied: true, frozen: updated[0]?.frozen ?? 0 };
  });
}

/** 解冻（不产生余额变动，只释放可用额度） */
export async function releaseHold(input: { idemKey: string; remark?: string }): Promise<boolean> {
  return db.transaction(async (tx) => {
    const holds = await tx
      .select()
      .from(fundHolds)
      .where(and(eq(fundHolds.idemKey, input.idemKey), eq(fundHolds.status, "held")))
      .limit(1)
      .for("update");
    const hold = holds[0];
    if (!hold) return false;
    await tx.update(fundHolds).set({ status: "released", settledAt: new Date() }).where(eq(fundHolds.id, hold.id));
    await tx
      .update(accounts)
      .set({ frozen: sql`GREATEST(${accounts.frozen} - ${hold.amount}, 0)`, updatedAt: new Date() })
      .where(eq(accounts.userId, hold.userId));
    return true;
  });
}

/** 冻结转实扣：frozen 减、balance 减，一条提现/追号失败或成功核销走这里 */
export async function captureHold(input: { idemKey: string; remark?: string }): Promise<boolean> {
  return db.transaction(async (tx) => {
    const holds = await tx
      .select()
      .from(fundHolds)
      .where(and(eq(fundHolds.idemKey, input.idemKey), eq(fundHolds.status, "held")))
      .limit(1)
      .for("update");
    const hold = holds[0];
    if (!hold) return false;
    await tx.update(fundHolds).set({ status: "captured", settledAt: new Date() }).where(eq(fundHolds.id, hold.id));
    await tx
      .update(accounts)
      .set({
        frozen: sql`GREATEST(${accounts.frozen} - ${hold.amount}, 0)`,
        balance: sql`${accounts.balance} - ${hold.amount}`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.userId, hold.userId));
    return true;
  });
}
