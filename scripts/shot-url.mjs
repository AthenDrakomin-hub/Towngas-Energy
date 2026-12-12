// 截一张任意网址的图：node scripts/shot-url.mjs <url> <out.jpg> [width] [height] [full]
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const url = process.argv[2];
const out = resolve(process.argv[3] ?? ".taste-skill/check/shot.jpg");
const width = Number(process.argv[4] ?? 1440);
const height = Number(process.argv[5] ?? 900);
const full = process.argv[6] === "full";
const extraWait = Number(process.argv[7] ?? 0);

mkdirSync(dirname(out), { recursive: true });

const browser = await Browser.launch();
const page = await browser.newPage({ width, height });
await page.goto(url, { settleMs: 2500 });
await page.wheel(12);
await sleep(2500);
await page.eval("window.scrollTo({top:0,behavior:'instant'})").catch(() => {});
await sleep(800);
if (extraWait) await sleep(extraWait);
await page.screenshot({ path: out, quality: 82, fullPage: full });
await page.close();
await browser.close();
console.log("saved " + out);

