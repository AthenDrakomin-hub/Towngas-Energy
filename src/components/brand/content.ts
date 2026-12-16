/**
 * 港華能源品牌頁文案與數據。
 * 全部為繁體（香港用字），品牌與業務口徑取自港華能源官網（towngasenergy.com）。
 */

import type { CurveKey } from "./energy";

export const BRAND = {
  name: "港華能源",
  en: "Towngas Energy",
  ticker: "01083.HK",
  /** 官網：香港中華煤氣集團核心成員、港華智慧能源（01083.HK）可再生能源業務品牌 */
  group: "香港中華煤氣集團核心成員",
  positioning: "全球領先的「氣派」能源互聯網聚合服務商",
  legalName: "港華能源投資有限公司",
  tagline: "綜能化 · 去碳化 · 數智化",
  slogan: "全面打造零碳智慧工業園區與低碳工廠",
  since: "港華智慧能源（01083.HK）可再生能源業務品牌",
} as const;

export const NAV = [
  { id: "business", label: "業務矩陣" },
  { id: "system", label: "源網荷儲" },
  { id: "cases", label: "落地案例" },
] as const;

/** Hero 三行鎖排：第一行是品牌主張，後兩行是它的尺度遞進 */
export const HERO_LINES = ["零碳先行", "從一座園區開始", "走向每一座城市"] as const;

export const HERO_SUB =
  "分佈式光伏 · 新型儲能 · 充換電 · 多能聯供，疊加能效管理、碳管理、綠電交易與資產托管，以「源網荷儲」一體化與數智化運營，全面打造零碳智慧工業園區與低碳工廠。";

export const HERO_CTA = "進入運營平台";

export type Slide = {
  id: string;
  src: string;
  alt: string;
  caption: string;
  position?: string;
};

export const SLIDES: Slide[] = [
  {
    id: "pv",
    src: "/brand/projects/pv-rooftop-sun.jpg",
    alt: "廠房屋頂的分佈式光伏組件在陽光下反光，遠處是工業裝置的輪廓",
    caption: "場景示意 · 廠房屋頂分佈式光伏",
    position: "center 55%",
  },
  {
    id: "park",
    src: "/brand/projects/park-industrial-dusk.jpg",
    alt: "零碳智慧工業園區鳥瞰，廠房成排鋪開，屋頂接著最後一線夕陽",
    caption: "場景示意 · 零碳智慧工業園區",
    position: "center 55%",
  },
  {
    id: "bess",
    src: "/brand/projects/storage-cabinets.jpg",
    alt: "新型儲能櫃成列排布，運行指示燈亮起",
    caption: "場景示意 · 新型儲能電站",
    position: "center 55%",
  },
  {
    id: "grid",
    src: "/brand/projects/grid-tower-dusk.jpg",
    alt: "黃昏時的輸電鐵塔與導線，遠處城市燈火亮起",
    caption: "場景示意 · 源網荷儲協同",
    position: "center 50%",
  },
];
export type Stat = { value: string; unit: string; label: string };

export const STATS: Stat[] = [
  { value: "24", unit: "省", label: "自治區 · 直轄市業務佈局" },
  { value: "3,500+", unit: "個", label: "智慧能源項目" },
  { value: "128", unit: "個", label: "零碳智慧工業園區" },
  { value: "100.5", unit: "MWh", label: "馬鞍山用戶側儲能 · 安徽最大單體" },
];

export type Card = {
  id: string;
  tag: string;
  title: string;
  desc: string;
  short: string;
  kpis: { v: string; l: string }[];
  note: string;
  curve: CurveKey;
  image?: string;
  alt?: string;
  panel?: boolean;
};

