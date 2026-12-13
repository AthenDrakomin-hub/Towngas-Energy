"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/components/Shell";
import {
  SolarIcon, BatteryIcon, ChargeIcon, MultiEnergyIcon,
  EfficiencyIcon, CarbonIcon, GasIcon, GlobeIcon,
  PeopleIcon, ShieldIcon, PlatformIcon,
} from "@/components/Icons";

/* ─── data ─── */

const HERO_STATS = [
  { value: "3500+", label: "全国智慧能源项目" },
  { value: "128", label: "零碳智慧工业园区" },
  { value: "2.8GW", label: "分布式光伏并网" },
  { value: "1,760万", label: "城市燃气客户" },
];

const ABOUT_STATS = [
  { value: "163", label: "中华煤气历史（年）" },
  { value: "322", label: "内地燃气项目" },
  { value: "4400万", label: "燃气客户总数" },
  { value: "13万km", label: "供气管网总长度" },
];

const SEVEN_SERVICES = [
  { name: "港华绿电", tag: "绿电交易", desc: "绿电与绿证交易服务，助力企业实现 100% 绿电使用目标。" },
  { name: "港华碳资产", tag: "碳资产管理", desc: "碳资产开发、管理与碳交易，提供 ESG 咨询与碳信用服务。" },
  { name: "港华数能", tag: "零碳科技", desc: "零碳科技与数字化能源管理，智慧运维平台驱动园区减碳。" },
  { name: "港华储能", tag: "园区储能", desc: "用户侧储能电站建设与运营，马鞍山 100.5MWh 为安徽省最大。" },
  { name: "港华综能", tag: "虚拟电厂", desc: "虚拟电厂与综合能源服务，多能互补一站式方案，深圳·上海率先突破。" },
  { name: "港华建能", tag: "工程管理", desc: "分布式光伏与能源基础设施的投资、建设、运营一体化。" },
  { name: "港华能科", tag: "智慧运维", desc: "AIoT 智慧运维，Tera Planet 碳汭星云平台数据汇接与智能调控。" },
];

const GAS = {
  projects: "190+",
  customers: "1,760万",
  sales2024: "172亿m³",
  sales2025: "173亿m³",
  gasPlus: ["轻资产能源服务", "医院 / 学校 / 政府机关", "清洁取暖", "新能源产业用气"],
};

const ESG_ACHIEVEMENTS = [
  { value: "4", label: "可持续发展挂钩金融产品" },
  { value: "6", label: "国际 ESG 评级" },
  { value: "8.12亿", label: "第三期类 REITs 规模" },
  { value: "4连发", label: "类 REITs 发行纪录" },
];

const RATING_AGENCIES = [
  { agency: "穆迪", rating: "Baa1", outlook: "稳定" },
  { agency: "标准普尔", rating: "BBB+", outlook: "稳定" },
  { agency: "中诚信国际", rating: "AAA", outlook: "稳定" },
];

const NEWS = [
  { date: "2026年08月17日", title: "燃气利润稳健增长 可再生能源积极应对行业挑战" },
  { date: "2026年03月18日", title: "逆市攻坚展韧性 业务保持稳健" },
  { date: "2025年11月11日", title: "港华智慧能源发行第三期「类REIT」 规模达8.12亿人民币" },
];

const MILESTONES = [
  { year: "1994", title: "进入内地市场", desc: "开始投资城市燃气、水务及环境项目，建立庞大的客户资源及业务网络。" },
  { year: "2001", title: "港交所上市", desc: "4月20日于港交所主板上市，股份代号 01083，开启资本市场融资通道。" },
  { year: "2016", title: "港华能源品牌成立", desc: "成立可再生能源业务品牌，定位能源互联网聚合服务商，开启「气+能」双主业。" },
  { year: "2023", title: "福田虚拟电厂投运", desc: "联合福新双碳公司建设深圳市首座公共机构虚拟电厂——福田区委大院项目正式投入运营。" },
  { year: "2025", title: "马鞍山储能电站 + 光伏 2.8GW", desc: "安徽省最大用户侧储能电站（100.5MWh）投运；分布式光伏累计并网 2.8GW，发电量 24.8 亿度。" },
  { year: "2026", title: "深交所首单港资 REITs", desc: "成功发行市场首单港资公司机构间 REITs，全市场首单工商业分布式光伏及储能类 REITs。" },
];

