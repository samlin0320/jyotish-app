// SPDX-License-Identifier: AGPL-3.0-only
// 把星曆的 WebAssembly 檔複製到 public/，讓瀏覽器可以從同一個網域載入（不經過任何第三方 CDN）。
import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = require.resolve("@swisseph/browser/dist/swisseph.wasm");
const target = join(root, "public", "swisseph.wasm");

await mkdir(dirname(target), { recursive: true });
await copyFile(source, target);
console.log("已複製 swisseph.wasm 到 public/");
