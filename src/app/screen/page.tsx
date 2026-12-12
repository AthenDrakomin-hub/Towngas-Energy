"use client";

import { ScreenClient } from "@/components/screen/ScreenClient";

/**
 * /screen —— 能源运营驾驶舱（1920×1080 设计稿，等比缩放）
 *
 * 数据全部来自既有 REST 接口（/api/car、/api/signal、/api/invest、/api/leaderboard、
 * /api/rounds、/api/announcements），不改后端、不搬页面：展示层可以独立替换。
 */
export default function ScreenPage() {
  return <ScreenClient />;
}
