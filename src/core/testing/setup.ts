// SPDX-License-Identifier: AGPL-3.0-only
// 測試環境設定：讓 Node 的 fetch 能讀取 file: 網址，星曆的 WebAssembly 檔才載得進來。
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const realFetch = globalThis.fetch;

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("file:")) {
    const bytes = await readFile(fileURLToPath(url));
    return new Response(new Uint8Array(bytes), { headers: { "content-type": "application/wasm" } });
  }
  return realFetch(input, init);
}) as typeof fetch;
