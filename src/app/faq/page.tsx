"use client";

import { HoloPageShell } from "@/components/holo/HoloPageShell";
import { HoloPanel } from "@/components/holo/ui";
import sub from "@/components/holo/subpage.module.css";

const QA = [
  {
    q: "这个平台现在主要做什么？",
    a: "两条主线：一是 10 选 5 板块竞标，每 5 分钟一期，每期从 10 个能源板块中随机开出 5 个中标板块，也可由后台控盘预设；二是节能托管，园区节能改造项目按份额认购，后台按每日种子进度计划推进募集，满员后进入运行并按月度考核分成。",
  },
  {
    q: "10 选 5 怎么玩？",
    a: "每期 5 分钟，前 4 分钟可提交、最后 30 秒封盘。每次最多选 5 个板块、每份份额命中后按 ×1.95 返还；未命中份额不返还。开奖随机抽取 5 个板块，后台可在当期开奖前预设结果。",
  },
  {
    q: "碳积分是什么？",
    a: "平台内碳积分仅用于记录节能贡献、参与板块竞标与兑换能效权益，不可提现、不可转让、不具货币属性。",
  },
  {
    q: "充值通道怎么获取？",
    a: "充值通道由后台运营配置，登录后在「我的持仓 → 充值通道」查看收款信息；完成转账后由后台核对并入账积分。",
  },
  {
    q: "实名认证流程是什么？",
    a: "登录后在「我的持仓 → 实名认证」提交真实姓名与身份证号，后端校验通过后进入待审核；管理员在后台审核通过或驳回，驳回会给出原因，可修改后重新提交。",
  },
  {
    q: "全球情报会影响开奖或托管结算吗？",
    a: "不会。全球情报仅展示航运、地缘、能源与政策等背景信息，不参与 10 选 5 开奖，也不改变节能托管结算。",
  },
];

export default function FaqPage() {
  return (
    <HoloPageShell active="portfolio">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>HELP CENTER · PLATFORM GUIDE</span>
          <h1 className={sub.pageTitle}>帮助中心</h1>
          <p className={sub.pageDesc}>当前平台主线说明：10 选 5 板块竞标与节能托管。</p>
        </div>
      </div>
      <HoloPanel title="常见问题" en="FAQ">
        <div className={sub.profileList}>
          {QA.map((item) => (
            <div key={item.q} style={{ padding: "12px 0", borderBottom: "1px dashed rgba(56,189,248,0.12)" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text1)", marginBottom: 6 }}>{item.q}</div>
              <div style={{ fontSize: 11.5, lineHeight: 1.75, color: "var(--text2)" }}>{item.a}</div>
            </div>
          ))}
        </div>
      </HoloPanel>
    </HoloPageShell>
  );
}
