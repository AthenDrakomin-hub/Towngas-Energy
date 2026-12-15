import { describe, expect, it } from "vitest";
import { maskIdCard, normalizeKycStatus, validateIdCard, validateKycInput, validateRealName } from "../kyc";

describe("KYC 校验与状态归一", () => {
  it("通过合法 18 位身份证（含 X 校验位）", () => {
    expect(validateIdCard("11010519491231002X")).toEqual({ ok: true, value: "11010519491231002X" });
    expect(validateIdCard("11010519491231002x")).toEqual({ ok: true, value: "11010519491231002X" });
  });

  it("拒绝校验位错误、日期非法和长度错误", () => {
    expect(validateIdCard("110105194912310021").ok).toBe(false);
    expect(validateIdCard("110105199902300021").ok).toBe(false);
    expect(validateIdCard("12345").ok).toBe(false);
  });

  it("校验姓名格式", () => {
    expect(validateRealName("张三")).toEqual({ ok: true, value: "张三" });
    expect(validateRealName("  Zhang  San ")).toEqual({ ok: true, value: "Zhang San" });
    expect(validateRealName("张三1").ok).toBe(false);
    expect(validateRealName("").ok).toBe(false);
  });

  it("组合校验统一返回规范值", () => {
    expect(validateKycInput(" 李四 ", "11010519491231002x")).toEqual({
      ok: true,
      realName: "李四",
      idCard: "11010519491231002X",
    });
  });

  it("历史 pending 默认值归一为 unverified，提交后才算 pending", () => {
    expect(normalizeKycStatus({ kycStatus: "pending", realName: null, idCard: null })).toBe("unverified");
    expect(normalizeKycStatus({ kycStatus: "pending", realName: "张三", idCard: "11010519491231002X" })).toBe("pending");
    expect(normalizeKycStatus({ kycStatus: "verified", realName: "张三", idCard: "11010519491231002X" })).toBe("verified");
    expect(normalizeKycStatus({ kycStatus: "rejected", realName: "张三", idCard: "11010519491231002X" })).toBe("rejected");
  });

  it("身份证脱敏保留前 3 后 4", () => {
    expect(maskIdCard("11010519491231002X")).toBe("110***********002X");
    expect(maskIdCard("")).toBe("");
  });
});
