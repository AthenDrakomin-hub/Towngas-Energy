/** 模拟短信通道使用的签名与模板（前后端共用，便于统一核对） */
export const SMS_SIGNATURE = "港华能源";
export const SMS_TEMPLATE_ID = "SMS_ENERGY_LOGIN_CODE";

export function formatSmsCodeMessage(code: string): string {
  return `【${SMS_SIGNATURE}】验证码：${code}，5分钟内有效，用于登录零碳智慧园区能源运营平台，请勿泄露。`;
}
