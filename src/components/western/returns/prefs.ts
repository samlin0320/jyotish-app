// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤的偏好：盤種、返照地點、返照對本命的容許度。只存在這台裝置的瀏覽器裡（鍵 western.return.v1）。
// 返照地點的座標與時區由使用者自己輸入，不會離開這台裝置，也不會寫進命盤檔案。
"use client";

import { useSyncExternalStore } from "react";
import { ASPECTS, MAX_ORB } from "@/western/constants";
import { DEFAULT_RETURN_ORBS, type ReturnKind, type ReturnPlace } from "@/western/returns";
import type { Orbs } from "@/western/types";

export interface StoredReturnPlace extends ReturnPlace {
  /** 顯示用的地名；可以留空 */
  name: string;
}

export interface ReturnPrefs {
  kind: ReturnKind;
  /** 返照地點；null 表示沿用本命地點 */
  place: StoredReturnPlace | null;
  /** 返照對本命的相位容許度 */
  orbs: Orbs;
}

export const DEFAULT_RETURN_PREFS: ReturnPrefs = { kind: "solar", place: null, orbs: DEFAULT_RETURN_ORBS };

const KEY = "western.return.v1";

const listeners = new Set<() => void>();
let cached: { raw: string | null; value: ReturnPrefs } | null = null;

function sanitizePlace(input: unknown): StoredReturnPlace | null {
  if (!input || typeof input !== "object") return null;
  const src = input as Record<string, unknown>;
  const { tzId, latitude, longitude } = src;
  if (typeof tzId !== "string" || tzId === "") return null;
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90) return null;
  if (typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { tzId, latitude, longitude, name: typeof src.name === "string" ? src.name : "" };
}

/** 把儲存的內容整理成合法的設定；看不懂的欄位一律用預設值 */
export function sanitizeReturnPrefs(input: unknown): ReturnPrefs {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const orbsIn = (src.orbs && typeof src.orbs === "object" ? src.orbs : {}) as Record<string, unknown>;
  const orbs = { ...DEFAULT_RETURN_ORBS };
  for (const { id } of ASPECTS) {
    const v = orbsIn[id];
    if (typeof v === "number" && Number.isFinite(v)) orbs[id] = Math.min(MAX_ORB, Math.max(0, v));
  }
  return {
    kind: src.kind === "lunar" ? "lunar" : "solar",
    place: sanitizePlace(src.place),
    orbs,
  };
}

export function getReturnPrefs(): ReturnPrefs {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return DEFAULT_RETURN_PREFS;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULT_RETURN_PREFS;
  if (raw) {
    try {
      value = sanitizeReturnPrefs(JSON.parse(raw));
    } catch {
      value = DEFAULT_RETURN_PREFS;
    }
  }
  cached = { raw, value };
  return value;
}

export function setReturnPrefs(patch: Partial<ReturnPrefs>) {
  const next = sanitizeReturnPrefs({ ...getReturnPrefs(), ...patch });
  window.localStorage.setItem(KEY, JSON.stringify(next));
  for (const l of listeners) l();
}

export function resetReturnPrefs() {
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
export function useReturnPrefs(): ReturnPrefs | null {
  return useSyncExternalStore(subscribe, getReturnPrefs, () => null);
}
