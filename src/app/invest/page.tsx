import { redirect } from "next/navigation";

/** 旧版交易台已由 /signal 全息能源投资舱替换，保留地址做兼容跳转 */
export default async function InvestPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  redirect(tab === "hosting" ? "/signal?view=hosting" : "/signal");
}
