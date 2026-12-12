// SPDX-License-Identifier: AGPL-3.0-only
// 「現在」這個時刻。伺服器端與第一次 hydrate 回傳 null，之後每分鐘更新一次，
// 法達與小限才能標出現在走到哪一段，又不會讓伺服器與瀏覽器算出不同的畫面。
"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let value = 0;
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  value = Date.now();
  if (timer === null) {
    timer = setInterval(() => {
      value = Date.now();
      for (const l of listeners) l();
    }, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): number {
  if (value === 0) value = Date.now();
  return value;
}

export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
