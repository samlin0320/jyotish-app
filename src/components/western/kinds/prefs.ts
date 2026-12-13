// SPDX-License-Identifier: AGPL-3.0-only
// 盤種分頁的偏好：只存在這台裝置的瀏覽器裡。
// 用自己的鍵 western.kinds.v1，不會動到本命盤、行運、返照、合盤的那幾個鍵。
// 這裡存的地點是使用者自己選的觀測地，不是出生資料。
"use client";

import { useSyncExternalStore } from "react";
import type { ChartPlace } from "@/western/kinds/place";
import { DEFAULT_KIND_PREFS, sanitizeKindPrefs, type KindPrefs } from "@/western/kinds/prefs";

const KEY = "western.kinds.v1";

/** 沒有命盤可參考時的保底地點：格林威治 */
const FALLBACK_PLACE: ChartPlace = { latitude: 51.4779, longitude: 0, tzId: "UTC" };

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: KindPrefs } | null = null;

export function getKindPrefs(): KindPrefs {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return DEFAULT_KIND_PREFS;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULT_KIND_PREFS;
  if (raw) {
    try {
      value = sanitizeKindPrefs(JSON.parse(raw), FALLBACK_PLACE);
    } catch {
      value = DEFAULT_KIND_PREFS;
    }
  }
  cached = { raw, value };
  return value;
}

export function setKindPrefs(patch: Partial<KindPrefs>) {
  const next = sanitizeKindPrefs({ ...getKindPrefs(), ...patch }, FALLBACK_PLACE);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 伺服器端與第一次 hydrate 時回傳 null，代表「還沒讀到本機資料」 */
export function useKindPrefs(): KindPrefs | null {
  return useSyncExternalStore(subscribe, getKindPrefs, () => null);
}
