import { Shell } from "@/components/Shell";
import { Card } from "@/components/ui/display/Card";
import { Badge } from "@/components/ui/display/Badge";
import { COPY } from "@/lib/copy";
import { FOUR_PLATFORMS } from "@/lib/constants";

/**
 * 关于我们 · 平台说明
 *
 * 问答只回答一个实际问题：港华智慧能源这套「指数研判 + 节能托管 + 能效激励」
 * 在能源运营里是怎么跑起来的。所有口径与 COPY 词表一致。
 */
const OPS_FAQ: { q: string; a: string }[] = [
  {
    q: "这个平台是做什么的？",
    a: `${COPY.platform.name}·${COPY.platform.product}。平台把园区侧的综合能源指数（EEI）按 1 / 5 / 10 / 15 / 30 分钟切成研判周期，园区能源管理者据此提交对下一期指数的研判；研判命中获得能效激励（碳积分），长期节能改造则以节能托管的方式认购收益权、按节能量分成。`,
  },
  {
    q: "综合能源指数（EEI）是怎么来的？",
    a: "EEI 由十个维度构成：光伏出力、储能充放、负荷调节、绿电交易、碳资产流动、虚拟电厂调度、能效管理、多能联供、区域供热，末位为综合值。每个维度取值 1–10，每 5 分钟一个采样窗口，采集结果同时写入链上存证，可回溯。",
  },
  {
    q: "「提交研判」具体在判断什么？",
    a: "五个研判维度回答五个运营问题：指数走向（上行 / 下行）、负荷区间（高位 / 低位）、波动幅度（剧烈 / 平缓）、精确点位（1–10）、联合研判（走向 + 区间的四项组合）。它是运营侧的判断记录，不是交易委托，也不会产生任何对外交易指令。",
  },
  {
    q: "激励倍数和激励池是怎么定的？",
    a: `固定倍数维度（区间 / 波动 / 点位 / 联合）按公开的激励倍数发放；走向维度采用按贡献分配——同一期内命中方向的份额按各自占比分享扣除运营费后的 ${"95%"}。每期计提 5% ${COPY.action.platformFee}，用于数据采集、指数校验与平台运维。`,
  },
  {
    q: "碳积分的用途边界是什么？",
    a: `${COPY.platform.disclaimer}它记录的是园区在平台上的节能贡献，可兑换能效权益（报告、诊断、培训等），不构成任何形式的支付工具。`,
  },
  {
    q: "研判偏差了会怎样？",
    a: "偏差方向的份额不返还，记录标注为「研判偏差」；若本期因数据缺口被判定无效，则该期所有份额原路退回，不做任何折算，也不会用估算值补齐结果。",
  },
  {
    q: "节能托管（EMC）是怎么分成的？",
    a: "园区以「收益权份额」认购托管项目，平台以改造前的能耗基准线为基线，核算节约电量与节约电费，按约定分成比例逐期结算节能量分成；托管到期返还本金。募集进度、考核档位与分成比例在项目页公示。",
  },
  {
    q: "数据可靠吗？",
    a: "指数来自公开接口的实时采集，每分钟一条并附在线采集节点数；采集失败时该周期被标记为「数据缺口」并按无效处理，份额退回，绝不伪造结果。",
  },
  {
    q: "为什么界面上有这么多面板？",
    a: "运营判断需要完整的上下文：指数快照、份额流向、五因子模型输出、平台运行日志、园区能效榜。这些面板全部由真实采集与结算数据驱动，反映的是同一期内的运营状态。",
  },
  {
    q: "参与频率会不会太高？",
    a: "平台内置连续在线提醒、冷静期与单期份额上限。连续在线超过 30 分钟会弹出提醒，用户可在「我的 → 参与保护」中主动开启冷静期，暂停提交研判。",
  },
];

export default function FaqPage() {
  return (
    <Shell>
      <div className="mx-auto max-w-4xl space-y-4">
        <Card>
          <div className="p-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-gray-800">平台说明 · FAQ</h1>
              <Badge tone="primary">{COPY.platform.product}</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              {COPY.platform.name}·{COPY.platform.product} —— {COPY.platform.tagline}。以下问答说明平台在能源运营里
              承担什么角色、数据从哪来、激励怎么发，术语与站内页面保持一致。
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {FOUR_PLATFORMS.map((p) => (
                <div key={p.key} className="rounded-lg bg-white p-3 border border-gray-200">
                  <div className="text-sm font-semibold text-gray-800">{p.name}</div>
                  <p className="mt-1 text-xs text-gray-500">{p.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {OPS_FAQ.map((item) => (
          <Card key={item.q}>
            <div className="p-2">
              <h2 className="text-sm font-semibold text-success">Q · {item.q}</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.a}</p>
            </div>
          </Card>
        ))}

        <Card title="运营口径与数据说明" status="warn">
          <ul className="space-y-2 text-sm leading-relaxed text-gray-500">
            <li>· 研判周期按 1 / 5 / 10 / 15 / 30 分钟排布，逐期采集、逐期结算，每日约 288 个窗口。</li>
            <li>· 单期研判份额与每日参与上限由平台统一配置，超限将拒绝提交，并在提交前提示当前区间。</li>
            <li>· {COPY.platform.disclaimer}</li>
            <li>· 平台运营费按 5% 逐期计提，用于数据采集、指数校验与平台运维，不构成任何投资回报承诺。</li>
            <li>· 采集失败时该周期标记为「数据缺口」，份额原路退回，平台不伪造结果。</li>
          </ul>
        </Card>
      </div>
    </Shell>
  );
}
