// 臨時：片頭自檢（自動播放 → 播完 → 露出登入頁）
import { pathToFileURL } from "node:url";
const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const browser = await Browser.launch();
const page = await browser.newPage({ width: 1440, height: 900 });
await page.goto("http://localhost:3111/login", { settleMs: 1200 });

const early = await page.eval(() => {
  const v = document.querySelector("video");
  return {
    hasIntro: !!document.querySelector("video"),
    paused: v?.paused ?? null,
    duration: v ? Math.round(v.duration * 100) / 100 : null,
    current: v ? Math.round(v.currentTime * 100) / 100 : null,
    readyState: v?.readyState ?? null,
  };
});
await page.screenshot({ path: ".taste-skill/check/intro-1.jpg", quality: 82 });

await sleep(3200);
await page.screenshot({ path: ".taste-skill/check/intro-2.jpg", quality: 82 });

await sleep(4200);
const after = await page.eval(() => ({
  hasIntro: !!document.querySelector("video"),
  overlay: !!document.querySelector('[class*="intro"]'),
  sequence: !!document.querySelector("canvas"),
}));
await page.screenshot({ path: ".taste-skill/check/intro-3.jpg", quality: 82 });

await page.close();
await browser.close();
console.log(JSON.stringify({ early, after }, null, 2));
