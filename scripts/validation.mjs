// SPDX-License-Identifier: AGPL-3.0-only
// 執行比對驗證工具（src/validation/cli.ts）。
// 借用 Vite（Vitest 已經帶進來的相依套件）在 Node 裡直接載入 TypeScript 原始碼，
// 這樣驗證工具用的就是瀏覽器端同一份計算核心，不需要另外編譯。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const server = await createServer({
  configFile: false,
  root,
  logLevel: "error",
  appType: "custom",
  resolve: { alias: { "@": path.join(root, "src") } },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const cli = await server.ssrLoadModule("/src/validation/cli.ts");
  process.exitCode = await cli.main(process.argv.slice(2), {
    cwd: root,
    log: (text) => console.log(text),
    error: (text) => console.error(text),
  });
} catch (error) {
  console.error(error);
  process.exitCode = 2;
} finally {
  await server.close();
}
