// 臨時：檢查片頭在手機/桌面上選的是哪支片
import { pathToFileURL } from "node:url";
const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const browser = await Browser.launch();

const mobile = await browser.newPage({ width: 390, height: 844, mobile: true });
await mobile.goto("http://localhost:3111/login", { settleMs: 1500 });
await sleep(600);
const m = await mobile.eval(() => {
  const v = document.querySelector("video");
  if (!v) return { none: true };
  const cs = getComputedStyle(v);
  return { src: v.currentSrc || v.src, fit: cs.objectFit, w: v.clientWidth, h: v.clientHeight };
});
await mobile.close();

const desk = await browser.newPage({ width: 1440, height: 900 });
await desk.goto("http://localhost:3111/login", { settleMs: 1500 });
await sleep(600);
const d = await desk.eval(() => {
  const v = document.querySelector("video");
  if (!v) return { none: true };
  const cs = getComputedStyle(v);
  return { src: v.currentSrc || v.src, fit: cs.objectFit, w: v.clientWidth, h: v.clientHeight };
});
await desk.close();
await browser.close();
console.log(JSON.stringify({ mobile: m, desktop: d }, null, 2));
