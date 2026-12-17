import type { Metadata } from "next";
import Link from "next/link";
import { LanguageToggle } from "@/components/LanguageProvider";
import styles from "./faq.module.css";

export const metadata: Metadata = {
  title: "幫助中心 · 港華能源",
  description: "港華能源・零碳智慧園區能源運營平台常見問題與參與說明。",
};

const QA = [
  {
    q: "港華能源是做什麼的？",
    a: "港華能源是香港中華煤氣集團核心成員、港華智慧能源（01083.HK）可再生能源業務品牌，定位全球領先的「氣派」能源互聯網聚合服務商。以「零碳智慧工業園區」為核心場景，提供分佈式光伏、新型儲能、充換電、多能聯供等能源基礎設施投資、建設與運營，以及能效管理、碳管理、綠電交易、資產託管等智慧增值服務。",
  },
  {
    q: "這個平台現在主要做什麼？",
    a: "港華能源・零碳智慧園區能源運營平台圍繞兩條主線：一是能源板塊競標，每 5 分鐘一期，每期公佈 1 個中標板塊，可選 1–5 個板塊；二是節能託管，面向零碳智慧工業園區與低碳工廠的合同能源管理（EMC）及能源費用託管項目，按計劃募集並按月度節能考核分享效益。",
  },
  {
    q: "港華能源有哪些業務品牌？",
    a: "港華能源圍繞「光儲售碳綜」核心賽道布局七星服務：港華綠電（綠電與綠證交易）、港華碳資產（碳盤查、碳信用交易及開發、碳中和認證）、港華數能（零碳科技與數智化能源管理）、港華儲能（新型儲能投資、建設與運營）、港華綜能（虛擬電廠與綜合能源服務）、港華建能（工程管理）、港華能科（智慧運維與能效服務）。",
  },
  {
    q: "能源板塊競標怎麼參與？",
    a: "每期 5 分鐘，前 4 分鐘可提交，最後 30 秒截止。每期每人可提交 1 張競標單，選擇 1–5 個板塊，每個板塊各佔 1 份份額；只要所選板塊包含本期唯一中標板塊，整單全部板塊中標，按選中數量對應倍數結算（選 5 個 ×1.95、4 個 ×2.4375、3 個 ×3.25、2 個 ×4.875、1 個 ×9.75）；若所選板塊未包含中標板塊，全部參與份額不返還。",
  },
  {
    q: "平台賬戶額度是什麼？",
    a: "平台賬戶額度是客戶用於能源板塊競標與節能託管認購的投資額度，由港華能源後台根據客戶入金審核結果統一上賬、下賬；1 額度按平台公示的投資計價單位計算。",
  },
  {
    q: "賬戶充值和提現怎麼操作？",
    a: "登入後在「我的持倉 → 充值通道」選擇通道並完成轉賬，向在線客服提交付款憑證，後台核對後入賬；提現按平台規則提交申請，審核後由後台辦理。",
  },
  {
    q: "實名認證流程是什麼？",
    a: "登入後在「我的持倉 → 實名認證」填寫真實姓名、身份證號，綁定本人銀行卡並簽署《港華能源投資保密協議》電子簽，提交後由平台審核；審核結果與駁回原因同步到本頁，駁回後可修改重新提交。",
  },
  {
    q: "能源板塊競標的參與單位是什麼？",
    a: "以「手」為參與單位，1 手 = 1,000 額度；每期每人可提交 1 張競標單，選擇 1–5 個板塊，每個板塊按所選手數佔用額度，整單中標後按選中數量對應倍數結算。",
  },
];

export default function FaqPage() {
  return (
    <div className={styles.root}>
      <header className={styles.topbar}>
        <Link href="/" className={styles.brand} aria-label="港華能源 官網">
          <img className={styles.mark} src="/brand/tse/mark-energy.png" alt="" width={62} height={52} />
          <span className={styles.brandText}>
            <b>港華能源</b>
            <i>Towngas Energy</i>
          </span>
        </Link>
        <nav className={styles.topMeta} aria-label="頁面導航">
          <LanguageToggle theme="dark" />
          <Link href="/login">返回登入</Link>
          <span aria-hidden="true">|</span>
          <Link href="/">返回官網</Link>
        </nav>
      </header>

      <main className={styles.main}>
        <span className={styles.eyebrow}>HELP CENTER · TOWNGAS ENERGY</span>
        <h1 className={styles.title}>幫助中心</h1>
        <p className={styles.desc}>港華能源・零碳智慧園區能源運營平台常見問題與參與說明。</p>

        <div className={styles.notice}>
          <span className={styles.noticeDot} aria-hidden="true" />
          <span>平台業務、能源板塊競標、節能託管、賬戶額度與實名認證。</span>
        </div>

        <div className={styles.list}>
          {QA.map((item, index) => (
            <details key={item.q} className={styles.item} open={index === 0}>
              <summary className={styles.summary}>
                <span>{item.q}</span>
                <span className={styles.chevron} aria-hidden="true" />
              </summary>
              <div className={styles.answer}>
                <p>{item.a}</p>
              </div>
            </details>
          ))}
        </div>

        <div className={styles.actions}>
          <Link href="/login" className={styles.primaryBtn}>
            登入平台
          </Link>
          <Link href="/" className={styles.secondaryBtn}>
            返回官網
          </Link>
        </div>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>© 2026 Towngas Energy. All Rights Reserved. 港華能源投資有限公司</span>
          <span className={styles.footerLinks}>
            <Link href="/terms">用戶協議</Link>
            <Link href="/privacy">隱私政策</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
