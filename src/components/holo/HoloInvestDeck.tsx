"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import s from "./holo.module.css";
import { useSession } from "@/components/Shell";
import { IntelProvider, useIntel } from "@/components/invest/world-intel-context";
import { useAutoFit } from "@/components/screen/useAutoFit";
import { useHoloInvestData } from "./useHoloInvestData";
import { useHoloDeckStore, type HoloNavKey } from "./store";
import { parseHoloView } from "./nav";
import { TopBar } from "./TopBar";
import { BottomDock } from "./BottomDock";
import { IntelFeedPanel } from "./IntelFeedPanel";
import { SectorRankingPanel } from "./SectorRankingPanel";
import { IndexMarketPanel } from "./IndexMarketPanel";
import { GlobeStage } from "./GlobeStage";
import { TradeDock } from "./TradeDock";
import { HostingRadarPanel } from "./HostingRadarPanel";
import { PortfolioPanel } from "./PortfolioPanel";
import { HoloDrawer } from "./HoloDrawer";
import { BootOverlay } from "./BootOverlay";
import { HoloToast } from "./HoloToast";
import { formatClock } from "./ui";

/**
 * 港华智慧能源 · 全球能源投资全息舱（/signal，进入平台后的默认首页）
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
    catalog,
    overview,
    snapshot,
    energy,
    unauthorized,
  } = useHoloInvestData();
  const session = useSession();
  const me = session.data?.data ?? null;
  const authLoading = session.isLoading;
  const intel = useIntel();

  const [mode, setMode] = useState<ViewMode>("stage");
  const fit = useAutoFit(1920, 1080);

  const searchParams = useSearchParams();
  const activeNav = parseHoloView(searchParams.get("view"));
  const setAutoRotate = useHoloDeckStore((st) => st.setAutoRotate);
  const clearFocus = useHoloDeckStore((st) => st.clearFocus);
  const [boot, setBoot] = useState<BootState>("idle");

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

  // 视图切换：overview 回顶部并清焦点；sector/hosting 在流式/移动端滚动到对应面板，
  // 宽屏舞台下通过根节点 data-holo-view 高亮对应面板（顶栏/底栏 active 同步 URL 查询参数）
  const applyView = useCallback(
    (nav: HoloNavKey) => {
      if (nav === "overview") {
        clearFocus();
        if (typeof window !== "undefined" && document.documentElement.scrollHeight > window.innerHeight + 40) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }
      if (nav !== "sector" && nav !== "hosting") return;
      window.setTimeout(() => {
        const selector = nav === "sector" ? ".panelRanking" : ".panelHosting";
        const el = document.querySelector(selector);
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "smooth", block: "start", inline: "nearest" });
        }
      }, 80);
    },
    [clearFocus],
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

  const hosting = catalog.data?.hosting ?? [];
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

          <div className={`${s.colCenter} ${mode === "flow" ? s.colCenterFlow : ""}`}>
            <GlobeStage
              snapshot={snap}
              snapshotLoading={snapshot.isLoading}
              snapshotError={snapshot.error}
              onRetrySnapshot={() => void snapshot.refetch()}
              hosting={hosting}
              hostingLoading={catalog.isLoading}
            />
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
            <HostingRadarPanel
              hosting={hosting}
              loading={catalog.isLoading}
              error={catalog.error}
              onRetry={() => void catalog.refetch()}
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

      <HoloDrawer hosting={hosting} />
      <HoloToast />

      {boot === "playing" ? <BootOverlay onDone={finishBoot} /> : null}
    </div>
  );
}
