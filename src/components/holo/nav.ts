/** 全息舱统一导航配置：/signal 视图与独立子页共用同一份菜单定义 */

import type { IconName } from "@/components/AppIcon";

export type HoloNavLinkKey = "overview" | "sector" | "hosting" | "world" | "portfolio";
export type HoloDeckView = "overview" | "sector";

export const HOLO_NAV: { key: HoloNavLinkKey; label: string; href: string; icon: IconName }[] = [
  { key: "overview", label: "运营总览", href: "/signal", icon: "overview" },
  { key: "sector", label: "板块竞标", href: "/signal?view=sector", icon: "target" },
  { key: "hosting", label: "节能托管", href: "/invest/hosting", icon: "leaf" },
  { key: "world", label: "全球情报", href: "/world", icon: "globe" },
  { key: "portfolio", label: "我的持仓", href: "/me", icon: "wallet" },
];

export function parseHoloView(raw: string | null | undefined): HoloDeckView {
  return raw === "sector" ? "sector" : "overview";
}

export function isDeckView(key: HoloNavLinkKey): key is HoloDeckView {
  return key === "overview" || key === "sector";
}
