// SPDX-License-Identifier: AGPL-3.0-only
// 行運與推運頁面的偏好：只存在這台裝置的瀏覽器裡，不含任何出生資料。
// 用自己的鍵 western.transit.v1，不會動到本命盤的 western.prefs.v1。
"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_TRANSIT_PREFS,
  sanitizeTransitPrefs,
  type TransitPrefs,
} from "@/western/transits";

const KEY = "western.transit.v1";

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: TransitPrefs } | null = null;

export function getTransitPrefs(): TransitPrefs {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return DEFAULT_TRANSIT_PREFS;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULT_TRANSIT_PREFS;
  if (raw) {
    try {
      value = sanitizeTransitPrefs(JSON.parse(raw));
    } catch {
      value = DEFAULT_TRANSIT_PREFS;
    }
  }
  cached = { raw, value };
  return value;
}

export function setTransitPrefs(patch: Partial<TransitPrefs>) {
  const next = sanitizeTransitPrefs({ ...getTransitPrefs(), ...patch });
  window.localStorage.setItem(KEY, JSON.stringify(next));
  for (const l of listeners) l();
}

export function resetTransitPrefs() {
  window.localStorage.removeItem(KEY);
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
export function useTransitPrefs(): TransitPrefs | null {
  return useSyncExternalStore(subscribe, getTransitPrefs, () => null);
}
