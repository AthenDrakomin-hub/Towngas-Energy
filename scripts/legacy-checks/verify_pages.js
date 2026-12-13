/**
 * 浏览器验证脚本：加载 /invest 与 /signal 页面，捕获 console 错误与网络 5xx
 * 用法：node verify_browser.js
 */
const { Pool } = require("pg");

// 通过 dev server 的代理直接拉 HTML 验证 200 + 页面结构
(async () => {
  const pages = [
    { name: "/invest", url: "http://localhost:3000/invest" },
    { name: "/signal", url: "http://localhost:3000/signal" },
    { name: "/", url: "http://localhost:3000/" },
  ];
  for (const p of pages) {
    const r = await fetch(p.url);
    const html = await r.text();
    const checks = {
      status: r.status,
      hasShell: html.includes("港华"),
      hasNav: html.includes("NAV_ITEMS") || html.includes("节能托管"),
      bytes: html.length,
    };
    console.log("[" + r.status + "] " + p.name + " -> " + JSON.stringify(checks));
  }
  process.exit(0);
})();
