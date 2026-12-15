"use client";

import Link from "next/link";
import s from "./holo.module.css";
import { HoloPanel, Pill, StrengthDots, formatClock, formatSignedBp } from "./ui";
import { useIntel } from "@/components/invest/world-intel-context";
import { CATEGORY_LABEL, SHIFT_BP_BY_STRENGTH } from "@/lib/world-intel";
import { sectorShort } from "./scene-data";
import { useHoloDeckStore } from "./store";

export function IntelFeedPanel() {
  const { signals, source, degraded, generatedAt } = useIntel();
  const focusedSignalId = useHoloDeckStore((st) => st.focusedSignalId);
  const selectSignal = useHoloDeckStore((st) => st.selectSignal);
  // 只展示接口快照的 generatedAt（服务端/客户端首帧均为 null → "--:--"），避免兜底 observedAt 造成 hydration 不一致
  const updatedLabel = generatedAt ? formatClock(generatedAt) : "--:--";

  return (
    <HoloPanel
      id="holo-intel"
      title="全球情报流"
      en="WORLD INTEL"
      className="panelIntel"
      right={
        <Pill tone={source === "static" || degraded ? "amber" : "green"}>
          {source === "static" || degraded ? "静态兜底" : source === "mixed" ? "混合源" : "运营情报"}
        </Pill>
      }
      bodyClassName={s.intelBody}
    >
      <div className={s.intelList}>
        {signals.slice(0, 6).map((sg) => {
          const focused = focusedSignalId === sg.id;
          const bp = (sg.impact === "up" ? 1 : -1) * (SHIFT_BP_BY_STRENGTH[sg.strength] ?? 0);
          return (
            <button
              key={sg.id}
              type="button"
              onClick={() => {
                selectSignal(sg.id);
                // 移动端单列布局：情报流在地球下方，点击后在沙盘展示浮卡需要滚回顶部可见区域
                if (typeof document !== "undefined" && window.innerWidth < 1200) {
                  const scrollable = document.documentElement.scrollHeight > window.innerHeight + 40;
                  if (scrollable) {
                    document.getElementById("holo-stage")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }
              }}
              className={`${s.intelRow} ${focused ? s.intelRowActive : ""} ${s[`intel_${sg.impact}`] ?? ""}`}
              aria-pressed={focused}
              title={sg.title}
            >
              <span className={s.intelRowTop}>
                <span className={`${s.catChip} ${s[`cat_${sg.category}`] ?? s.cat_energy}`}>
                  {CATEGORY_LABEL[sg.category]}
                </span>
                <span className={s.intelTitle}>{sg.title}</span>
                <StrengthDots strength={sg.strength} impact={sg.impact} />
              </span>
              <span className={s.intelRowMeta}>
                <span className={s.intelRegion}>{sg.region}</span>
                {sg.impact === "flat" ? (
                  <span>暂无显著影响</span>
                ) : (
                  <>
                    <span className={s.intelSectors}>
                      影响 {sg.sectorKeys.slice(0, 3).map(sectorShort).join(" / ") || "—"}
                    </span>
                    <span className={`${s.intelShift} ${sg.impact === "up" ? s.txtUp : s.txtDown}`}>
                      参考 {formatSignedBp(bp)}
                    </span>
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className={s.intelFoot}>
        <span>
          {source === "static" || degraded ? "静态兜底" : "运营情报"} {signals.length} 条 · 更新 {updatedLabel}
        </span>
        <Link href="/world" className={s.textLink}>
          全部情报 →
        </Link>
      </div>
    </HoloPanel>
  );
}
