"use client";

import { Shell } from "@/components/Shell";
import { InvestClient } from "@/components/invest/InvestClient";

/** /invest — 能源运营：指数研判 / 节能托管 / 我的研判与持仓 */
export default function InvestPage() {
  return (
    <Shell>
      <InvestClient />
    </Shell>
  );
}
