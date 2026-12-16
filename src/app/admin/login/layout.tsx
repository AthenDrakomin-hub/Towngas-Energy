import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "管理后台登录 · 港华能源",
  description: "港华能源运营管理后台登录入口，仅限授权管理人员使用账号密码登录。",
};

export default function AdminLoginLayout({ children }: { children: ReactNode }) {
  return children;
}
