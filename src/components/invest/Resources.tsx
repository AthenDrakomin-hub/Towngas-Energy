"use client";

import Link from "next/link";
import { COPY } from "@/lib/copy";
import { DisclaimerLine, Panel, Pill, SectionHeading } from "./shared";

/**
 * 资料与报告
 *
 * 三份对外披露材料（年报 / ESG / 投资者关系）只做「小尺寸缩略卡」：
 * 这些封面本身就带大量文字，裁成背景会和页面文案打架，
 * 所以统一压在 3:4 的书封比例里、带 1px 浅边，标题写在卡片正文里。
 *
 * 链接先指向 # 并标注「示例素材」——正式上线时替换成 PDF 地址。
 */
const DOCS = [
  {
    key: "annual",
    title: "2025 年年报",
    meta: "年度报告 · 股份代号 1083",
    src: "/images/stock-1083.jpg",
    /** 原图是左右双封面版式，按左侧书封裁切 */
    position: "30% 50%",
  },
  {
    key: "esg",
    title: "2025 年 ESG 报告",
    meta: "环境、社会及管治报告",
    src: "/images/banner-2026.png",
    position: "33% 50%",
  },
  {
    key: "ir",
    title: "投资者关系资料",
    meta: "年度业绩 · 分析师简报",
    src: "/images/investor-relations.jpg",
    position: "50% 50%",
  },
];

export function Resources() {
  return (
    <div className="space-y-4">
      <Panel>
        <SectionHeading
          title="资料与报告"
          hint="平台的运营口径与集团披露口径保持一致，下列材料可对照阅读。"
          right={<Pill tone="mute">示例素材</Pill>}
        />

        <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
          {DOCS.map((doc) => (
            <a
              key={doc.key}
              href="#"
              className="group flex gap-3 rounded-[12px] border border-line bg-bg-1 p-2.5 transition-colors hover:border-primary/50 hover:bg-bg-2"
            >
              <span className="relative block aspect-[3/4] w-[64px] shrink-0 overflow-hidden rounded-[6px] border border-line bg-bg-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={doc.src}
                  alt={`${doc.title} 封面`}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  style={{ objectPosition: doc.position }}
                />
              </span>
              <span className="flex min-w-0 flex-1 flex-col justify-center">
                <span className="truncate text-[11.5px] font-semibold text-text-1">{doc.title}</span>
                <span className="mt-0.5 truncate text-[10px] text-text-3">{doc.meta}</span>
                <span className="mt-1.5 flex items-center gap-1.5">
                  <span className="rounded border border-line bg-bg-2 px-1 py-0.5 text-[9px] text-text-3">PDF</span>
                  <span className="text-[9px] text-text-4">示例素材 · 待替换</span>
                </span>
              </span>
            </a>
          ))}
        </div>
      </Panel>

      {/* 关于平台：企业形象图 + 平台定位 + 统一积分声明 */}
      <Panel padded={false} className="overflow-hidden">
        <div className="grid md:grid-cols-[1fr_1.15fr]">
          <div className="relative min-h-[150px] md:min-h-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/about-us.jpg"
              alt="港华智慧能源办公总部"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          </div>
          <div className="p-4 sm:p-5">
            <SectionHeading title="关于本平台" />
            <p className="mt-2.5 text-[11px] leading-relaxed text-text-2">
              {COPY.platform.name}·{COPY.platform.product}面向零碳园区提供绿电交易、碳资产管理、
              虚拟电厂调度与综合能源服务。平台把{COPY.entity.index}作为唯一的研判基准，
              把节能改造项目的真实节约电量作为唯一的分成来源 —— 数据可复核，口径可追溯。
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link
                href="/faq"
                className="rounded-md border border-line px-2.5 py-1 text-[11px] font-medium text-text-2 transition-colors hover:border-primary/50 hover:text-text-1"
              >
                平台说明
              </Link>
              <Link
                href="/signal"
                className="rounded-md border border-line px-2.5 py-1 text-[11px] font-medium text-text-2 transition-colors hover:border-primary/50 hover:text-text-1"
              >
                指数研究
              </Link>
              <span className="num text-[10px] text-text-4">v{`2.0`} · 运营口径</span>
            </div>
            <div className="mt-3 border-t border-line pt-2.5">
              <DisclaimerLine />
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
