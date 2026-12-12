"use client";

import { COPY } from "@/lib/copy";
import { Panel, SectionHeading } from "./shared";

const STEPS = [
  {
    step: "01",
    title: "数据采集",
    body: `采集节点每 5 分钟上报一次${COPY.entity.index}，10 个分项覆盖光伏、储能、负荷、绿电、碳资产、虚拟电厂、能效、多能联供、供热与综合。`,
  },
  {
    step: "02",
    title: "负荷竞标",
    body: "园区按周期报出可削减负荷与报价，平台按低价优先清算，中标量进入本期响应清单。",
  },
  {
    step: "03",
    title: "激励发放",
    body: "本期截止后按清算价结算：中标且履约的部分发放响应补偿，履约不足按缺口扣罚保证金，数据缺口时全额退回。",
  },
  {
    step: "04",
    title: "节能托管",
    body: "改造项目按月度节能考核结算节约电量，按投资人分成比例入账节能量分成；认购本金在托管期满后全额返还。",
  },
];

/**
 * 运营链路：说明「平台在做什么」的一段实体叙事
 *
 * 配图为场站管线巡检（工业现场），放在左侧文字右侧图像的位置，
 * 作用是让页面在数据之外还有一处真实的能源现场，避免通篇只有数字。
 */
export function OperationsStrip() {
  return (
    <Panel padded={false} className="overflow-hidden">
      <div className="grid md:grid-cols-[1.1fr_1fr]">
        <div className="p-4 sm:p-5">
          <SectionHeading title="运营链路" hint="从表计采集到碳积分入账，每一步都可复核、可追溯。" />
          <ol className="mt-4 space-y-3">
            {STEPS.map((item) => (
              <li key={item.step} className="flex gap-3">
                <span className="num mt-0.5 shrink-0 text-[11px] font-semibold text-primary">{item.step}</span>
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-text-1">{item.title}</div>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-text-3">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="relative min-h-[170px] border-t border-line md:min-h-0 md:border-t-0 md:border-l">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/our-business.jpg"
            alt="工业园区能源站现场巡检"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2">
            <span className="text-[9.5px] tracking-wide text-white/80">场站管线巡检 · 节能改造现场</span>
          </div>
        </div>
      </div>
    </Panel>
  );
}
