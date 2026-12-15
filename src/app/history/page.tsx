import { redirect } from "next/navigation";

/** 旧版参与记录页已收拢到全息我的持仓 */
export default function HistoryPage() {
  redirect("/me");
}
