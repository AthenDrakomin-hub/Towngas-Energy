// 交互自检：悬停揭示 / 手机点击展开 / 滑杆 / 轮播切换
// 用法：node scripts/brand-check.mjs http://localhost:3111/
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const url = process.argv[2] ?? "http://localhost:3111/";
const out = resolve(".taste-skill/check");
mkdirSync(out, { recursive: true });

const browser = await Browser.launch();

// ── 桌面：卡片悬停 ──
const page = await browser.newPage({ width: 1440, height: 900 });
await page.goto(url, { settleMs: 2200 });
await page.eval("document.fonts.ready.then(() => true)").catch(() => {});
await page.eval("document.querySelector('#business').scrollIntoView({block:'start'})");
await page.wheel(2);
await sleep(1200);
const box = await page.eval(() => {
  const card = document.querySelector('button[aria-controls^="card-detail-"]');
  const r = card.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y, buttons: 0 });
await sleep(900);
const hoverState = await page.eval(() => {
  const card = document.querySelector('button[aria-controls^="card-detail-"]');
  const reveal = card.querySelector('[id^="card-detail-"]');
  return {
    expanded: card.getAttribute("aria-expanded"),
    transform: getComputedStyle(reveal).transform,
    kpiText: reveal.innerText.replace(/\s+/g, " ").slice(0, 80),
  };
});
await page.screenshot({ path: `${out}/hover-card.jpg`, quality: 82 });

// ── 桌面：滑杆 ──
await page.eval("document.querySelector('#system').scrollIntoView({block:'center'})");
await sleep(600);
await page.eval(() => {
  const r = document.querySelector('input[type="range"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(r, "19");
  r.dispatchEvent(new Event("input", { bubbles: true }));
});
await sleep(500);
const labState = await page.eval(() =>
  document.querySelector("#system").innerText.replace(/\s+/g, " ").slice(0, 320),
);
await page.eval("document.querySelector('#system').scrollIntoView({block:'start'})");
await sleep(400);
await page.screenshot({ path: `${out}/lab-19h.jpg`, quality: 82 });

// ── 桌面：轮播切到第 3 张 ──
await page.eval("window.scrollTo({top:0,behavior:'instant'})");
await sleep(700);
await page.eval('document.querySelectorAll(`[aria-label="切换场景"] button`)[2].click()');
await sleep(1400);
await page.screenshot({ path: `${out}/hero-slide3.jpg`, quality: 82 });
await page.close();

// ── 手机：点击展开 ──
const mobile = await browser.newPage({ width: 390, height: 844, mobile: true });
await mobile.goto(url, { settleMs: 2200 });
await mobile.eval("document.querySelector('#business').scrollIntoView({block:'start'})");
await sleep(1200);
await mobile.eval(() => {
  const card = document.querySelector('button[aria-controls^="card-detail-"]');
  card.scrollIntoView({ block: "center" });
  card.click();
});
await sleep(800);
const mobileState = await mobile.eval(() => {
  const card = document.querySelector("button[aria-expanded]");
  return {
    expanded: card?.getAttribute("aria-expanded"),
    reveal: getComputedStyle(card.querySelector('[id^="card-detail-"]')).transform,
  };
});
await mobile.screenshot({ path: `${out}/mobile-tap-card.jpg`, quality: 82 });
await mobile.close();

await browser.close();

console.log(JSON.stringify({ hoverState, labState, mobileState }, null, 2));

