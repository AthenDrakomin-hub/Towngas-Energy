"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import s from "./holo.module.css";
import { useSession } from "@/components/Shell";
import { IntelProvider, useIntel } from "@/components/invest/world-intel-context";
import { useAutoFit } from "@/components/holo/useAutoFit";
import { useHoloInvestData } from "./useHoloInvestData";
import { useHoloDeckStore, type HoloNavKey } from "./store";
import { parseHoloView } from "./nav";
import { TopBar } from "./TopBar";
import { BottomDock } from "./BottomDock";
import { IntelFeedPanel } from "./IntelFeedPanel";
import { SectorRankingPanel } from "./SectorRankingPanel";
import { IndexMarketPanel } from "./IndexMarketPanel";
import { TradeDock } from "./TradeDock";

const GlobeStage = dynamic(() => import("./GlobeStage").then((mod) => mod.GlobeStage), {
  ssr: false,
  loading: () => <div className={s.globePlaceholder}>正在加载能源沙盘…</div>,
});
import { PortfolioPanel } from "./PortfolioPanel";
import { BootOverlay } from "./BootOverlay";
import { HoloToast } from "./HoloToast";
import { formatClock } from "./ui";

/**
 * 港华能源 · 零碳智慧园区全息运营舱（/signal，进入平台后的默认首页）
 *
 * 数据全部来自既有接口：
 *   /api/sector/current / /api/sector/history / /api/invest/products / /api/invest/overview
 *   /api/rounds/current + /api/car/history（EEI 经 useEnergyIndex 合流）/ /api/world-intel
 * 写操作只有板块竞标的 POST /api/sector/bets（逐板块提交，沿用现网接口）。
 */
export function HoloInvestDeck() {
  return (
    <IntelProvider>
      <Suspense fallback={null}>
        <DeckInner />
      </Suspense>
    </IntelProvider>
  );
}

type ViewMode = "stage" | "flow";
type BootState = "idle" | "playing" | "done";

