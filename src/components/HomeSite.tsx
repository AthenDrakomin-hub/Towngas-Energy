"use client";

import { useEffect, useRef, useState } from "react";
import {
  SolarIcon, BatteryIcon, ChargeIcon, MultiEnergyIcon,
  EfficiencyIcon, CarbonIcon, GasIcon, GlobeIcon,
  PeopleIcon, ShieldIcon, PlatformIcon,
} from "@/components/Icons";

/* ─── data ─── */
const STATS = [
  { value: "25", label: "覆盖省级地区" },
  { value: "2000+", label: "工业客户" },
  { value: "2.8GW", label: "光伏并网规模" },
  { value: "1041MWh", label: "工商业储能签约" },
];

const PROJECTS = [
  { value: "3500+", label: "全国智慧能源项目" },
  { value: "128", label: "零碳智慧工业园区" },
  { value: "190+", label: "城市燃气项目" },
  { value: "1760万", label: "服务客户（户）" },
];

const BUSINESS = [
  { icon: <SolarIcon />, title: "分布式光伏", desc: "全国23省布局超1000个工商业分布式光伏项目，累计签约3GW、并网2.8GW。广东省单体容量最大分布式光伏电站——鞍钢联众29.13MW项目，助力钢铁行业打造零碳解决方案。" },
  { icon: <BatteryIcon />, title: "储能系统", desc: "2025年在马鞍山建成安徽省最大用户侧储能电站，总容量100.5MWh。2026年与微和新能源合作开发舟山10MW/20MWh储能项目正式并网，削峰填谷、提升能效。" },
  { icon: <ChargeIcon />, title: "充换电网络", desc: "充电换电基础设施投资与运营，构建绿色出行能源补给网络。为纵横钢铁投资建设26.87MW光伏项目的同时，提供重卡充换电、余热利用等智慧能碳服务。" },
  { icon: <MultiEnergyIcon />, title: "多能联供", desc: "冷热电三联供、工业蒸汽、余热回收等多能互补系统。在山东济宁围绕运河港口、工厂、燃煤发电站、酒店、社区等场景开发综合能源解决方案。" },
  { icon: <EfficiencyIcon />, title: "能效 & 碳管理", desc: "基于AIoT的Tera Planet碳汭星云智慧能源生态平台，汇集光伏、储能、充电等监测运行数据，实时监测、智能调控，助力企业降低用能成本、达成减碳目标。" },
  { icon: <CarbonIcon />, title: "绿电交易 & VPP", desc: "2025年售电交易量达84亿度。与清华大学合作研发AI算法，在深圳、上海等地取得虚拟电厂运营商资质，在全国「三省三市」布局虚拟电厂，参与电网削峰填谷。" },
];

const MILESTONES = [
  { year: "2025", title: "马鞍山用户侧储能电站投运", desc: "安徽省最大用户侧储能电站，总容量100.5MWh，标志着港华在储能领域实现里程碑式突破。" },
  { year: "2025", title: "分布式光伏并网达2.8GW", desc: "2025年可再生能源业务覆盖内地25个省级地区，服务超过2000个工业客户，发电量达24.8亿度。" },
  { year: "2026", title: "深交所首单港资机构间REITs", desc: "在深交所成功发行市场首单港资公司机构间REITs，全市场首单工商业分布式光伏及储能类REITs，打通清洁能源资产证券化通道。" },
  { year: "2026", title: "舟山10MW/20MWh储能并网", desc: "微和新能源与港华能源合作开发的舟山长宏国际船舶修造10MW/20MWh储能项目正式并网。" },
];

const PARTNERS = ["清华大学", "天合光能", "腾讯云", "微和新能源", "欧达光电"];

const GAS_STATS = [
  { value: "190+", label: "城市燃气项目" },
  { value: "1,760万", label: "服务客户（户）" },
  { value: "172亿m³", label: "2024年燃气销售量" },
];

