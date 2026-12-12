// SPDX-License-Identifier: AGPL-3.0-only
// 在瀏覽器端載入星曆。整個分頁只載入一次；計算全部在使用者的裝置上完成。
"use client";

import type { Ephemeris } from "@/core/ephemeris";

let pending: Promise<Ephemeris> | null = null;

export function loadEphemeris(): Promise<Ephemeris> {
  if (!pending) {
    pending = import("@/core/swissEphemeris")
      .then((m) => m.createSwissEphemeris({ wasmUrl: "/swisseph.wasm" }))
      .catch((error) => {
        pending = null; // 失敗後允許重試
        throw error;
      });
  }
  return pending;
}
