"use client";

import { HoloPageShell } from "@/components/holo/HoloPageShell";
import { HoloPanel } from "@/components/holo/ui";
import sub from "@/components/holo/subpage.module.css";

const QA = [
  {
    q: "这个平台现在主要做什么？",
    a: "港华能源零碳园区能源运营平台两条主线：一是 10 选 5 板块竞标，每 5 分钟一期，每期从 10 个零碳能源板块中公开开出 1 个中标板块；参与时可选择 1–5 个板块，选中越少中标倍数越高；二是节能托管，园区合同能源管理（EMC）项目按份额参与，项目按发行计划逐日推进募集，满额后进入运行并按月度节能考核分享效益。",
  },
  {
    q: "10 选 5 怎么参与？",
    a: "每期 5 分钟，前 4 分钟可提交、最后 30 秒封盘。每期每人可提交 1 张竞标单，选择 1–5 个板块，每个板块各占 1 份份额；只要所选板块包含本期唯一中标板块，整单全部板块中标，按选中数量对应倍数结算（选 5 个 ×1.95、4 个 ×2.4375、3 个 ×3.25、2 个 ×4.875、1 个 ×9.75）；若中标板块不在所选范围内，全部参与份额不返还。",
  },
  {
    q: "碳积分是什么？",
    a: "平台内碳积分仅用于记录节能贡献、参与板块竞标与兑换能效权益，不可提现、不可转让、不具货币属性。",
  },
  {
    q: "充值通道怎么获取？",
    a: "充值通道由平台运营配置，登录后在「我的持仓 → 充值通道」查看收款信息；完成转账后由平台运营核对并入账积分。",
  },
  {
    q: "实名认证流程是什么？",
    a: "登录后在「我的持仓 → 实名认证」提交真实姓名与身份证号，平台校验通过后进入待审核；平台运营审核通过或驳回，驳回会给出原因，可修改后重新提交。",
  },
  {
    q: "全球情报会影响竞标结果或托管结算吗？",
    a: "不会。全球情报仅作为港华能源园区运营与投资背景参考，不参与 10 选 5 竞标结果判定，也不改变节能托管考核结算。",
  },
];

export default function FaqPage() {
  return (
    <HoloPageShell active="portfolio">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>HELP CENTER · PLATFORM GUIDE</span>
          <h1 className={sub.pageTitle}>帮助中心</h1>
          <p className={sub.pageDesc}>港华能源零碳园区平台当前主线：10 选 5 板块竞标与节能托管。</p>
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
