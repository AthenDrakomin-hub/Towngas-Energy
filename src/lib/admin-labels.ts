/** 管理后台统一中文映射：所有枚举/状态/权限/操作码在 UI 与导出中均显示中文 */

export const ROLE_LABEL: Record<string, string> = {
  super: "超级管理员",
  admin: "管理员",
  ops: "运营管理员",
  finance: "财务管理员",
  observer: "观察员",
  support: "客服",
  user: "普通用户",
  bot: "流动性维护节点",
  system: "系统账户",
};

export const USER_STATUS_LABEL: Record<string, string> = {
  active: "正常",
  banned: "已封禁",
  shadow_banned: "影子封禁",
  cooldown: "冷静期",
};

export const ROUND_STATUS_LABEL: Record<string, string> = {
  betting: "竞标中",
  locked: "已封盘",
  drawing: "结算中",
  settled: "已公布",
  cancelled: "已取消",
};

export const ROUND_PHASE_LABEL: Record<string, string> = {
  betting: "竞标中",
  locked: "已封盘",
  drawing: "结算中",
  settled: "已结算",
};

export const HOSTING_STATUS_LABEL: Record<string, string> = {
  funding: "募集中",
  running: "运行中",
  matured: "已到期",
  terminated: "已终止",
};

export const LOG_LEVEL_LABEL: Record<string, string> = {
  info: "信息",
  warn: "警告",
  error: "错误",
  debug: "调试",
  data: "数据",
};

export const RESULT_SOURCE_LABEL: Record<string, string> = {
  sector_random: "随机抽取",
  admin_preset: "预设中标",
  rule_a: "规则结算",
  rule_ab: "规则结算",
  manual: "人工公布",
  static: "静态数据",
};

export const LEDGER_TYPE_LABEL: Record<string, string> = {
  bet: "竞标参与",
  payout: "竞标激励",
  refund: "份额退回",
  rake: "服务费",
  deposit: "积分入账",
  withdraw: "积分转出",
  grant: "积分发放",
  adjust: "后台调整",
  hosting_subscribe: "托管认购",
  hosting_yield: "托管分红",
  hosting_principal: "托管还本",
  signin: "签到奖励",
  task: "任务奖励",
  invite: "邀请奖励",
};

export const ADMIN_SCOPE_LABEL: Record<string, string> = {
  dashboard: "数据看板",
  rounds: "10选5 控盘",
  hosting: "节能托管",
  users: "用户与实名",
  finance: "充值通道",
  points: "积分管理",
  content: "内容与短信配置",
  logs: "日志查看",
};

export const ADMIN_ACTION_LABEL: Record<string, string> = {
  "sector-control": "设置 10选5 预设",
  "hosting.control.create": "新建托管项目",
  "hosting.control.update": "编辑托管项目",
  "hosting.control.delete": "删除托管项目",
  "hosting.control.pause": "暂停托管种子",
  "hosting.control.resume": "恢复托管种子",
  "hosting.control.rebuild": "重置托管种子计划",
  "hosting.control.advance": "手动推进托管种子",
  "recharge.channels.update": "更新充值通道",
  "sms.config.update": "更新短信配置",
  "system.config.update": "更新系统配置",
  "user.create": "新建用户",
  "user.update": "编辑用户",
  "user.delete": "删除用户",
  "adjust-points": "调整积分",
  "kyc.approve": "通过实名认证",
  "kyc.reject": "驳回实名认证",
  "batch-grant": "批量发放积分",
  "points-deduct": "回收积分",
  ban: "封禁用户",
  unban: "解除封禁",
  "shadow-ban": "影子封禁",
  kick: "强制下线",
  "reset-password": "重置密码",
};

export const USER_STATUS_OPTIONS = ["active", "banned", "shadow_banned", "cooldown"] as const;

export const ROLE_OPTIONS = ["user", "admin", "ops", "finance", "observer", "support"] as const;

export function labelOf(map: Record<string, string>, key: string | null | undefined, fallback = "—"): string {
  if (!key) return fallback;
  return map[key] ?? key;
}

/** 将 label map 转为设置页预览用的中文映射数组 */
export function labelMapPreview(): { key: string; label: string; group: string }[] {
  const rows: { key: string; label: string; group: string }[] = [];
  const add = (group: string, map: Record<string, string>) => {
    for (const [key, label] of Object.entries(map)) rows.push({ key, label, group });
  };
  add("角色", ROLE_LABEL);
  add("用户状态", USER_STATUS_LABEL);
  add("轮次状态", ROUND_STATUS_LABEL);
  add("托管状态", HOSTING_STATUS_LABEL);
  add("日志级别", LOG_LEVEL_LABEL);
  add("结果来源", RESULT_SOURCE_LABEL);
  add("积分流水", LEDGER_TYPE_LABEL);
  add("后台权限", ADMIN_SCOPE_LABEL);
  add("管理操作", ADMIN_ACTION_LABEL);
  return rows;
}
