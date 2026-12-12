FROM node:22-alpine AS builder
WORKDIR /app

# 构建期需要 DATABASE_URL：src/db/index.ts 在 import 期就校验连接串，
# next build 收集路由元信息时会导入到它。这里给的是哑值，不会真的连库；
# 运行期由容器环境变量覆盖（runner 阶段不继承本 ARG）。
ARG DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"
ENV DATABASE_URL=$DATABASE_URL

# 2 vCPU / 4G 内存的小机器上压住构建峰值，避免把同机的其它容器挤掉
ENV NODE_OPTIONS=--max-old-space-size=1792
ENV NEXT_TELEMETRY_DISABLED=1

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000

# standalone 模式需要复制这些文件
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# 复制数据库 schema 供 drizzle-kit 使用
COPY --from=builder /app/src/db ./src/db
COPY --from=builder /app/drizzle.config.ts ./
COPY --from=builder /app/package*.json ./

EXPOSE 3000
CMD ["node", "server.js"]
