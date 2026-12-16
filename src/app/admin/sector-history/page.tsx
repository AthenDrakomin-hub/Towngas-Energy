import { redirect } from "next/navigation";

/** 历史指标已移至客户端 /history，保留旧管理端地址兼容跳转 */
export default function AdminSectorHistoryPage() {
  redirect("/history");
}
