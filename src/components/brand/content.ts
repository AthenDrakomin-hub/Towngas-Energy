/**
 * 港華智慧能源品牌頁文案與數據。
 * 全部為繁體（香港用字），數字口徑取自官網與公開資料。
 */

import type { CurveKey } from "./energy";

export const BRAND = {
  name: "港華智慧能源",
  en: "Towngas Smart Energy",
  ticker: "01083.HK",
  /** 官網：香港中華煤氣集團成員、港華智慧能源（01083.HK） */
  group: "香港中華煤氣集團成員",
  positioning: "全球領先的智慧能源企業",
  legalName: "港華智慧能源有限公司",
  tagline: "致力發展成為綠色智慧能源之領先企業",
  slogan: "創造可持續的綠色能源世界",
  since: "1994 年進入內地市場",
} as const;

export const NAV = [
  { id: "business", label: "零碳業務" },
  { id: "system", label: "源網荷儲" },
  { id: "cases", label: "落地案例" },
] as const;

/** Hero 三行鎖排：第一行是品牌主張，後兩行是它的尺度遞進 */
export const HERO_LINES = ["零碳", "從一座園區開始", "走向每一座城市"] as const;

export const HERO_SUB =
  "分佈式光伏 · 儲能 · 虛擬電廠 · 碳管理，以「源網荷儲」一體化，為企業與城市提供一站式智慧零碳解決方案。";

export const HERO_CTA = "進入交易大廳";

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
    alt: "廠房屋頂的光伏組件在陽光下反光，遠處是工業裝置的輪廓",
    caption: "場景示意 · 廠房屋頂光伏",
    position: "center 55%",
  },
  {
    id: "park",
    src: "/brand/projects/park-industrial-dusk.jpg",
    alt: "工業園區鳥瞰，廠房成排鋪開，屋頂接著最後一線夕陽",
    caption: "場景示意 · 工業園區鳥瞰",
    position: "center 55%",
  },
  {
    id: "bess",
    src: "/brand/projects/storage-cabinets.jpg",
    alt: "儲能櫃成列排布，運行指示燈亮起",
    caption: "場景示意 · 預製艙儲能",
    position: "center 55%",
  },
  {
    id: "grid",
    src: "/brand/projects/grid-tower-dusk.jpg",
    alt: "黃昏時的輸電鐵塔與導線，遠處城市燈火亮起",
    caption: "場景示意 · 電網側",
    position: "center 50%",
  },
];
export type Stat = { value: string; unit: string; label: string };

