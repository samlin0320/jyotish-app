# SPDX-License-Identifier: AGPL-3.0-only
# 一個容器跑整套程式；兩個網址（主站與印度盤站）都指到這個容器，首頁依 Host 標頭分流。
# 伺服器端不做計算也不存資料，所以不需要掛載任何資料夾。
FROM node:22-bookworm-slim

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# 先裝相依套件：只要 package.json 與 lock 檔沒變，這一層就能重用。
# postinstall 會把星曆的 wasm 複製到 public/，所以 scripts/ 要先放進來。
COPY package.json package-lock.json ./
COPY scripts ./scripts
RUN npm ci

COPY . .

# AGPL 第 13 條：「關於」頁要連到這個執行版本的原始碼。這個值在建置時寫進頁面，執行時再改無效。
ARG NEXT_PUBLIC_SOURCE_URL=https://github.com/samlin0320/jyotish-app
ENV NEXT_PUBLIC_SOURCE_URL=$NEXT_PUBLIC_SOURCE_URL
RUN npm run build && chown -R node:node /app

ENV NODE_ENV=production
USER node
EXPOSE 3000

# 首頁回 200 才算健康；用 Node 內建的 fetch，不必另外裝工具
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "scripts/next.mjs", "start", "--hostname", "0.0.0.0", "--port", "3000"]
