// 臨時：全站路由冒烟 + 浏览器控制台错误收集
import { pathToFileURL } from "node:url";
const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const routes = ["/", "/login", "/terms", "/privacy", "/forgot", "/signal", "/invest", "/history", "/me", "/faq"];
const browser = await Browser.launch();
const out = [];

for (const route of routes) {
  const page = await browser.newPage({ width: 1440, height: 900 });
  const errors = [];
  try {
    await page.goto(`http://localhost:3111${route}`, { settleMs: 2200 });
    await sleep(600);
    const info = await page.eval(() => ({
      bodyLen: document.body.innerText.length,
      hasNextError: Boolean(document.querySelector("nextjs-portal")),
    }));
    out.push({ route, ...info, errors });
  } catch (err) {
    out.push({ route, fatal: String(err).slice(0, 120) });
  }
  await page.close();
}

await browser.close();
console.log(JSON.stringify(out, null, 1));