export const STATS: Stat[] = [
  { value: "128", unit: "個", label: "零碳智慧工業園區" },
  { value: "2.8", unit: "GW", label: "分佈式光伏併網 · 年發電 24.8 億度" },
  { value: "1,041", unit: "MWh", label: "工商業儲能簽約" },
  { value: "84", unit: "億度", label: "售電與綠電交易" },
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
    tag: "零碳園區",
    title: "讓一座工業園區，重新學會呼吸",
    desc: "128 個零碳智慧工業園區落地實踐，從供能結構到碳管理的系統性重塑。",
    short: "128 個園區的系統性重塑",
    kpis: [
      { v: "128 個", l: "零碳智慧工業園區" },
      { v: "3,500+", l: "全國智慧能源項目" },
    ],
    note: "供能側重構 → 用能側提效 → 碳管理閉環",
    curve: "load",
    image: "/brand/projects/park-aerial-pv.jpg",
    alt: "工業園區的光伏陣列航拍，廠房沿場地邊緣排布",
  },
  {
    id: "pv",
    tag: "分佈式光伏",
    title: "每一寸屋頂，都是一座微型電站",
    desc: "2.8 GW 併網裝機，24.8 億度年發電量，綠電從廠區直接流向產線。",
    short: "2.8 GW 併網裝機",
    kpis: [
      { v: "2.8 GW", l: "併網裝機" },
      { v: "24.8 億度", l: "年發電量" },
    ],
    note: "自發自用 · 餘電上網 · 綠電直供產線",
    curve: "pv",
    image: "/brand/projects/rooftop-pv-glare.jpg",
    alt: "工業廠房屋頂滿鋪光伏組件，陽光在組件表面反光",
  },
  {
    id: "bess",
    tag: "工商業儲能",
    title: "把富餘的電力，存進時間的容器",
    desc: "簽約 1,041 MWh，峰谷調節與需量管理，讓用能成本變得可預測。",
    short: "1,041 MWh 簽約容量",
    kpis: [
      { v: "1,041 MWh", l: "簽約容量" },
      { v: "100.5 MWh", l: "馬鞍山單體項目" },
    ],
    note: "低谷補電 · 晚峰放電 · 需量按日預置",
    curve: "soc",
    image: "/brand/projects/storage-cells.jpg",
    alt: "儲能電池簇特寫，白色電芯成列排布",
  },
  {
    id: "vpp",
    tag: "虛擬電廠",
    title: "一座看不見的電廠，正在城市裡聚合",
    desc: "深圳、上海率先突破，聚合光伏、儲能、充電樁與可調負荷，參與電力市場交易。",
    short: "深圳、上海率先突破",
    kpis: [
      { v: "2 座城市", l: "深圳 · 上海" },
      { v: "4 類資源", l: "光伏 / 儲能 / 充電樁 / 可調負荷" },
    ],
    note: "聚合 → 申報 → 出清 → 結算，一整套市場動作",
    curve: "grid",
    image: "/brand/projects/grid-tower-dusk.jpg",
    alt: "黃昏時的輸電鐵塔與導線，遠處城市燈火亮起",
  },
  {
    id: "carbon",
    tag: "碳管理",
    title: "讓每一噸碳，都有跡可循",
    desc: "從碳盤查到碳交易，為園區與企業構建可計量、可管理的零碳閉環。",
    short: "碳盤查 → 碳資產 → 碳交易",
    kpis: [
      { v: "3,000+ 家", l: "服務工業客戶" },
      { v: "84 億度", l: "售電與綠電交易" },
    ],
    note: "排放算得清 · 減排看得見 · 交易接得上",
    curve: "co2",
    image: "/images/our-business.jpg",
    alt: "現場運維人員在燃氣調壓裝置旁巡檢",
  },
  {
    id: "platform",
    tag: "智慧平台",
    title: "能源系統的「大腦」，在雲端運轉",
    desc: "AI 負荷預測、價格預測、智能調度，讓源網荷儲在同一張網絡上協同。",
    short: "AI 預測 + 智能調度",
    kpis: [
      { v: "24 小時", l: "滾動負荷預測" },
      { v: "一張網", l: "源 · 網 · 荷 · 儲協同" },
    ],
    note: "預測 → 排產 → 調度 → 復盤，閉環在雲上跑",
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
    title: "虛擬電廠",
    text: "聚合光伏、儲能、充電樁與可調負荷，把分散在城市裡的調節能力匯成一座看不見的電廠。",
    kpi: "首批試點城市 · 4 類資源聚合",
    src: "/brand/projects/dispatch-room.jpg",
    alt: "園區能源調度中心的調度大屏與操作台",
    position: "center 52%",
  },
  {
    city: "馬鞍山",
    title: "用戶側儲能",
    text: "100.5 MWh 用戶側儲能電站落地，安徽省內最大單體：谷時存、峰時放，把電費變成可算的賬。",
    kpi: "100.5 MWh · 2025 年建成",
    src: "/brand/projects/storage-cabinets.jpg",
    alt: "儲能櫃成列排布，運行指示燈亮起",
    position: "center 50%",
  },
  {
    city: "蘇州",
    title: "零碳園區",
    text: "從屋頂光伏到儲能、再到碳管理，同一套方法在工業園區裡跑通，然後複製。",
    kpi: "128 個園區共用一套方法",
    src: "/brand/projects/park-aerial-pv.jpg",
    alt: "工業園區的光伏陣列航拍，廠房沿場地邊緣排布",
    position: "center 46%",
  },
];

export const CONTACT = {
  /** 零碳業務查詢（港華能源投資有限公司公開招商郵箱） */
  email: "tcei.market@towngas.com.cn",
  address: "香港北角渣華道 363 號 23 樓",
  ctaTitle: "藍色的火焰，代表最乾淨的燃燒",
  ctaText:
    "從一座園區開始，把同一套方法複製到你的廠區：先算清用能結構，再談裝機與收益。",
  ctaPrimary: "預約零碳診斷",
  ctaSecondary: "進入能源交易平台",
  ctaMailSubject: "零碳診斷預約 · 來自港華智慧能源官網",
  ctaMailBody:
    "我們想了解零碳園區改造的可行路徑，請與我聯絡。%0D%0A%0D%0A園區名稱：%0D%0A所在城市：%0D%0A屋頂 / 場地面積：%0D%0A年用電量：%0D%0A",
};

export const LAB = {
  title: "源網荷儲，在同一條曲線上",
  intro:
    "拖到任意一個時刻：光伏出力、園區負荷、儲能荷電狀態與電網交換量同時給出。這條曲線不是示意圖，它由下面的裝機與負荷模型算出。",
  legend: [
    { key: "pv", label: "光伏出力", unit: "MW" },
    { key: "load", label: "園區負荷", unit: "MW" },
    { key: "batt", label: "儲能充放", unit: "MW" },
    { key: "grid", label: "電網交換", unit: "MW" },
  ],
  assumptions:
    "模型口徑：光伏裝機 3.2 MW，儲能 8 MWh / 1.5 MW，園區日峰負荷約 2.6 MW；分時電價取園區側示意值。",
};



