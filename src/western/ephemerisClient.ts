// SPDX-License-Identifier: AGPL-3.0-only
// 在瀏覽器端載入西洋占星用的星曆。整個分頁只載入一次；計算全部在使用者的裝置上完成。
"use client";

import type { WesternEphemeris } from "./ephemeris";

let pending: Promise<WesternEphemeris> | null = null;

export function loadWesternEphemeris(): Promise<WesternEphemeris> {
  if (!pending) {
    pending = import("./swissWestern")
      .then((m) => m.createSwissWesternEphemeris({ wasmUrl: "/swisseph.wasm" }))
      .catch((error) => {
        pending = null; // 失敗後允許重試
        throw error;
      });
  }
  return pending;
}
