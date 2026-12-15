import { redirect } from "next/navigation";

/** 旧轮次控制台已由 10选5 控盘页替代 */
export default function AdminRoundsPage() {
  redirect("/admin/sector");
}
