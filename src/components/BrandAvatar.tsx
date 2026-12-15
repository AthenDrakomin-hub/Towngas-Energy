/** 统一品牌默认头像：所有用户默认使用同一张港华品牌头像 */
export function BrandAvatar({
  size = 28,
  className = "",
  alt = "港华智慧能源默认头像",
}: {
  size?: number;
  className?: string;
  alt?: string;
}) {
  return (
    <span
      className={className}
      role="img"
      aria-label={alt}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        flex: "0 0 auto",
        borderRadius: "50%",
        overflow: "hidden",
        border: "1px solid rgba(56, 189, 248, 0.55)",
        boxShadow: "0 0 12px rgba(56, 189, 248, 0.22)",
        background: "#04101f",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/tse/avatar-default.png"
        alt=""
        width={256}
        height={256}
        draggable={false}
        style={{ width: "100%", height: "100%", display: "block", objectFit: "cover" }}
      />
    </span>
  );
}