/* ─── hooks ─── */
function useInView(ref: React.RefObject<HTMLDivElement | null>, threshold = 0.12) {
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

function useCountUp(target: number, active: boolean, duration = 1600) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf: number;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * ease));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, target, duration]);
  return val;
}

/* ─── animated stat ─── */
function StatCounter({ value, label, active, color = "emerald" }: {
  value: string; label: string; active: boolean; color?: string;
}) {
  const numMatch = value.match(/^([\d.]+)/);
  const num = numMatch ? parseFloat(numMatch[1]) : 0;
  const suffix = numMatch ? value.replace(numMatch[1], "") : value;
  const display = useCountUp(num, active);
  const c = color === "amber" ? "text-amber-600" : "text-emerald-600";
  return (
    <div className={`rounded-2xl border border-gray-100 bg-gray-50 p-5 text-center transition-all duration-700 ${active ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}>
      <div className={`text-2xl font-extrabold md:text-3xl ${c}`}>
        {display > 0 ? display.toLocaleString() + suffix : value}
      </div>
      <div className="mt-1 text-[11px] font-medium text-gray-500">{label}</div>
    </div>
  );
}

/* ─── main component ─── */
export function HomeSite() {
  // 首页顶栏也要认会话：否则登录后回到首页仍显示「登录系统」，用户会以为没登上
  const { data: session } = useSession();
  const me = session?.data ?? null;
  const staffRole = me ? ["super", "admin", "ops", "finance"].includes(me.role) : false;
  /**
   * 規則限制：hook 不能寫在循環 / 回調裡。
   * 改成一個 ref 陣列 + 一個 IntersectionObserver，統一收集可見狀態。
   */
  const refs = useRef<(HTMLElement | null)[]>([]);
  const [vis, setVis] = useState<boolean[]>(() => Array(12).fill(false));
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        setVis((prev) => {
          let changed = false;
          const next = [...prev];
          for (const entry of entries) {
            const index = Number((entry.target as HTMLElement).dataset.sectionIndex);
            if (Number.isFinite(index) && entry.isIntersecting && !next[index]) {
              next[index] = true;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      },
      { threshold: 0.12 },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [heroBg, setHeroBg] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setHeroBg(true), 100);
    return () => clearTimeout(t);
  }, []);

  const navItems = [
    { id: "about", label: "关于我们" },
    { id: "business", label: "公司业务" },
    { id: "gas", label: "城市燃气" },
    { id: "esg", label: "ESG" },
    { id: "news", label: "新闻中心" },
    { id: "investor", label: "投资者关系" },
  ];

  return (
    <div className="min-h-screen bg-white text-gray-900">

      {/* ═══ TOP BAR ═══ */}
      <div className="bg-gray-900 py-2 text-center text-[11px] text-gray-400">
        香港北角渣华道 363 号 23 楼 · 电话 (852) 2963 3298 · 传真 (852) 2561 6618
      </div>

      {/* ═══ NAV ═══ */}
      <nav className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
          <a href="/" className="flex items-center gap-3">
            <img src="/images/logo-official.png" alt="港华智慧能源" className="h-9 w-auto" />
            <div>
              <div className="text-base font-bold leading-tight text-gray-900">港华智慧能源</div>
              <div className="text-[10px] tracking-wide text-gray-400">Towngas Smart Energy · 01083.HK</div>
            </div>
          </a>
          <div className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <a key={item.id} href={`#${item.id}`} className="rounded px-3.5 py-2 text-sm font-medium text-gray-600 transition hover:bg-emerald-50 hover:text-emerald-700">
                {item.label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setMenuOpen(!menuOpen)} className="flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 lg:hidden" aria-label="菜单">
              <div className="relative h-4 w-4">
                <span className={`absolute left-0 top-0 h-0.5 w-4 rounded bg-gray-600 transition-all ${menuOpen ? "translate-y-1.5 rotate-45" : ""}`} />
                <span className={`absolute left-0 top-1.5 h-0.5 w-4 rounded bg-gray-600 transition-all ${menuOpen ? "opacity-0" : ""}`} />
                <span className={`absolute left-0 top-3 h-0.5 w-4 rounded bg-gray-600 transition-all ${menuOpen ? "-translate-y-1 -rotate-45" : ""}`} />
              </div>
            </button>
            {me ? (
              <a
                href={staffRole ? "/admin" : "/signal"}
                className="hidden items-center gap-2 rounded-md bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 sm:flex"
              >
                {staffRole ? "管理后台" : "进入交易大厅"}
                <span className="text-xs font-normal text-emerald-100">· {me.nickname}</span>
              </a>
            ) : (
              <a
                href="/login"
                className="hidden rounded-md bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 sm:block"
              >
                登录 / 注册
              </a>
            )}
          </div>
        </div>
        {menuOpen && (
          <div className="border-t border-gray-100 bg-white px-4 py-4 lg:hidden">
            {navItems.map((item) => (
              <a key={item.id} href={`#${item.id}`} onClick={() => setMenuOpen(false)} className="block py-2.5 text-sm font-medium text-gray-700">
                {item.label}
              </a>
            ))}
          </div>
        )}
      </nav>

      {/* ═══ HERO ═══ */}
      <section ref={(el) => { refs.current[0] = el; if (el) el.dataset.sectionIndex = "0"; }} className="relative overflow-hidden">
        <div
          className={`absolute inset-0 bg-cover bg-center transition-all duration-[2000ms] ease-out ${heroBg ? "scale-100" : "scale-110"}`}
          style={{ backgroundImage: "url('/hero/blueflame.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-900/90 via-emerald-950/70 to-transparent" />

        <div className="relative mx-auto max-w-6xl px-6 py-28 md:py-40">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1.5 text-[11px] font-semibold tracking-widest text-emerald-300 backdrop-blur-sm">
              绿色智慧能源 · 领先企业
            </span>
            <span className="text-xs text-emerald-400/50">港交所：01083</span>
          </div>

          <h1 className="mb-6 text-4xl font-extrabold leading-[1.15] text-white md:text-5xl lg:text-6xl">
            致力发展成为<br />
            <span className="bg-gradient-to-r from-emerald-300 to-teal-200 bg-clip-text text-transparent">绿色智慧能源</span>
            <br />
            之领先企业
          </h1>

          <p className="mb-2 max-w-2xl text-lg leading-relaxed text-emerald-100/80">
            创造可持续的绿色能源世界
          </p>
          <p className="mb-10 max-w-2xl text-sm leading-relaxed text-emerald-100/50">
            为客户供应安全、可靠、洁净的智慧能源，提供优质服务，履行社会责任，
            确保业务持续增长，提高股东投资回报，为地球、社会和持份者带来长远利益。
          </p>

          <div className="mb-14 flex flex-wrap gap-4">
            <a href="#business" className="rounded-lg bg-white px-7 py-3.5 text-sm font-bold text-slate-900 shadow-xl shadow-black/30 transition hover:-translate-y-0.5 hover:bg-emerald-50">
              探索公司业务
            </a>
            <a href="#investor" className="rounded-lg border border-white/25 px-7 py-3.5 text-sm font-semibold text-white/90 transition hover:bg-white/10">
              投资者关系
            </a>
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {HERO_STATS.map((s, i) => (
              <div key={s.label} className={`rounded-xl border border-white/10 bg-white/5 p-5 text-center backdrop-blur-sm transition-all duration-700 ${heroBg ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`} style={{ transitionDelay: `${i * 150}ms` }}>
                <div className="text-2xl font-extrabold text-emerald-300 md:text-3xl">{s.value}</div>
                <div className="mt-1 text-[10px] font-medium tracking-wide text-emerald-100/50 md:text-xs">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="absolute bottom-0 left-0 h-20 w-full bg-gradient-to-t from-white to-transparent" />
      </section>

      {/* ═══ ABOUT ═══ */}
      <section id="about" ref={(el) => { refs.current[1] = el; if (el) el.dataset.sectionIndex = "1"; }} className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid items-start gap-16 lg:grid-cols-2">
            <div>
              <p className="mb-3 text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">关于我们</p>
              <h2 className="mb-4 text-3xl font-extrabold leading-tight text-gray-900 md:text-4xl">
                引领能源未来
              </h2>
              <p className="mb-8 leading-relaxed text-gray-600">
                港华智慧能源致力为客户提供一站式的清洁能源方案，于内地营运城市管道燃气及建设燃气管网，
                并积极拓展智慧能源系统业务，包括可再生能源发电（如太阳能光伏系统）、数码化能源管理服务及碳管理服务等。
              </p>

              <div className="space-y-5">
                <div>
                  <h3 className="mb-2 text-sm font-bold text-emerald-700">愿景</h3>
                  <p className="leading-relaxed text-gray-600">
                    致力发展成为绿色智慧能源之领先企业，创造可持续的绿色能源世界。
                  </p>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-bold text-emerald-700">使命</h3>
                  <p className="leading-relaxed text-gray-600">
                    为客户供应安全、可靠、洁净的智慧能源，提供优质服务，履行社会责任，
                    确保业务持续增长，提高股东投资回报，为地球、社会和持份者带来长远利益。
                  </p>
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-bold text-emerald-700">核心价值</h3>
                  <div className="flex flex-wrap gap-2">
                    {["领导才能", "多元技能", "安全可靠", "思维革新", "大局视野", "以客为尊", "正向沟通", "团结共赢", "结果导向"].map((v, i) => (
                      <span key={v} className={`rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 transition-all duration-500 ${vis[1] ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`} style={{ transitionDelay: `${i * 50}ms` }}>
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="overflow-hidden rounded-2xl shadow-lg">
                <img src="/images/about-us.jpg" alt="港华智慧能源" className="h-56 w-full object-cover transition-transform duration-700 hover:scale-105" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                {ABOUT_STATS.map((s, i) => (
                  <StatCounter key={s.label} value={s.value} label={s.label} active={vis[1]} />
                ))}
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="text-xs font-semibold tracking-wider text-gray-400 uppercase">公司资料</div>
                <div className="mt-3 space-y-1.5 text-sm text-gray-600">
                  <div>港华智慧能源有限公司 · 能源 / 公用事业</div>
                  <div>注册办事处：开曼群岛 · 总办事处：香港北角渣华道 363 号 23 楼</div>
                  <div>主席：李家杰博士 · 行政总裁：黄维义先生</div>
                  <div>上市日期：2001年4月20日 · 股份代号：01083</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ BUSINESS OVERVIEW ═══ */}
      <section id="business" ref={(el) => { refs.current[2] = el; if (el) el.dataset.sectionIndex = "2"; }} className="bg-gray-50 py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mb-14 text-center">
            <p className="text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">公司业务</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">业务总览</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-gray-500">
              集团为客户打造综合能源解决方案。业务涵盖城市燃气和可再生能源两大板块，
              以「综能化、去碳化、数智化」为三大战略方向。
            </p>
          </div>

          <div className="mb-14 grid gap-6 md:grid-cols-2">
            <div className={`group overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm transition-all duration-700 ${vis[2] ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"}`}>
              <div className="h-48 overflow-hidden">
                <img src="/images/our-business.jpg" alt="可再生能源业务" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
              </div>
              <div className="p-8">
                <h3 className="mb-3 text-xl font-bold text-gray-900">可再生能源业务</h3>
                <p className="text-sm leading-relaxed text-gray-500">
                  分布式光伏累计并网 2.8GW，发电量 24.8 亿度；覆盖 25 个省级地区，服务 3,000+ 工业客户，
                  落实 128 个零碳智慧工业园区。推进「能源即服务」（EaaS）项目，提供「光伏+储能+售电」一站式管理。
                </p>
              </div>
            </div>
            <div className={`group overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-sm transition-all duration-700 ${vis[2] ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"}`} style={{ transitionDelay: "200ms" }}>
              <div className="h-48 overflow-hidden">
                <img src="/hero/forest-tree.png" alt="城市燃气业务" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
              </div>
              <div className="p-8">
                <h3 className="mb-3 text-xl font-bold text-gray-900">城市燃气业务</h3>
                <p className="text-sm leading-relaxed text-gray-500">
                  190+ 城市燃气项目，服务客户逾 1,760 万户。2025 年整体燃气销售量逾 173 亿立方米，
                  综合购销价差 0.58 元/立方米。推展「燃气+」综合能源服务，提供一站式低碳、高效、轻资产解决方案。
                </p>
              </div>
            </div>
          </div>

          <div className="mb-6 text-center">
            <h3 className="text-xl font-bold text-gray-900">七大服务范畴</h3>
            <p className="mt-2 text-sm text-gray-500">七项业务各具特色并协同工作，提供个性化及一站式的零碳服务</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SEVEN_SERVICES.map((s, i) => (
              <div key={s.name} className={`group rounded-xl border border-gray-100 bg-white p-5 transition-all duration-500 hover:-translate-y-1 hover:shadow-lg ${vis[2] ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`} style={{ transitionDelay: `${i * 80}ms` }}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="text-sm font-bold text-emerald-700">{s.name}</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-600">{s.tag}</span>
                </div>
                <p className="text-xs leading-relaxed text-gray-500">{s.desc}</p>
              </div>
            ))}
            <div className={`flex items-center justify-center rounded-xl border border-dashed border-gray-200 p-5 ${vis[2] ? "opacity-100" : "opacity-0"}`} style={{ transitionDelay: "560ms" }}>
              <span className="text-xs text-gray-400">更多业务板块持续拓展中</span>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ CITY GAS DETAIL ═══ */}
      <section id="gas" ref={(el) => { refs.current[3] = el; if (el) el.dataset.sectionIndex = "3"; }} className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50">
                <GasIcon className="h-8 w-8" />
              </div>
              <p className="mb-2 text-xs font-bold tracking-[0.2em] text-amber-600 uppercase">城市燃气</p>
              <h2 className="mb-6 text-3xl font-extrabold leading-tight text-gray-900">
                百年服务基因<br />城市燃气基石
              </h2>
              <p className="mb-4 leading-relaxed text-gray-600">
                自 1994 年起，集团在中国内地建立了庞大的客户资源及业务网络，基础稳健。
                天然气作为最洁净的化石能源之一，在「3060 双碳目标」下持续发挥重要角色，
                且易于结合其他洁净能源综合使用。
              </p>
              <p className="mb-6 leading-relaxed text-gray-600">
                集团大力推展「燃气+」综合能源服务，提供一站式低碳、高效的轻资产能源服务解决方案。
                为内地公共机构提供专业综合能源解决方案，目标客户包括医院、学校、政府机关、商业综合体等。
                在北方地区大力推广清洁取暖应用，特别是集中供暖需求。
              </p>
              <div className="mb-4 rounded-xl border border-amber-100 bg-amber-50 p-5">
                <div className="mb-2 text-xs font-bold text-amber-700">优化气源供应链</div>
                <p className="text-xs leading-relaxed text-amber-800/80">
                  多气源策略，自主采购进口液化天然气；江苏金坛地下盐穴储气库近 4 亿 m³，
                  四川威远应急调峰基地年售气 2 亿 m³，河北曹妃甸接收站加强调峰能力。
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                { value: GAS.projects, label: "城市燃气项目" },
                { value: GAS.customers, label: "服务客户（户）" },
                { value: GAS.sales2025, label: "2025年燃气销售量" },
                { value: "0.58元/m³", label: "综合购销价差" },
              ].map((s, i) => (
                <div key={s.label} className={`rounded-2xl border border-amber-100 bg-amber-50 p-5 text-center transition-all duration-700 ${vis[3] ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`} style={{ transitionDelay: `${i * 120}ms` }}>
                  <div className="text-2xl font-extrabold text-amber-600 md:text-3xl">{s.value}</div>
                  <div className="mt-1 text-[10px] font-medium text-amber-700/70">{s.label}</div>
                </div>
              ))}
              <div className="col-span-2 rounded-2xl border border-amber-100 bg-amber-50 p-5">
                <div className="mb-2 text-xs font-bold text-amber-700">「燃气+」综合能源服务</div>
                <div className="flex flex-wrap gap-2">
                  {GAS.gasPlus.map((t) => (
                    <span key={t} className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-medium text-amber-800">{t}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ ESG ═══ */}
      <section id="esg" ref={(el) => { refs.current[4] = el; if (el) el.dataset.sectionIndex = "4"; }} className="relative overflow-hidden bg-gray-50 py-24">
        <div className="absolute inset-0 bg-cover bg-center opacity-[0.06]" style={{ backgroundImage: "url('/sections/esg-bg.png')" }} />
        <div className="relative mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mb-14 text-center">
            <p className="text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">环境 · 社会及管治</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">ESG 可持续发展</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-gray-500">
              我们一向重视环境、社会及管治（ESG）议题，为可持续发展的未来作出重大贡献。
            </p>
          </div>

          <div className="mb-10 grid gap-6 md:grid-cols-3">
            {[
              { icon: <GlobeIcon className="h-8 w-8" />, title: "环境", desc: "双碳战略落地，分布式光伏+储能+绿电交易，助力客户实现 100% 绿电使用目标。2025 年光伏发电量 24.8 亿度（同比+36%）。" },
              { icon: <PeopleIcon className="h-8 w-8" />, title: "社会", desc: `服务逾 ${GAS.customers} 居民及工商业客户，城市燃气+综合能源双轮驱动，保障区域能源安全。` },
              { icon: <ShieldIcon className="h-8 w-8" />, title: "管治", desc: "ESG 委员会、企业管治、可持续发展成就、绿色和可持续金融，四大支柱构建负责任企业。" },
            ].map((e, i) => (
              <div key={e.title} className={`rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm transition-all duration-700 hover:-translate-y-1 hover:shadow-md ${vis[4] ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`} style={{ transitionDelay: `${i * 150}ms` }}>
                <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">{e.icon}</div>
                <h3 className="mb-3 text-lg font-bold text-gray-900">{e.title}</h3>
                <p className="text-sm leading-relaxed text-gray-500">{e.desc}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className={`rounded-2xl border border-emerald-100 bg-emerald-50 p-7 transition-all duration-700 ${vis[4] ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`} style={{ transitionDelay: "300ms" }}>
              <div className="mb-4 text-xs font-bold text-emerald-700">成就综览</div>
              <div className="grid grid-cols-2 gap-4">
                {ESG_ACHIEVEMENTS.map((a) => (
                  <div key={a.label} className="text-center">
                    <div className="text-2xl font-extrabold text-emerald-600">{a.value}</div>
                    <div className="mt-1 text-[11px] text-gray-500">{a.label}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className={`rounded-2xl border border-gray-100 bg-white p-7 transition-all duration-700 ${vis[4] ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`} style={{ transitionDelay: "400ms" }}>
              <div className="mb-4 text-xs font-bold text-gray-400">信用与 ESG 评级</div>
              <div className="space-y-3">
                {RATING_AGENCIES.map((r) => (
                  <div key={r.agency} className="flex items-center justify-between border-b border-gray-50 pb-2 last:border-0">
                    <span className="text-sm text-gray-600">{r.agency}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-lg font-bold text-emerald-600">{r.rating}</span>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-500">{r.outlook}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ NEWS ═══ */}
      <section id="news" ref={(el) => { refs.current[5] = el; if (el) el.dataset.sectionIndex = "5"; }} className="bg-white py-24">
        <div className="mx-auto max-w-4xl px-6">
          <div className="mb-12 text-center">
            <p className="text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">新闻中心</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">焦点资讯</h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            {NEWS.map((n, i) => (
              <div key={n.title} className={`group rounded-xl border border-gray-100 bg-gray-50 p-6 transition-all duration-500 hover:bg-white hover:shadow-lg ${vis[5] ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`} style={{ transitionDelay: `${i * 150}ms` }}>
                <span className="mb-3 inline-block rounded-lg bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-700">{n.date}</span>
                <h4 className="mb-2 text-sm font-bold leading-snug text-gray-900 group-hover:text-emerald-700">{n.title}</h4>
                <span className="text-xs font-medium text-emerald-600">了解更多 →</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ MILESTONES ═══ */}
      <section id="milestones" ref={(el) => { refs.current[6] = el; if (el) el.dataset.sectionIndex = "6"; }} className="bg-gray-50 py-24">
        <div className="mx-auto max-w-4xl px-6">
          <div className="mb-14 text-center">
            <p className="text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">发展历程</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">关键里程碑</h2>
          </div>
          <div className="relative">
            <div className="absolute left-6 top-0 h-full w-px bg-gray-200 md:left-1/2 md:-translate-x-px" />
            {MILESTONES.map((m, i) => (
              <div key={`${m.year}-${m.title}`} className={`relative mb-10 last:mb-0 md:grid md:grid-cols-2 md:gap-12 ${vis[6] ? "opacity-100" : "opacity-0"} transition-all duration-700`} style={{ transitionDelay: `${i * 150}ms` }}>
                <div className="absolute left-6 top-1.5 h-3.5 w-3.5 rounded-full border-[3px] border-emerald-500 bg-white md:left-1/2 md:-translate-x-1/2" />
                <div className={`ml-14 md:ml-0 ${i % 2 === 0 ? "md:col-start-1 md:pr-12 md:text-right" : "md:col-start-2 md:pl-12"}`}>
                  <span className="inline-block rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-bold text-emerald-700">{m.year}</span>
                  <h3 className="mt-2.5 text-lg font-bold text-gray-900">{m.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-gray-500">{m.desc}</p>
                </div>
                <div className="hidden md:block" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ STOCK TICKER ═══ */}
      <section ref={(el) => { refs.current[7] = el; if (el) el.dataset.sectionIndex = "7"; }} className="border-y border-gray-100 bg-gray-50 py-8">
        <div className="mx-auto max-w-5xl px-6">
          <div className="grid items-center gap-8 md:grid-cols-2">
            <div className={`overflow-hidden rounded-xl shadow-lg ${vis[7] ? "opacity-100" : "opacity-0"} transition-all duration-700`}>
              <img src="/images/stock-1083.jpg" alt="01083.HK 股价" className="w-full" />
            </div>
            <div className={`transition-all duration-700 ${vis[7] ? "translate-x-0 opacity-100" : "translate-x-8 opacity-0"}`} style={{ transitionDelay: "200ms" }}>
              <div className="mb-2 text-xs font-bold tracking-[0.2em] text-gray-400 uppercase">1083 资料一览</div>
              <h3 className="mb-4 text-2xl font-extrabold text-gray-900">01083.HK</h3>
              <p className="mb-4 text-sm text-gray-500">报价延迟最少十五分钟 · 资料：经济通有限公司</p>
              <a href="#investor" className="text-sm font-semibold text-emerald-600 hover:underline">查看投资者关系 →</a>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ PLATFORM ═══ */}
      <section id="platform" ref={(el) => { refs.current[8] = el; if (el) el.dataset.sectionIndex = "8"; }} className="bg-white py-24">
        <div className="mx-auto max-w-5xl px-6 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50">
            <PlatformIcon className="h-9 w-9" />
          </div>
          <p className="text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">智慧能源生态平台</p>
          <h2 className="mt-3 text-3xl font-extrabold text-gray-900 md:text-4xl">Tera Planet · 碳汭星云</h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-gray-500">
            港华与腾讯云联合打造的智慧能源生态平台，基于云计算、物联网、大数据等先进技术，
            汇集光伏、储能、充电等监测运行数据，实现数据可视化与智能化管理。
            帮助工商业客户和工业园区实现「源网荷储」一体化运行和区域能源管理数智化升级。
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {["清华大学", "天合光能", "腾讯云", "微和新能源", "欧达光电"].map((p, i) => (
              <span key={p} className={`rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-medium text-gray-600 transition-all duration-500 ${vis[8] ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`} style={{ transitionDelay: `${i * 80}ms` }}>{p}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ INVESTOR ═══ */}
      <section id="investor" ref={(el) => { refs.current[9] = el; if (el) el.dataset.sectionIndex = "9"; }} className="bg-gray-50 py-20">
        <div className="mx-auto max-w-5xl px-6">
          <div className="mb-10 text-center">
            <p className="text-xs font-bold tracking-[0.25em] text-emerald-600 uppercase">投资者关系</p>
            <h2 className="mt-3 text-3xl font-extrabold text-gray-900">01083.HK</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { title: "股价资料", desc: "报价延迟最少十五分钟 · 资料：经济通有限公司" },
              { title: "公告及通函", desc: "财务报告及简报 · 证券之变动 · 信贷评级" },
              { title: "投资者通讯", desc: "以电子方式发布公司通讯之安排" },
            ].map((c, i) => (
              <div key={c.title} className={`rounded-2xl border border-gray-100 bg-white p-6 text-center transition-all duration-700 hover:shadow-md ${vis[9] ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"}`} style={{ transitionDelay: `${i * 150}ms` }}>
                <h3 className="mb-2 text-base font-bold text-gray-900">{c.title}</h3>
                <p className="text-xs text-gray-500">{c.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section className="bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 py-20 text-white">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="mb-4 text-2xl font-extrabold md:text-3xl">体验港华智慧能源交易平台</h2>
          <p className="mb-8 text-emerald-100/60">基于真实综合能源指数（EEI）数据 · 5 分钟一个研判周期 · 平台内碳积分不可提现</p>
          <div className="flex flex-wrap justify-center gap-4">
            <a href="/signal" className="rounded-lg bg-white px-8 py-3.5 text-sm font-bold text-slate-900 shadow-xl shadow-black/30 transition hover:-translate-y-0.5 hover:bg-emerald-50">
              进入交易大厅
            </a>
            <a href="/register" className="rounded-lg border border-white/25 px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10">
              注册体验账号
            </a>
          </div>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="bg-gray-950 py-14 text-gray-400">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mb-10 flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm">
              <div className="flex items-center gap-3">
                <img src="/images/logo-official.png" alt="港华智慧能源" className="h-9 w-auto" />
                <div>
                  <div className="text-base font-bold text-white">港华智慧能源</div>
                  <div className="text-[11px] text-gray-500">Towngas Smart Energy · 01083.HK</div>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-gray-500">
                香港中华煤气集团核心成员 · 城市燃气 + 可再生能源双主业
                <br />
                香港北角渣华道 363 号 23 楼 · (852) 2963 3298
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 text-xs sm:grid-cols-4">
              <div>
                <div className="mb-3 font-semibold text-gray-300">关于我们</div>
                <ul className="space-y-2">
                  <li><a href="#about" className="hover:text-emerald-400">概览</a></li>
                  <li><a href="#about" className="hover:text-emerald-400">奖项及荣誉</a></li>
                </ul>
              </div>
              <div>
                <div className="mb-3 font-semibold text-gray-300">公司业务</div>
                <ul className="space-y-2">
                  <li><a href="#business" className="hover:text-emerald-400">业务总览</a></li>
                  <li><a href="#business" className="hover:text-emerald-400">可再生能源</a></li>
                  <li><a href="#gas" className="hover:text-emerald-400">城市燃气</a></li>
                </ul>
              </div>
              <div>
                <div className="mb-3 font-semibold text-gray-300">ESG</div>
                <ul className="space-y-2">
                  <li><a href="#esg" className="hover:text-emerald-400">ESG 综览</a></li>
                  <li><a href="#esg" className="hover:text-emerald-400">绿色金融</a></li>
                </ul>
              </div>
              <div>
                <div className="mb-3 font-semibold text-gray-300">平台</div>
                <ul className="space-y-2">
                  <li><a href="/signal" className="hover:text-emerald-400">交易大厅</a></li>
                  <li><a href="/leaderboard" className="hover:text-emerald-400">节能减排榜</a></li>
                  <li><a href="/history" className="hover:text-emerald-400">交易记录</a></li>
                  <li><a href="/world" className="hover:text-emerald-400">全球能源情报</a></li>
                  <li><a href="/faq" className="hover:text-emerald-400">常见问题</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-800 pt-6 text-center text-[11px] text-gray-600">
            © 2026 All Rights Reserved. Towngas Smart Energy Company Limited. · 平台内碳积分不可提现、不可转让、不具货币属性 · 无真钱价值
          </div>
        </div>
      </footer>

    </div>
  );
}



