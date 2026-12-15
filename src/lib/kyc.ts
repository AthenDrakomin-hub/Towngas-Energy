/** 实名认证公共校验与状态归一化（前后端共用） */

export type KycStatus = "unverified" | "pending" | "verified" | "rejected";

export const KYC_STATUS_TEXT: Record<KycStatus, string> = {
  unverified: "未认证",
  pending: "审核中",
  verified: "已通过",
  rejected: "未通过",
};

/** 统一历史数据里的 pending 默认值：没有资料视为未认证 */
export function normalizeKycStatus(input: {
  kycStatus?: string | null;
  realName?: string | null;
  idCard?: string | null;
}): KycStatus {
  const status = String(input.kycStatus ?? "").toLowerCase();
  const hasData = Boolean(input.realName && input.idCard);
  if (status === "verified") return "verified";
  if (status === "rejected") return "rejected";
  if (status === "pending" || status === "submitted") return hasData ? "pending" : "unverified";
  return "unverified";
}

export function maskIdCard(idCard: string | null | undefined): string {
  const value = String(idCard ?? "").trim().toUpperCase();
  if (value.length < 8) return value ? "****" : "";
  return `${value.slice(0, 3)}${"*".repeat(Math.max(4, value.length - 7))}${value.slice(-4)}`;
}

function validBirthDate(yyyyMmDd: string): boolean {
  if (!/^\d{8}$/.test(yyyyMmDd)) return false;
  const year = Number(yyyyMmDd.slice(0, 4));
  const month = Number(yyyyMmDd.slice(4, 6));
  const day = Number(yyyyMmDd.slice(6, 8));
  if (year < 1900 || year > new Date().getFullYear()) return false;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return false;
  return date.getTime() <= Date.now();
}

/** 校验姓名：2–30 位中文/英文/间隔号/空格，不能包含数字 */
export function validateRealName(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const value = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!value) return { ok: false, message: "请输入真实姓名" };
  if (value.length < 2 || value.length > 30) return { ok: false, message: "姓名长度需为 2–30 个字符" };
  if (!/^[\u4e00-\u9fa5A-Za-z·.\s]+$/.test(value)) return { ok: false, message: "姓名只能包含中文、字母、空格或间隔号" };
  return { ok: true, value };
}

/** 校验身份证号：18 位含校验码，兼容 15 位老号码 */
export function validateIdCard(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const value = String(raw ?? "").trim().toUpperCase();
  if (/^\d{15}$/.test(value)) {
    if (!validBirthDate(`19${value.slice(6, 12)}`)) {
      return { ok: false, message: "身份证出生日期无效" };
    }
    return { ok: true, value };
  }
  if (!/^\d{17}[\dX]$/.test(value)) {
    return { ok: false, message: "请输入正确的 18 位身份证号" };
  }
  if (!validBirthDate(value.slice(6, 14))) {
    return { ok: false, message: "身份证出生日期无效" };
  }
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const checkMap = "10X98765432";
  let sum = 0;
  for (let i = 0; i < 17; i += 1) sum += Number(value[i]) * weights[i];
  if (checkMap[sum % 11] !== value[17]) {
    return { ok: false, message: "身份证号校验位不正确" };
  }
  return { ok: true, value };
}

/** 组合校验，返回用于入库的规范化数据或错误 */
export function validateKycInput(realNameRaw: string, idCardRaw: string):
  | { ok: true; realName: string; idCard: string }
  | { ok: false; message: string } {
  const name = validateRealName(realNameRaw);
  if (!name.ok) return name;
  const idCard = validateIdCard(idCardRaw);
  if (!idCard.ok) return idCard;
  return { ok: true, realName: name.value, idCard: idCard.value };
}
