// 臨時：驗證「刷新會重播、跳過後 10 分鐘不再播」
import { pathToFileURL } from "node:url";
const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const browser = await Browser.launch();
const page = await browser.newPage({ width: 1440, height: 900 });
const url = "http://localhost:3111/login";

const probe = () =>
  page.eval(() => {
    const v = document.querySelector("video");
    return v ? { playing: !v.paused, t: Math.round(v.currentTime * 10) / 10 } : null;
  });

await page.goto(url, { settleMs: 1200 });
const first = await probe();

await page.goto(url, { settleMs: 1200 });
const second = await probe();

// 點「跳過」
await page.eval(() => {
  const btn = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.includes("跳過"));
  btn?.click();
});
await sleep(1200);

await page.goto(url, { settleMs: 1200 });
const afterSkip = await probe();

// ?intro=1 強制重播
await page.goto(url + "?intro=1", { settleMs: 1200 });
const forced = await probe();

await page.close();
await browser.close();
console.log(JSON.stringify({ first, second, afterSkip, forced }, null, 2));
