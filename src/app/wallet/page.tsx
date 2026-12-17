import { redirect } from "next/navigation";

/** 旧版钱包页已收拢到全息我的持仓（额度与流水） */
export default function WalletPage() {
  redirect("/me");
}
