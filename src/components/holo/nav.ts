/** 全息舱统一导航配置：/signal 视图与独立子页共用同一份菜单定义 */

export type HoloNavLinkKey = "overview" | "sector" | "hosting" | "world" | "portfolio";
export type HoloDeckView = "overview" | "sector" | "hosting";

export const HOLO_NAV: { key: HoloNavLinkKey; label: string; href: string }[] = [
  { key: "overview", label: "投资总览", href: "/signal" },
  { key: "sector", label: "板块竞标", href: "/signal?view=sector" },
  { key: "hosting", label: "节能托管", href: "/signal?view=hosting" },
  { key: "world", label: "全球情报", href: "/world" },
  { key: "portfolio", label: "我的持仓", href: "/me" },
];

export function parseHoloView(raw: string | null | undefined): HoloDeckView {
  return raw === "sector" || raw === "hosting" ? raw : "overview";
}

export function isDeckView(key: HoloNavLinkKey): key is HoloDeckView {
  return key === "overview" || key === "sector" || key === "hosting";
}
