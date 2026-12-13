// SPDX-License-Identifier: AGPL-3.0-only
// 行運頁篩選的儲存：目前勾選的條件與使用者自己存的篩選組合。
// 「危險日期」與「重要日期」各存一份，互不影響。
// 只存在這台裝置的瀏覽器裡，不含任何出生資料。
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

export interface FilterStorage {
  get: () => EventFilterStore;
  setFilter: (filter: EventFilter) => void;
  savePreset: (name: string, filter: EventFilter) => void;
  deletePreset: (name: string) => void;
  /** 伺服器端與第一次 hydrate 時回傳 null，代表「還沒讀到本機資料」 */
  use: () => EventFilterStore | null;
}

function createFilterStorage(key: string): FilterStorage {
  const listeners = new Set<() => void>();
  let cached: { raw: string | null; value: EventFilterStore } | null = null;

  const get = (): EventFilterStore => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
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
  };

  const write = (next: EventFilterStore) => {
    window.localStorage.setItem(key, JSON.stringify(sanitizeFilterStore(next)));
    for (const l of listeners) l();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = () => listener();
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };

  const serverSnapshot = () => null;

  return {
    get,
    setFilter: (filter) => write({ ...get(), current: filter }),
    savePreset: (name, filter) => write(withPreset(get(), name, filter)),
    deletePreset: (name) => write(withoutPreset(get(), name)),
    use: () => useSyncExternalStore(subscribe, get, serverSnapshot),
  };
}

/** 「危險日期」的篩選。鍵是 western.transit.filters.v1 */
export const dangerFilters = createFilterStorage("western.transit.filters.v1");

/** 「重要日期」的篩選。鍵是 western.transit.importantFilters.v1 */
export const importantFilters = createFilterStorage("western.transit.importantFilters.v1");
