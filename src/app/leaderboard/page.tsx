import { redirect } from "next/navigation";

/** 旧版能效榜已收拢到全息我的持仓 */
export default function LeaderboardPage() {
  redirect("/me");
}
