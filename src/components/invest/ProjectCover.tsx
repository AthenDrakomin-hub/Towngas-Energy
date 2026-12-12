/**
 * 托管项目封面（示意图）
 *
 * 素材策略：项目现场照片没法凭空获得，所以用「工程示意图」而不是假装实景照片 ——
 * 三种典型改造对象各一张（中央空调群控 / 水泵变频 / 屋顶光伏+储能），
 * 未匹配的新项目统一回落 cover-generic（零碳园区示意）。
 * 都是本地 SVG，无外链、无版权风险、可无限缩放。
 */

const COVER_BY_CODE: Record<string, string> = {
  "HZ-PARK-01": "/invest/cover-hvac.svg",
  "SZ-PUMP-02": "/invest/cover-pump.svg",
  "CD-ROOF-03": "/invest/cover-solar.svg",
};

const COVER_BY_KEYWORD: { test: RegExp; src: string }[] = [
  { test: /hvac|ac|空调|冷站|chiller|主机/i, src: "/invest/cover-hvac.svg" },
  { test: /pump|泵|vfd|变频|水/i, src: "/invest/cover-pump.svg" },
  { test: /solar|pv|光伏|储能|bess|屋顶/i, src: "/invest/cover-solar.svg" },
];

export function coverOf(code: string, name = ""): string {
  if (COVER_BY_CODE[code]) return COVER_BY_CODE[code];
  const haystack = `${code} ${name}`;
  const hit = COVER_BY_KEYWORD.find((item) => item.test.test(haystack));
  return hit?.src ?? "/invest/cover-generic.svg";
}

export function ProjectCover({
  code,
  name = "",
  className = "h-full w-full object-cover",
  rounded = "",
}: {
  code: string;
  name?: string;
  className?: string;
  rounded?: string;
}) {
  const src = coverOf(code, name);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`${name || code} 项目示意图`}
      loading="lazy"
      decoding="async"
      className={`${rounded} ${className}`.trim()}
    />
  );
}