function DeckInner() {
  const {
    overview,
    snapshot,
    energy,
    unauthorized,
  } = useHoloInvestData();
  const router = useRouter();
  const session = useSession();
  const me = session.data?.data ?? null;
  const authLoading = session.isLoading;
  const intel = useIntel();

  const [mode, setMode] = useState<ViewMode>("stage");
  const fit = useAutoFit(1920, 1080);

  const searchParams = useSearchParams();
  const rawView = searchParams.get("view");
  const activeNav = parseHoloView(rawView);

  // 节能托管已独立成页：旧链接 /signal?view=hosting 统一跳转
  useEffect(() => {
    if (rawView === "hosting") router.replace("/invest/hosting");
  }, [rawView, router]);
  const setAutoRotate = useHoloDeckStore((st) => st.setAutoRotate);
  const clearFocus = useHoloDeckStore((st) => st.clearFocus);
  const [boot, setBoot] = useState<BootState>("idle");
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [viewportReady, setViewportReady] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);

  // 视口模式：>=1600 且横向比例 >=1.45 使用 1920×1080 等比舞台，其余走流式布局
  useEffect(() => {
    const apply = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setMode(w >= 1600 && w / Math.max(1, h) >= 1.45 ? "stage" : "flow");
    };
    apply();
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, []);

  // 移动端与减少动效偏好：默认关闭地球自转（按钮状态与实际行为一致）
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches || window.innerWidth < 1200) setAutoRotate(false);
  }, [setAutoRotate]);

  // 移动端默认不加载 3D 沙盘资源，展开后再按需加载
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1199px)");
    const apply = () => setIsMobileView(mq.matches);
    apply();
    setViewportReady(true);
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, []);

  // 启动序列：每次会话只播放一次；减少动效偏好直接跳过
  useEffect(() => {
    try {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setBoot("done");
        return;
      }
      if (window.sessionStorage.getItem("holo.deck.booted") === "1") {
        setBoot("done");
        return;
      }
    } catch {
      /* 忽略存储异常 */
    }
    setBoot("playing");
  }, []);

  const finishBoot = useCallback(() => {
    try {
      window.sessionStorage.setItem("holo.deck.booted", "1");
    } catch {
      /* 忽略存储异常 */
    }
    setBoot("done");
  }, []);

  // 视图切换：overview 回顶部并清焦点；sector 滚动到竞标榜面板
  const applyView = useCallback(
    (nav: HoloNavKey) => {
      if (nav === "hosting") {
        router.push("/invest/hosting");
        return;
      }
      if (nav === "overview") {
        clearFocus();
        if (typeof window !== "undefined" && document.documentElement.scrollHeight > window.innerHeight + 40) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }
      if (nav !== "sector") return;
      window.setTimeout(() => {
        const el = document.querySelector(".panelRanking");
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
        }
      }, 80);
    },
    [clearFocus, router],
  );

  useEffect(() => {
    applyView(activeNav);
  }, [activeNav, applyView]);

  const handleNav = useCallback(
    (nav: HoloNavKey) => {
      applyView(nav);
    },
    [applyView],
  );

  const snap = snapshot.data ?? null;
  const overviewData = overview.data;

  return (
    <div
      id="holo-root"
      className={`${s.root} ${mode === "flow" ? s.rootFlow : ""}`}
      data-holo="true"
      data-holo-view={activeNav}
    >
      <div
        className={`${s.stage} ${mode === "flow" ? s.stageFlow : ""}`}
        style={mode === "stage" ? { transform: fit.transform, left: fit.left, top: fit.top } : undefined}
      >
        <TopBar
          me={me}
          authLoading={authLoading}
          energyOk={Boolean(energy.index) && !energy.error}
          intelSource={intel.source}
          activeNav={activeNav}
          onNav={handleNav}
        />

        <main className={`${s.main} ${mode === "flow" ? s.mainFlow : ""}`}>
          <aside className={`${s.colLeft} ${mode === "flow" ? s.colLeftFlow : ""}`}>
            <IntelFeedPanel />
            <SectorRankingPanel
              snapshot={snap}
              loading={snapshot.isLoading}
              error={snapshot.error}
              onRetry={() => void snapshot.refetch()}
            />
            <IndexMarketPanel
              index={energy.index}
              loading={energy.isLoading}
              error={energy.error}
              onRetry={energy.refetch}
            />
          </aside>

          <div
            className={`${s.colCenter} ${mode === "flow" ? s.colCenterFlow : ""} ${
              mobileMapOpen ? "" : s.mapCollapsedMobile
            }`}
          >
            <button
              type="button"
              className={s.mobileMapToggle}
              aria-expanded={mobileMapOpen}
              onClick={() => setMobileMapOpen((v) => !v)}
            >
              <span>零碳智慧园区能源流运营沙盘</span>
              <span>{mobileMapOpen ? "收起地图" : "展开地图（背景参考）"}</span>
            </button>
            {viewportReady && (!isMobileView || mobileMapOpen) ? (
              <GlobeStage
                snapshot={snap}
                snapshotLoading={snapshot.isLoading}
                snapshotError={snapshot.error}
                onRetrySnapshot={() => void snapshot.refetch()}
              />
            ) : null}
          </div>

          <aside className={`${s.colRight} ${mode === "flow" ? s.colRightFlow : ""}`}>
            <TradeDock
              snapshot={snap}
              loading={snapshot.isLoading}
              error={snapshot.error}
              onRetry={() => void snapshot.refetch()}
              me={me}
              authLoading={authLoading}
            />
            <PortfolioPanel
              me={me}
              authLoading={authLoading}
              unauthorized={unauthorized}
              overview={overviewData}
              loading={overview.isLoading}
              error={overview.error && !unauthorized ? overview.error : null}
              onRetry={() => void overview.refetch()}
              snapshot={snap}
            />
          </aside>
        </main>

        <BottomDock
          activeNav={activeNav}
          onNav={handleNav}
          signals={intel.signals}
          source={intel.source}
          generatedAt={intel.generatedAt}
          updatedLabel={formatClock(intel.generatedAt)}
        />
      </div>

      <HoloToast />

      {boot === "playing" ? <BootOverlay onDone={finishBoot} /> : null}
    </div>
  );
}
