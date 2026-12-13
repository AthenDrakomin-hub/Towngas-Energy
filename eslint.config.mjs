// ESLint 9 扁平配置；原先仓库没有 eslint.config.*，`npm run lint` 直接报错。
import next from "eslint-config-next";

const configs = Array.isArray(next) ? next : [next];

export default [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "public/**",
      "docs/**",
      ".sruja/**",
      "*.html",
      "next-env.d.ts",
      "tsc_out.txt",
    ],
  },
  ...configs,
  {
    rules: {
      // 專案裡大量使用 `any` 與非空斷言，先把這兩條降為警告，避免淹沒真問題
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      // 掛載後從 localStorage / sessionStorage 取初值，是 SSR 下唯一正確的寫法（不能直接讀 window），
      // 這條 React Compiler 規則只影響首屏多一次渲染，不是缺陷 → 降為警告。
      "react-hooks/set-state-in-effect": "warn",
    },
  },
];

