import { redirect } from "next/navigation";

/** 旧版交易台已由 /signal 全息能源投资舱替换，保留地址做兼容跳转 */
export default function InvestPage() {
  redirect("/signal");
}
