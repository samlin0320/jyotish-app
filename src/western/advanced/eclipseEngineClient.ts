// SPDX-License-Identifier: AGPL-3.0-only
// 在瀏覽器端載入日月食的計算器。整個分頁只載入一次；計算全部在使用者的裝置上完成。
"use client";

import type { EclipseEngine } from "./eclipses";

let pending: Promise<EclipseEngine> | null = null;

export function loadEclipseEngine(): Promise<EclipseEngine> {
  if (!pending) {
    pending = import("./eclipseEngine")
      .then((m) => m.createEclipseEngine({ wasmUrl: "/swisseph.wasm" }))
      .catch((error) => {
        pending = null; // 失敗後允許重試
        throw error;
      });
  }
  return pending;
}
