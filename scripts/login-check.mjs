// 臨時：登入頁交互自檢（填錯帳密 → 看到錯誤提示即視為鏈路通）
import { pathToFileURL } from "node:url";
const skill = "C:/Users/88903/.agents/skills/design-taste-frontend/scripts/lib/cdp.mjs";
const { Browser, sleep } = await import(pathToFileURL(skill).href);

const browser = await Browser.launch();
const page = await browser.newPage({ width: 1440, height: 900 });
await page.goto("http://localhost:3111/login", { settleMs: 2000 });

await page.eval(() => {
  const setValue = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const inputs = document.querySelectorAll("form input");
  setValue(inputs[0], "demo_user");
  setValue(inputs[1], "wrongpass123");
  document.querySelector("form button[type=submit]").click();
});
await sleep(2500);

const state = await page.eval(() => ({
  url: location.pathname,
  error: document.querySelector('[role="alert"]')?.textContent ?? "",
  busy: document.querySelector("form button[type=submit]")?.textContent ?? "",
}));
await page.screenshot({ path: ".taste-skill/check/login-error.jpg", quality: 82 });

// 記住帳號：勾上後刷新，看是否回填
await page.eval(() => {
  const box = document.querySelector('input[type="checkbox"]');
  if (box && !box.checked) box.click();
});
await page.eval(() => {
  const inputs = document.querySelectorAll("form input");
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(inputs[0], "remember_me_user");
  inputs[0].dispatchEvent(new Event("input", { bubbles: true }));
});
await sleep(300);
await page.eval("location.reload()");
await sleep(2500);
const remembered = await page.eval(() => document.querySelectorAll("form input")[0]?.value ?? "");

await page.close();
await browser.close();
console.log(JSON.stringify({ state, remembered }, null, 2));
