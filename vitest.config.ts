import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Vitest 配置：把 tsconfig 的 "@/*" 别名接上。
 * 之前没有配置文件，凡是用 "@/db" 之类绝对别名的模块（hosting / invest / engine）
 * 都无法进入单测，测试只能覆盖不依赖别名的纯函数。
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/__tests__/**/*.test.ts"],
    // db/index.ts 在 import 期就校验连接串；单测不连库（pg Pool 首次查询才建连），
    // 给一个哑值即可让纯函数模块被导入。
    env: {
      DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/test",
    },
  },
});
