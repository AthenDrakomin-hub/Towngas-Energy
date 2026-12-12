"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { COPY } from "@/lib/copy";

/**
 * 页面报头：白底 + 官方 logo + 绿色细分割线
 *
 * 港华官网的每一页都从「品牌条」开始，这里照同一套秩序：
 * 左侧品牌资产（logo 用官方 717×128 原图，不裁不染色），中间是产品定位，
 * 右侧放当期的运营口径（周期、数据时刻），底边一条 2px 港华绿细线收口。
 */
export function InvestMasthead({
  title,
  meta,
  breadcrumb,
}: {
  /** 页面主标题（/invest 用产品定位，详情页用项目名） */
  title?: ReactNode;
  /** 右上的当期口径信息 */
  meta?: ReactNode;
  breadcrumb?: { label: string; href?: string }[];
}) {
  return (
    <div>
      {breadcrumb && breadcrumb.length > 0 ? (
        <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] text-text-3">
          {breadcrumb.map((item, index) => (
            <span key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 ? <span className="text-text-4">/</span> : null}
              {item.href ? (
                <Link href={item.href} className="transition-colors hover:text-primary">
                  {item.label}
                </Link>
              ) : (
                <span className="text-text-2">{item.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      <div className="overflow-hidden rounded-[14px] border border-line bg-bg-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 sm:px-5">
          {/* 品牌资产：官方 logo 原图 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-official.png"
            alt="港华智慧能源 Towngas Smart Energy"
            className="h-7 w-auto shrink-0 sm:h-8"
          />
          <span className="hidden h-7 w-px bg-line sm:block" aria-hidden />
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold tracking-wide text-text-1">
              {title ?? COPY.platform.product}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-text-3">
              {COPY.platform.name} · {COPY.platform.tagline}
            </div>
          </div>
          {meta ? <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-text-3">{meta}</div> : null}
        </div>
        {/* 港华绿细分割线 */}
        <div className="h-[2px] w-full bg-gradient-to-r from-primary via-primary/45 to-primary/10" aria-hidden />
      </div>
    </div>
  );
}