export const CARDS: Card[] = [
  {
    id: "park",
    tag: "零碳智慧工業園區",
    title: "以園區為核心場景，做系統性零碳重構",
    desc: "港華能源已在全國落實發展 128 個零碳智慧工業園區項目，以「源網荷儲」一體化與能源管理數智化升級，協同打造低碳工廠。",
    short: "128 個零碳智慧工業園區",
    kpis: [
      { v: "128 個", l: "零碳智慧工業園區" },
      { v: "3,500+", l: "智慧能源項目" },
    ],
    note: "規劃 → 投資 → 建設 → 運營，全生命周期賦能園區低碳轉型",
    curve: "load",
    image: "/brand/projects/park-aerial-pv.jpg",
    alt: "零碳智慧工業園區的光伏陣列航拍，廠房沿場地邊緣排布",
  },
  {
    id: "pv",
    tag: "分佈式光伏",
    title: "從屋頂到園區，把陽光變成綠電資產",
    desc: "提供「設計 — 投資 — 採購 — 建設 — 運維」全鏈條工業光伏解決方案，助力企業提高綠電自給率、降低用能成本。",
    short: "全鏈條工業光伏解決方案",
    kpis: [
      { v: "24 省", l: "業務佈局" },
      { v: "全鏈條", l: "設計 · 投資 · 建設 · 運維" },
    ],
    note: "自發自用 · 餘電上網 · 綠電直供產線",
    curve: "pv",
    image: "/brand/projects/rooftop-pv-glare.jpg",
    alt: "工業廠房屋頂滿鋪光伏組件，陽光在組件表面反光",
  },
  {
    id: "bess",
    tag: "新型儲能",
    title: "把富餘的電力，存進時間的容器",
    desc: "以「能源+科技+金融」模式投資、建設、運營新型儲能，提供投資諮詢、自主建設與 AI 運營，打造全生命周期資產增值閉環。",
    short: "投資 · 建設 · AI 運營",
    kpis: [
      { v: "100.5 MWh", l: "馬鞍山用戶側儲能" },
      { v: "安徽最大", l: "工商業儲能項目" },
    ],
    note: "低谷補電 · 尖峰放電 · 需求響應 · 資產金融化退出",
    curve: "soc",
    image: "/brand/projects/storage-cells.jpg",
    alt: "儲能電池簇特寫，白色電芯成列排布",
  },
  {
    id: "vpp",
    tag: "虛擬電廠",
    title: "一座看不見的電廠，正在城市裡聚合",
    desc: "聚合分佈式光伏、儲能、充換電與可調負荷，提供代理交易、需求響應與源荷互動，為電力用戶與電網創造雙向價值。",
    short: "代理交易 · 需求響應 · 源荷互動",
    kpis: [
      { v: "廣東深圳", l: "福田區委大院虛擬電廠" },
      { v: "APEC", l: "能源智慧最佳實踐銀獎" },
    ],
    note: "聚合 → 申報 → 出清 → 結算，一整套市場動作",
    curve: "grid",
    image: "/brand/projects/grid-tower-dusk.jpg",
    alt: "黃昏時的輸電鐵塔與導線，遠處城市燈火亮起",
  },
  {
    id: "carbon",
    tag: "碳管理 · 綠電交易",
    title: "讓每一噸碳，都有跡可循",
    desc: "從碳盤查、碳報告到碳信用交易及開發、碳中和認證，並結合綠電與綠證交易，構建「諮詢+交易+金融」一站式碳資產服務。",
    short: "碳盤查 → 碳信用 → 碳中和認證",
    kpis: [
      { v: "一站式", l: "碳資產管理服務" },
      { v: "全品類", l: "碳信用 · 綠電 · 綠證" },
    ],
    note: "排放算得清 · 減排看得見 · 交易接得上",
    curve: "co2",
    image: "/images/our-business.jpg",
    alt: "現場運維人員在園區能源站巡檢",
  },
  {
    id: "platform",
    tag: "碳汭星雲 · 智慧平台",
    title: "能源系統的「大腦」，在雲端運轉",
    desc: "依託「碳汭星雲」平台與智慧能源生態平台，實現「源網荷儲」協同、負荷與電價預測、智能調度與 AI 智慧運維，讓每座電站成為優質資產。",
    short: "碳汭星雲 · 源網荷儲協同",
    kpis: [
      { v: "AI 調度", l: "負荷 / 電價 / 價差預測" },
      { v: "智慧運維", l: "無人機 · 機器狗 · 故障 1h 響應" },
    ],
    note: "預測 → 排產 → 調度 → 運維，全生命周期數智化閉環",
    curve: "grid",
    panel: true,
  },
];

