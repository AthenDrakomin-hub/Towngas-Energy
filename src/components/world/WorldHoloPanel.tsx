"use client";

import { useEffect, useRef, useState } from "react";
import { Panel, SectionHeading, Note } from "@/components/invest/shared";
import { IntelProvider, useIntel } from "@/components/invest/world-intel-context";
import { HoloSandbox } from "@/components/invest/HoloSandbox";

/**
 * 全息数字沙盘面板
 *
 * 通过 World Monitor 官方 embed 端点获取实时全球情报；
 * 加载失败或超时时降级为静态情报，沙盘仍可用。
 */
const EMBED_ORIGIN = "https://www.worldmonitor.app";
const LOAD_TIMEOUT_MS = 25_000;

type LoadState = "loading" | "ready" | "failed";

function HoloSandboxShell() {
  const { source, signals } = useIntel();
  const [embedState, setEmbedState] = useState<LoadState>("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const failedRef = useRef(false);

  useEffect(() => {
    failedRef.current = false;
    setEmbedState("loading");
    const timer = window.setTimeout(() => {
      if (!failedRef.current) setEmbedState("failed");
    }, LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [reloadKey]);

  const onIframeLoad = () => {
    failedRef.current = true;
    setEmbedState("ready");
  };

  return (
    <div className="space-y-4">
      <HoloSandbox />

      {embedState !== "ready" ? (
        <Panel>
          <SectionHeading
            title="实时情报源"
            hint="World Monitor 官方 embed 端点；失败时沙盘使用静态兜底数据，不影响决策建议。"
            right={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="rounded-md border border-line px-3 py-1.5 text-[11px] font-medium text-text-2 transition hover:border-primary/40"
                >
                  {embedState === "failed" ? "重新载入" : "重载"}
                </button>
                <a
                  href="https://www.worldmonitor.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-line px-3 py-1.5 text-[11px] font-medium text-text-2 transition hover:border-primary/40"
                >
                  打开 World Monitor ↗
                </a>
              </div>
            }
          />
          <div className="mt-4 relative w-full overflow-hidden rounded-[12px] border border-line bg-bg-2" style={{ height: 420 }}>
            {embedState === "failed" ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <svg className="h-10 w-10 text-text-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.4}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M5 12H4m15.07-6.07l-.707.707M6.636 17.364l-.707.707m12.728 0l-.707-.707M6.636 6.636l-.707.707M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="text-[13px] font-semibold text-text-1">实时情报暂未载入</div>
                <p className="max-w-sm text-[11px] leading-relaxed text-text-3">
                  嵌入端点 {EMBED_ORIGIN} 连接超时或被浏览器策略拦截。沙盘已使用静态兜底情报，可继续查看决策建议。
                </p>
              </div>
            ) : (
              <>
                <iframe
                  key={reloadKey}
                  src={`${EMBED_ORIGIN}/embed`}
                  title="World Monitor 全球实时情报"
                  onLoad={onIframeLoad}
                  className="absolute inset-0 h-full w-full border-0"
                  allow="fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                {embedState === "loading" ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg-2">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-primary" />
                    <div className="text-[11px] text-text-3">正在载入全球实时情报…</div>
                  </div>
                ) : null}
              </>
            )}
          </div>
          {signals.length === 0 ? (
            <Note className="mt-4">暂无可用情报信号，沙盘使用默认平静状态。</Note>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}

export function WorldHoloPanel() {
  return (
    <IntelProvider>
      <HoloSandboxShell />
    </IntelProvider>
  );
}