const ESG = [
  { icon: <GlobeIcon />, title: "环境", desc: "双碳战略落地，分布式光伏+储能+绿电交易，助力客户实现100%绿电使用目标。" },
  { icon: <PeopleIcon />, title: "社会", desc: "服务逾1760万户居民及工商业客户，城市燃气+综合能源双轮驱动，保障区域能源安全。" },
  { icon: <ShieldIcon />, title: "管治", desc: "ESG委员会、企业管治、可持续发展成就、绿色和可持续金融，四大支柱构建负责任企业。" },
];

const NEWS = [
  { date: "2026-08-17", title: "燃气利润稳健增长，可再生能源积极应对行业挑战" },
  { date: "2026-06-30", title: "舟山10MW/20MWh储能项目正式并网" },
  { date: "2026-03-18", title: "逆市攻坚展韧性，业务保持稳健" },
];

/* ─── hook ─── */
function useInView(ref: React.RefObject<HTMLDivElement | null>, threshold = 0.15) {
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) setVis(true); }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, threshold]);
  return vis;
}

/* ─── component ─── */
export function HomeSite() {
  const s1 = useRef<HTMLDivElement>(null);
  const s2 = useRef<HTMLDivElement>(null);
  const s3 = useRef<HTMLDivElement>(null);
  const s4 = useRef<HTMLDivElement>(null);
  const s5 = useRef<HTMLDivElement>(null);
  const s6 = useRef<HTMLDivElement>(null);
  const s7 = useRef<HTMLDivElement>(null);
  const s8 = useRef<HTMLDivElement>(null);
  const s9 = useRef<HTMLDivElement>(null);
  const v1 = useInView(s1);
  const v2 = useInView(s2);
  const v3 = useInView(s3);
  const v4 = useInView(s4);
  const v5 = useInView(s5);
  const v6 = useInView(s6);
  const v7 = useInView(s7);
  const v8 = useInView(s8);
  const v9 = useInView(s9);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white text-gray-900">

      {/* ═══ NAV ═══ */}
      <nav className="sticky top-0 z-50 border-b border-gray-100 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <a href="/" className="flex items-center gap-2">
            <img src="/logo/towngas-logo.png" alt="港华能源" className="h-8 w-8" />
            <div>
              <div className="text-sm font-bold leading-tight">港华能源</div>
              <div className="text-[9px] text-gray-400">Towngas Energy</div>
            </div>
          </a>
          <div className="hidden items-center gap-6 text-xs font-medium text-gray-600 md:flex">
            <a href="#about" className="hover:text-emerald-600">关于我们</a>
            <a href="#business" className="hover:text-emerald-600">业务版图</a>
            <a href="#gas" className="hover:text-emerald-600">城市燃气</a>
            <a href="#esg" className="hover:text-emerald-600">ESG</a>
            <a href="#milestones" className="hover:text-emerald-600">里程碑</a>
            <a href="#platform" className="hover:text-emerald-600">智慧平台</a>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setMenuOpen(!menuOpen)} className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 md:hidden" aria-label="菜单">
              <div className="relative h-4 w-4">
                <span className={`absolute left-0 top-0 h-0.5 w-4 rounded bg-gray-600 transition-all ${menuOpen ? "translate-y-1.5 rotate-45" : ""}`} />
                <span className={`absolute left-0 top-1.5 h-0.5 w-4 rounded bg-gray-600 transition-all ${menuOpen ? "opacity-0" : ""}`} />
                <span className={`absolute left-0 top-3 h-0.5 w-4 rounded bg-gray-600 transition-all ${menuOpen ? "-translate-y-1 -rotate-45" : ""}`} />
              </div>
            </button>
            <a href="/login" className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700">
              进入交易平台
            </a>
          </div>
        </div>
        {/* mobile menu dropdown */}
        {menuOpen && (
          <div className="border-t border-gray-100 bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-3">
              {["about", "business", "gas", "esg", "milestones", "platform"].map((id) => (
                <a key={id} href={`#${id}`} onClick={() => setMenuOpen(false)} className="text-sm font-medium text-gray-700 hover:text-emerald-600">
                  {{ about: "关于我们", business: "业务版图", gas: "城市燃气", esg: "ESG", milestones: "里程碑", platform: "智慧平台" }[id]}
                </a>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* ═══ HERO ═══ */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 text-white">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-400/10" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-teal-400/10" />
        {/* subtle grid pattern */}
        <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{ backgroundImage: "radial-gradient(circle, white 1px, transparent 1px)", backgroundSize: "32px 32px" }} />

        <div className="relative mx-auto max-w-5xl px-6 py-28 md:py-36">
          <div className="mb-6 flex items-center gap-3">
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[10px] font-semibold tracking-widest text-emerald-300 uppercase">
              港华智慧能源 · 可再生能源业务品牌
            </span>
            <span className="hidden text-[10px] text-emerald-400/60 md:inline">港交所：1083.HK</span>
          </div>

          <h1 className="mb-6 text-4xl font-extrabold leading-tight md:text-6xl lg:text-7xl">
            气派<span className="text-emerald-400">·</span>能源互联网
            <br />
            <span className="text-emerald-300">聚合服务商</span>
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-emerald-100/70 md:text-lg">
            香港中华煤气集团核心成员，以「综能化、去碳化、数智化」三大战略方向，
            聚焦分布式光伏、储能、充换电、多能联供等能源基础设施的投资、建设与运营，
            以及能效管理、碳管理、绿电交易等增值服务。
          </p>

          <div className="mt-10 flex flex-wrap gap-4">
            <a href="#business" className="rounded-lg bg-white px-7 py-3 text-sm font-semibold text-emerald-900 shadow-xl shadow-black/20 transition hover:bg-emerald-50">
              探索业务版图 →
            </a>
            <a href="#platform" className="rounded-lg border border-white/25 px-7 py-3 text-sm font-semibold text-white/90 transition hover:bg-white/10">
              智慧能源生态平台
            </a>
          </div>

          {/* hero stats strip */}
          <div ref={s1} className="mt-16 grid grid-cols-2 gap-4 md:grid-cols-4">
            {STATS.map((s, i) => (
              <div
                key={s.label}
                className={`rounded-xl border border-white/10 bg-white/5 p-4 text-center backdrop-blur-sm transition-all duration-700 ${
                  v1 ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                }`}
                style={{ transitionDelay: `${i * 100}ms` }}
              >
                <div className="text-2xl font-extrabold text-emerald-300 md:text-3xl">{s.value}</div>
                <div className="mt-1 text-[10px] font-medium tracking-wide text-emerald-100/60 md:text-xs">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 1440 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M0 40C240 80 480 0 720 40C960 80 1200 0 1440 40V80H0V40Z" fill="white" />
        </svg>
      </section>

      {/* ═══ ABOUT ═══ */}
      <section id="about" ref={s2} className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid items-center gap-12 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">关于我们</p>
              <h2 className="mb-6 text-3xl font-extrabold leading-tight text-gray-900 md:text-4xl">
                香港中华煤气集团<br />核心成员企业
              </h2>
              <p className="mb-4 leading-relaxed text-gray-600">
                港华能源是港华智慧能源（港交所：1083.HK）旗下可再生能源业务品牌，
                传承香港中华煤气百年服务基因，定位为「气派」能源互联网聚合服务商。
              </p>
              <p className="mb-6 leading-relaxed text-gray-600">
                以零碳智慧工业园区和低碳工厂为核心场景，在全国投资建设的分布式光伏、储能、
                充换电站、冷热电多联供等绿色智慧能源基础设施上，依托
                <b className="text-gray-900"> Tera Planet 碳汭星云</b>
                智慧能源生态平台的数据汇接，构建网络数据互联，帮助工商业客户实现
                「源网荷储」一体化运行和区域能源管理数智化升级。
              </p>
              <div className="flex flex-wrap gap-3">
                {["综合能源", "零碳园区", "虚拟电厂", "碳管理"].map((t) => (
                  <span key={t} className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* project stats card */}
            <div ref={s3} className="grid grid-cols-2 gap-4">
              {PROJECTS.map((p, i) => (
                <div
                  key={p.label}
                  className={`rounded-2xl border border-gray-100 bg-gray-50 p-5 text-center transition-all duration-700 ${
                    v3 ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
                  }`}
                  style={{ transitionDelay: `${i * 120}ms` }}
                >
                  <div className="text-3xl font-extrabold text-emerald-600 md:text-4xl">{p.value}</div>
                  <div className="mt-1.5 text-xs font-medium text-gray-500">{p.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ═══ BUSINESS ═══ */}
      <section id="business" ref={s4} className="bg-gray-50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-14 text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">业务版图</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">六大核心业务</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-gray-500">
              一站式综合能源方案，覆盖能源基础设施全链条，从资源评估到并网发电，
              从能效管理到碳交易，助力企业落实 ESG 管理与双碳目标。
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {BUSINESS.map((b, i) => (
              <div
                key={b.title}
                className={`group rounded-2xl border border-gray-100 bg-white p-7 shadow-sm transition-all duration-500 hover:-translate-y-1.5 hover:shadow-lg ${
                  v4 ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
                }`}
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-3xl transition group-hover:bg-emerald-100">
                  {b.icon}
                </div>
                <h3 className="mb-3 text-lg font-bold text-gray-900">{b.title}</h3>
                <p className="text-sm leading-relaxed text-gray-500">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CITY GAS ═══ */}
      <section id="gas" ref={s7} className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid items-center gap-12 md:grid-cols-2">
            <div className="order-2 md:order-1">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50">
                <GasIcon className="h-7 w-7" />
              </div>
              <p className="mb-2 text-xs font-bold tracking-[0.2em] text-amber-600 uppercase">城市燃气业务</p>
              <h2 className="mb-6 text-3xl font-extrabold leading-tight text-gray-900 md:text-4xl">
                百年服务基因<br />城市燃气基石
              </h2>
              <p className="mb-4 leading-relaxed text-gray-600">
                自1994年进入内地市场，港华已建立了庞大的客户资源及业务网络，
                基础稳健。天然气作为最洁净的化石能源之一，在能源结构将持续发挥重要角色，
                且易于结合其他洁净能源综合使用。
              </p>
              <p className="mb-6 leading-relaxed text-gray-600">
                针对城市燃气业务，集团大力推展「燃气+」综合能源服务，提供一站式低碳、高效的
                轻资产类能源服务解决方案，满足客户的多元用能需求。目标客户包括医院、学校、
                政府机关、商业综合体等项目。在北方地区大力推广清洁取暖应用，
                特别是集中供暖在此地区需求甚大。
              </p>
            </div>

            <div ref={s8} className="order-1 grid grid-cols-1 gap-4 md:order-2 md:grid-cols-1">
              {GAS_STATS.map((g, i) => (
                <div
                  key={g.label}
                  className={`flex items-center gap-4 rounded-2xl border border-amber-100 bg-amber-50 p-5 transition-all duration-700 ${
                    v7 ? "translate-x-0 opacity-100" : "translate-x-8 opacity-0"
                  }`}
                  style={{ transitionDelay: `${i * 120}ms` }}
                >
                  <div className="text-3xl font-extrabold text-amber-600 md:text-4xl">{g.value}</div>
                  <div className="text-xs font-medium text-amber-700/70">{g.label}</div>
                </div>
              ))}
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5">
                <div className="text-xs font-bold text-amber-700 mb-2">「燃气+」综合能源服务</div>
                <div className="flex flex-wrap gap-2">
                  {["轻资产能源服务", "医院/学校/政府机关", "清洁取暖", "新能源产业用气"].map((t) => (
                    <span key={t} className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-medium text-amber-800">{t}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ ESG ═══ */}
      <section id="esg" className="bg-gray-50 py-20">
        <div className="mx-auto max-w-5xl px-6">
          <div className="mb-12 text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">环境 · 社会 · 管治</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">ESG 可持续发展</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-gray-500">
              港华一向重视环境、社会及管治（ESG）议题，为可持续发展的未来作出重大贡献。
              从绿色金融到管治架构，构建负责任的能源企业。
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {ESG.map((e, i) => (
              <div
                key={e.title}
                className={`rounded-2xl border border-gray-100 bg-white p-7 text-center shadow-sm transition-all duration-500 hover:shadow-md ${
                  v8 ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
                }`}
                style={{ transitionDelay: `${i * 100}ms` }}
              >
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-3xl">{e.icon}</div>
                <h3 className="mb-3 text-lg font-bold text-gray-900">{e.title}</h3>
                <p className="text-sm leading-relaxed text-gray-500">{e.desc}</p>
              </div>
            ))}
          </div>
          {/* green finance strip */}
          <div className={`mt-8 rounded-2xl border border-emerald-100 bg-emerald-50 p-6 ${v8 ? "opacity-100" : "opacity-0"} transition-all duration-700`} style={{ transitionDelay: "300ms" }}>
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="text-xs font-bold text-emerald-700">绿色和可持续金融</div>
                <div className="mt-1 text-sm text-gray-600">穆迪 Baa1 · 标准普尔 BBB+ · 中诚信国际 AAA — 三大机构均给出稳定展望</div>
              </div>
              <div className="ml-auto flex gap-4">
                <div className="text-center">
                  <div className="text-xl font-extrabold text-emerald-600">8.12亿</div>
                  <div className="text-[10px] text-gray-500">第三期类REIT规模</div>
                </div>
                <div className="text-center">
                  <div className="text-xl font-extrabold text-emerald-600">4连发</div>
                  <div className="text-[10px] text-gray-500">类REITs发行纪录</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ NEWS ═══ */}
      <section ref={s9} className="bg-white py-20">
        <div className="mx-auto max-w-4xl px-6">
          <div className="mb-10 text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">焦点资讯</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">新闻动态</h2>
          </div>
          <div className="space-y-4">
            {NEWS.map((n, i) => (
              <div
                key={n.title}
                className={`flex items-center gap-4 rounded-xl border border-gray-100 bg-gray-50 p-5 transition-all duration-500 hover:bg-white hover:shadow-sm ${
                  v9 ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
                }`}
                style={{ transitionDelay: `${i * 100}ms` }}
              >
                <span className="shrink-0 rounded-lg bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700">{n.date}</span>
                <span className="text-sm font-medium text-gray-800">{n.title}</span>
                <span className="ml-auto shrink-0 text-xs text-emerald-600">了解更多 →</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ MILESTONES ═══ */}
      <section id="milestones" ref={s5} className="bg-white py-20">
        <div className="mx-auto max-w-3xl px-6">
          <div className="mb-14 text-center">
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">关键节点</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">项目里程碑</h2>
          </div>

          <div className="relative">
            <div className="absolute left-6 top-0 h-full w-px bg-gray-200 md:left-1/2 md:-translate-x-px" />
            {MILESTONES.map((m, i) => (
              <div
                key={`${m.year}-${m.title}`}
                className={`relative mb-12 last:mb-0 md:grid md:grid-cols-2 md:gap-12 ${
                  i % 2 === 0
                    ? ""
                    : ""
                } ${v5 ? "opacity-100" : "opacity-0"} transition-all duration-700`}
                style={{ transitionDelay: `${i * 150}ms` }}
              >
                {/* dot */}
                <div className="absolute left-6 top-1.5 h-3.5 w-3.5 rounded-full border-3 border-emerald-500 bg-white md:left-1/2 md:-translate-x-1/2" />

                <div className={`ml-14 md:ml-0 ${i % 2 === 0 ? "md:col-start-1 md:pr-12 md:text-right" : "md:col-start-2 md:pl-12"}`}>
                  <span className="inline-block rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-bold text-emerald-700">
                    {m.year}
                  </span>
                  <h3 className="mt-2.5 text-lg font-bold text-gray-900">{m.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-gray-500">{m.desc}</p>
                </div>
                {/* spacer for grid */}
                <div className="hidden md:block" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ PLATFORM ═══ */}
      <section id="platform" ref={s6} className="bg-gray-50 py-20">
        <div className="mx-auto max-w-5xl px-6">
          <div className="mb-10 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50">
              <PlatformIcon className="h-8 w-8" />
            </div>
            <p className="text-xs font-bold tracking-[0.2em] text-emerald-600 uppercase">智慧平台</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">
              Tera Planet · 碳汭星云
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-gray-500">
              港华与腾讯云联合打造的智慧能源生态平台，基于物联网能力汇集光伏、储能、充电等监测运行数据，
              实现数据可视化，帮助工商业客户和工业园区对能源数据智能化管理、分析与优化。
            </p>
          </div>

          <div className={`mx-auto max-w-md ${v6 ? "opacity-100" : "opacity-0"} transition-all duration-700`}>
            <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <div className="mb-4 text-xs font-semibold tracking-wider text-gray-400 uppercase">战略合作伙伴</div>
              <div className="flex flex-wrap gap-2">
                {PARTNERS.map((p) => (
                  <span key={p} className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-600">
                    {p}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-800 py-16 text-white">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="mb-3 text-2xl font-extrabold md:text-3xl">体验港华智慧能源交易平台</h2>
          <p className="mb-8 text-emerald-100/70">基于真实能源指数数据，每 5 分钟一个交易周期，虚拟积分仅供娱乐体验</p>
          <div className="flex flex-wrap justify-center gap-4">
            <a href="/signal" className="rounded-lg bg-white px-7 py-3 text-sm font-bold text-emerald-900 shadow-lg transition hover:bg-emerald-50">
              进入交易大厅
            </a>
            <a href="/register" className="rounded-lg border border-white/25 px-7 py-3 text-sm font-semibold text-white transition hover:bg-white/10">
              注册体验账号
            </a>
          </div>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="bg-gray-950 py-12 text-gray-400">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <img src="/logo/towngas-logo.png" alt="港华能源" className="h-8 w-8" />
                <div>
                  <div className="text-sm font-bold text-white">港华能源</div>
                  <div className="text-[10px] text-gray-500">Towngas Energy · 港华智慧能源可再生能源业务品牌</div>
                </div>
              </div>
              <p className="mt-4 max-w-xs text-xs leading-relaxed text-gray-500">
                香港中华煤气集团核心成员，港交所：1083.HK。
                总部位于香港北角渣华道363号23楼。
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 text-xs md:grid-cols-3">
              <div>
                <div className="mb-3 font-semibold text-gray-300">业务</div>
                <ul className="space-y-2">
                  <li><a href="#business" className="hover:text-emerald-400">分布式光伏</a></li>
                  <li><a href="#business" className="hover:text-emerald-400">储能系统</a></li>
                  <li><a href="#business" className="hover:text-emerald-400">充换电网络</a></li>
                  <li><a href="#business" className="hover:text-emerald-400">多能联供</a></li>
                </ul>
              </div>
              <div>
                <div className="mb-3 font-semibold text-gray-300">平台</div>
                <ul className="space-y-2">
                  <li><a href="#platform" className="hover:text-emerald-400">碳汭星云</a></li>
                  <li><a href="/signal" className="hover:text-emerald-400">交易大厅</a></li>
                  <li><a href="/leaderboard" className="hover:text-emerald-400">节能减排榜</a></li>
                  <li><a href="/history" className="hover:text-emerald-400">交易记录</a></li>
                </ul>
              </div>
              <div>
                <div className="mb-3 font-semibold text-gray-300">关于</div>
                <ul className="space-y-2">
                  <li><a href="#about" className="hover:text-emerald-400">关于我们</a></li>
                  <li><a href="#milestones" className="hover:text-emerald-400">项目里程碑</a></li>
                  <li><a href="/faq" className="hover:text-emerald-400">常见问题</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-800 pt-6 text-center text-[11px] text-gray-600">
            虚拟积分，仅供体验 · 不可兑换 · 不可提现 · 无真钱价值
            <span className="mx-2">|</span>
            towngasenergy.com
            <span className="mx-2">|</span>
            © 2026 港华智慧能源有限公司
          </div>
        </div>
      </footer>

    </div>
  );
}
