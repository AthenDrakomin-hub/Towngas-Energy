"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Panel, SectionHeading, Pill, Note } from "@/components/invest/shared";

/**
 * World Monitor 嵌入面板
 *
 * 通过官方 embed 端点（CSP frame-ancestors *）嵌入世界实时情报：
 * 地缘、冲突、航运枢纽、市场与国别风险，35+ 数据层，每 10 秒级刷新。
 * iframe 加载失败或长时间无响应时降级为外链入口，不留白屏。
 */
const EMBED_SRC = "https://www.worldmonitor.app/embed";
const EMBED_ORIGIN = "https://www.worldmonitor.app";
const LOAD_TIMEOUT_MS = 25_000;

type LoadState = "loading" | "ready" | "failed";

export function WorldMonitorPanel() {
  const [state, setState] = useState<LoadState>("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const failedRef = useRef(false);

  useEffect(() => {
    failedRef.current = false;
    setState("loading");
    const timer = window.setTimeout(() => {
      if (!failedRef.current) setState("failed");
    }, LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [reloadKey]);

  const onIframeLoad = () => {
    failedRef.current = true;
    setState("ready");
  };

  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeading
          title="全球能源与地缘情报"
          hint="World Monitor 开源项目实时聚合：地缘政治、冲突事件、航运枢纽、金融市场与国别风险，作为能源运营的外部环境参考。"
          right={
            <div className="flex items-center gap-1.5">
              <Pill tone="blue">实时</Pill>
              <Pill tone="mute">35+ 数据层</Pill>
            </div>
          }
        />
        <div className="mt-4">
          <div
            className="relative w-full overflow-hidden rounded-[12px] border border-line bg-bg-2"
            style={{ height: "min(72vh, 720px)", minHeight: 480 }}
          >
            {state === "failed" ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                <svg className="h-10 w-10 text-text-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.4}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M5 12H4m15.07-6.07l-.707.707M6.636 17.364l-.707.707m12.728 0l-.707-.707M6.636 6.636l-.707-.707M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div className="text-[13px] font-semibold text-text-1">实时情报暂未载入</div>
                <p className="max-w-sm text-[11px] leading-relaxed text-text-3">
                  嵌入端点 {EMBED_ORIGIN} 连接超时或被浏览器策略拦截。
                  可以重试，或直接跳转到 World Monitor 全站查看。
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="rounded-md bg-primary px-4 py-2 text-[11px] font-semibold text-primary-dark transition hover:opacity-90"
                  >
                    重新载入
                  </button>
                  <a
                    href="https://www.worldmonitor.app"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md border border-line px-4 py-2 text-[11px] font-medium text-text-2 transition hover:border-primary/40"
                  >
                    打开 World Monitor ↗
                  </a>
                </div>
              </div>
            ) : (
              <>
                <iframe
                  key={reloadKey}
                  src={EMBED_SRC}
                  title="World Monitor 全球实时情报"
                  onLoad={onIframeLoad}
                  className="absolute inset-0 h-full w-full border-0"
                  allow="fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                {state === "loading" ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg-2">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-primary" />
                    <div className="text-[11px] text-text-3">正在载入全球实时情报…</div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </Panel>

      <Note>
        数据与内容来自开源项目 <Link href="https://github.com/koala73/worldmonitor" target="_blank" rel="noopener noreferrer" className="text-primary underline">World Monitor</Link>（MIT 协议，嵌入端点 worldmonitor.app/embed）。
        本页仅作外部环境情报参考，与本平台碳积分、节能托管业务无交易关系；情报数据以 World Monitor 官方口径为准。
      </Note>
    </div>
  );
}
