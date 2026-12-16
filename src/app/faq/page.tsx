"use client";

import { HoloPageShell } from "@/components/holo/HoloPageShell";
import { HoloPanel } from "@/components/holo/ui";
import sub from "@/components/holo/subpage.module.css";

const QA = [
  {
    q: "港华能源是做什么的？",
    a: "港华能源是香港中华煤气集团核心成员、港华智慧能源（01083.HK）可再生能源业务品牌，定位全球领先的「气派」能源互联网聚合服务商。以「零碳智慧工业园区」为核心场景，提供分布式光伏、新型储能、充换电、多能联供等能源基础设施投资、建设与运营，以及能效管理、碳管理、绿电交易、资产托管等智慧增值服务。",
  },
  {
    q: "这个平台现在主要做什么？",
    a: "港华能源·零碳智慧园区能源运营平台围绕两条主线：一是 10 选 5 能源板块竞标，每 5 分钟一期，每期公布 1 个中标板块，可选 1–5 个板块；二是节能托管，面向零碳智慧工业园区与低碳工厂的合同能源管理（EMC）及能源费用托管项目，按计划募集并按月度节能考核分享效益。",
  },
  {
    q: "港华能源有哪些业务品牌？",
    a: "港华能源围绕「光储售碳综」核心赛道布局七星服务：港华绿电（绿电与绿证交易）、港华碳资产（碳盘查、碳信用交易及开发、碳中和认证）、港华数能（零碳科技与数智化能源管理）、港华储能（新型储能投资、建设与运营）、港华综能（虚拟电厂与综合能源服务）、港华建能（工程管理）、港华能科（智慧运维与能效服务）。",
  },
  {
    q: "10 选 5 怎么参与？",
    a: "每期 5 分钟，前 4 分钟可提交，最后 30 秒截止。每期每人可提交 1 张竞标单，选择 1–5 个板块，每个板块各占 1 份份额；只要所选板块包含本期唯一中标板块，整单全部板块中标，按选中数量对应倍数结算（选 5 个 ×1.95、4 个 ×2.4375、3 个 ×3.25、2 个 ×4.875、1 个 ×9.75）；若所选板块未包含中标板块，全部参与份额不返还。",
  },
  {
    q: "平台积分是什么？",
    a: "平台积分仅用于记录园区节能贡献、参与板块竞标与兑换能效权益，不可提现、不可转让、不具货币属性。",
  },
  {
    q: "积分充值怎么操作？",
    a: "登录后在「我的持仓 → 充值通道」选择可用通道并完成转账，平台核对后入账积分。",
  },
  {
    q: "实名认证流程是什么？",
    a: "登录后在「我的持仓 → 实名认证」提交真实姓名与身份证号，平台校验后进入审核；审核通过或驳回会同步到本页，驳回后可修改重新提交。",
  },
  {
    q: "全球情报会影响竞标结果或托管结算吗？",
    a: "不会。全球情报仅作为零碳智慧园区能源运营与行业研究背景参考，不参与 10 选 5 竞标结果判定，也不改变节能托管考核结算。",
  },
];

export default function FaqPage() {
  return (
    <HoloPageShell active="portfolio">
      <div className={sub.pageHead}>
        <div>
          <span className={sub.eyebrow}>HELP CENTER · PLATFORM GUIDE</span>
          <h1 className={sub.pageTitle}>帮助中心</h1>
          <p className={sub.pageDesc}>平台参与说明：10 选 5 能源板块竞标与节能托管常见问题。</p>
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
