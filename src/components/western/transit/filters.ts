// SPDX-License-Identifier: AGPL-3.0-only
// 「危險日期」篩選的儲存：目前勾選的條件與使用者自己存的篩選組合。
// 只存在這台裝置的瀏覽器裡，不含任何出生資料。鍵是 western.transit.filters.v1。
"use client";

import { useSyncExternalStore } from "react";
import {
  EMPTY_FILTER_STORE,
  sanitizeFilterStore,
  withPreset,
  withoutPreset,
  type EventFilter,
  type EventFilterStore,
} from "@/western/eventFilters";

const KEY = "western.transit.filters.v1";

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: EventFilterStore } | null = null;

export function getFilterStore(): EventFilterStore {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY_FILTER_STORE;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = EMPTY_FILTER_STORE;
  if (raw) {
    try {
      value = sanitizeFilterStore(JSON.parse(raw));
    } catch {
      value = EMPTY_FILTER_STORE;
    }
  }
  cached = { raw, value };
  return value;
}

function write(next: EventFilterStore) {
  window.localStorage.setItem(KEY, JSON.stringify(sanitizeFilterStore(next)));
  for (const l of listeners) l();
}

export function setEventFilter(filter: EventFilter) {
  write({ ...getFilterStore(), current: filter });
}

export function saveFilterPreset(name: string, filter: EventFilter) {
  write(withPreset(getFilterStore(), name, filter));
}

export function deleteFilterPreset(name: string) {
  write(withoutPreset(getFilterStore(), name));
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
export function useFilterStore(): EventFilterStore | null {
  return useSyncExternalStore(subscribe, getFilterStore, () => null);
}