export type CasePanel = {
  city: string;
  title: string;
  text: string;
  kpi: string;
  src: string;
  alt: string;
  position?: string;
};

export const CASES: CasePanel[] = [
  {
    city: "深圳",
    title: "城市級智能微網 · 虛擬電廠",
    text: "以智能微網與虛擬電廠實踐，聚合分佈式光伏、儲能、充換電與可調負荷，服務城市級電力調節與需求響應。",
    kpi: "福田區委大院虛擬電廠 · APEC ESCI 銀獎",
    src: "/brand/projects/dispatch-room.jpg",
    alt: "園區能源調度中心的調度大屏與操作台",
    position: "center 52%",
  },
  {
    city: "馬鞍山",
    title: "用戶側儲能",
    text: "100.5 MWh 用戶側儲能電站落地，安徽省內最大單體：谷時存、峰時放，結合「光儲售+虛擬電廠」一體化示範。",
    kpi: "100.5 MWh · 2025 年建成",
    src: "/brand/projects/storage-cabinets.jpg",
    alt: "儲能櫃成列排布，運行指示燈亮起",
    position: "center 50%",
  },
  {
    city: "銅陵",
    title: "源網荷儲一體化",
    text: "與奇瑞得壹能源、樅陽縣共建銅陵得壹源網荷儲一體化項目，以荷定源，配套風電、光伏及儲能設施，提升綠電消納比例。",
    kpi: "2026 年簽約 · 零碳製造新標杆",
    src: "/brand/projects/park-aerial-pv.jpg",
    alt: "零碳智慧工業園區的光伏陣列航拍，廠房沿場地邊緣排布",
    position: "center 46%",
  },
];

export const CONTACT = {
  /** 零碳業務查詢（港華能源投資有限公司公開招商郵箱） */
  email: "tcei.market@towngas.com.cn",
  address: "香港北角渣華道 363 號 23 樓",
  ctaTitle: "零碳先行，從一座園區開始",
  ctaText:
    "把零碳智慧工業園區的方法複製到你的廠區：先算清用能結構，再談光儲充與多能聯供的投資、建設與運營。",
  ctaPrimary: "聯絡我們",
  ctaSecondary: "進入零碳園區平台",
  ctaMailSubject: "零碳業務查詢 · 來自港華能源官網",
  ctaMailBody:
    "我們想了解零碳智慧工業園區的可行路徑，請與我聯絡。%0D%0A%0D%0A園區名稱：%0D%0A所在城市：%0D%0A屋頂 / 場地面積：%0D%0A年用電量：%0D%0A用能需求（電 / 熱 / 冷 / 充換電）：%0D%0A",
};

export const LAB = {
  title: "源網荷儲，在同一條曲線上",
  intro:
    "拖到任意一個時刻：分佈式光伏出力、園區負荷（含充換電）、新型儲能荷電狀態與電網交換量同時給出。這條曲線不是示意圖，它由下面的裝機與負荷模型算出。",
  legend: [
    { key: "pv", label: "光伏出力", unit: "MW" },
    { key: "load", label: "園區負荷", unit: "MW" },
    { key: "batt", label: "儲能充放", unit: "MW" },
    { key: "grid", label: "電網交換", unit: "MW" },
  ],
  assumptions:
    "模型口徑：基於典型零碳智慧工業園區，光伏裝機 3.2 MW、儲能 8 MWh / 1.5 MW、園區日峰負荷約 2.6 MW；分時電價取園區側示意值。",
};
