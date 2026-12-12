// SPDX-License-Identifier: AGPL-3.0-only
// 合盤專用的畫面偏好（容許度另設一組），只存在這台裝置的瀏覽器裡，不含任何出生資料。
// 刻意與本命盤的 western.prefs.v1 分開：合盤習慣用比本命盤更緊的容許度，兩邊互不影響。
"use client";

import { useSyncExternalStore } from "react";
import { ASPECTS, MAX_ORB } from "@/western/constants";
import type { Orbs } from "@/western/types";

export interface SynastryPrefs {
  /** 雙人相位的容許度（度） */
  orbs: Orbs;
  /** 在圓盤上的星體旁標出度數 */
  showDegrees: boolean;
}

/** 合盤的預設容許度：比本命盤緊一些，合相 6°、其餘 4° */
export const DEFAULT_SYNASTRY_ORBS: Orbs = {
  conjunction: 6,
  opposition: 4,
  trine: 4,
  square: 4,
  sextile: 4,
};

export const DEFAULT_SYNASTRY_PREFS: SynastryPrefs = { orbs: DEFAULT_SYNASTRY_ORBS, showDegrees: false };

const KEY = "western.synastry.v1";

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: SynastryPrefs } | null = null;

/** 把儲存的內容整理成合法的設定；看不懂的欄位一律用預設值 */
export function sanitizeSynastryPrefs(input: unknown): SynastryPrefs {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const orbsIn = (src.orbs && typeof src.orbs === "object" ? src.orbs : {}) as Record<string, unknown>;
  const orbs = { ...DEFAULT_SYNASTRY_ORBS };
  for (const { id } of ASPECTS) {
    const v = orbsIn[id];
    if (typeof v === "number" && Number.isFinite(v)) orbs[id] = Math.min(MAX_ORB, Math.max(0, v));
  }
  return { orbs, showDegrees: src.showDegrees === true };
}

export function getSynastryPrefs(): SynastryPrefs {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return DEFAULT_SYNASTRY_PREFS;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULT_SYNASTRY_PREFS;
  if (raw) {
    try {
      value = sanitizeSynastryPrefs(JSON.parse(raw));
    } catch {
      value = DEFAULT_SYNASTRY_PREFS;
    }
  }
  cached = { raw, value };
  return value;
}

export function setSynastryPrefs(patch: Partial<SynastryPrefs>) {
  const next = sanitizeSynastryPrefs({ ...getSynastryPrefs(), ...patch });
  window.localStorage.setItem(KEY, JSON.stringify(next));
  for (const l of listeners) l();
}

export function resetSynastryPrefs() {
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
export function useSynastryPrefs(): SynastryPrefs | null {
  return useSyncExternalStore(subscribe, getSynastryPrefs, () => null);
}
