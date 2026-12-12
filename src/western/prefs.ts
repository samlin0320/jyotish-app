// SPDX-License-Identifier: AGPL-3.0-only
// 西洋占星的排盤偏好：只存在這台裝置的瀏覽器裡，不含任何出生資料。
// 命盤檔案本身沿用 src/lib/storage.ts 的那一份，這裡不另外儲存。
"use client";

import { useSyncExternalStore } from "react";
import type { NodeType } from "@/core/types";
import { ASPECTS, DEFAULT_ORBS, HOUSE_SYSTEMS, MAX_ORB } from "./constants";
import type { HouseSystemId, Orbs, WesternSettings } from "./types";

export interface WesternPrefs {
  houseSystem: HouseSystemId;
  node: NodeType;
  orbs: Orbs;
  /** 在圓盤上的行星旁標出度數 */
  showDegrees: boolean;
}

export const DEFAULT_WESTERN_PREFS: WesternPrefs = {
  houseSystem: "placidus",
  node: "mean",
  orbs: DEFAULT_ORBS,
  showDegrees: false,
};

const KEY = "western.prefs.v1";

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: WesternPrefs } | null = null;

/** 把儲存的內容整理成合法的設定；看不懂的欄位一律用預設值 */
export function sanitizeWesternPrefs(input: unknown): WesternPrefs {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const orbsIn = (src.orbs && typeof src.orbs === "object" ? src.orbs : {}) as Record<string, unknown>;
  const orbs = { ...DEFAULT_ORBS };
  for (const { id } of ASPECTS) {
    const v = orbsIn[id];
    if (typeof v === "number" && Number.isFinite(v)) orbs[id] = Math.min(MAX_ORB, Math.max(0, v));
  }
  return {
    houseSystem: HOUSE_SYSTEMS.includes(src.houseSystem as HouseSystemId)
      ? (src.houseSystem as HouseSystemId)
      : DEFAULT_WESTERN_PREFS.houseSystem,
    node: src.node === "true" || src.node === "mean" ? src.node : DEFAULT_WESTERN_PREFS.node,
    orbs,
    showDegrees: src.showDegrees === true,
  };
}

export function getWesternPrefs(): WesternPrefs {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return DEFAULT_WESTERN_PREFS;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULT_WESTERN_PREFS;
  if (raw) {
    try {
      value = sanitizeWesternPrefs(JSON.parse(raw));
    } catch {
      value = DEFAULT_WESTERN_PREFS;
    }
  }
  cached = { raw, value };
  return value;
}

export function setWesternPrefs(patch: Partial<WesternPrefs>) {
  const next = sanitizeWesternPrefs({ ...getWesternPrefs(), ...patch });
  window.localStorage.setItem(KEY, JSON.stringify(next));
  for (const l of listeners) l();
}

export function resetWesternPrefs() {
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
export function useWesternPrefs(): WesternPrefs | null {
  return useSyncExternalStore(subscribe, getWesternPrefs, () => null);
}

export function settingsFromPrefs(prefs: WesternPrefs): WesternSettings {
  return { zodiac: "tropical", houseSystem: prefs.houseSystem, node: prefs.node, orbs: prefs.orbs };
}
