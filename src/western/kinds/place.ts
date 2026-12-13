// SPDX-License-Identifier: AGPL-3.0-only
// 和「地點」有關的兩個盤種：
//   天象盤 — 指定時刻、指定地點的一張天空盤，不以本命為底。
//   重置盤 — 出生那一刻不變，換一個地點重算宮頭與軸點（relocation chart）。
// 兩者都只是把一組 BirthInput 餵給既有的 computeWesternChart，沒有另外的天文計算。
// 純函式：不碰網路、不碰儲存空間，星曆由呼叫端傳進來。
import { utcToLocal } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import type { WesternEphemeris } from "../ephemeris";
import type { WesternChart, WesternSettings } from "../types";

/** 使用者自訂的觀測地點 */
export interface ChartPlace {
  /** 北緯為正，−90 到 90 */
  latitude: number;
  /** 東經為正，−180 到 180 */
  longitude: number;
  /** IANA 時區識別碼，決定畫面上顯示的當地時間 */
  tzId: string;
  /** 顯示用的名稱，可以留空 */
  name?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 把 UTC 毫秒換成某個時區的 `YYYY-MM-DDTHH:mm:ss` 字串 */
export function localDateTimeText(utc: number, tzId: string): string {
  const t = utcToLocal(utc, tzId);
  return `${String(t.year).padStart(4, "0")}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}`;
}

/** 天象盤：某個時刻、某個地點的一張盤。沒有本命盤也能算 */
export function computeSkyChart(
  utc: number,
  place: ChartPlace,
  settings: WesternSettings,
  eph: WesternEphemeris,
): WesternChart {
  const input: BirthInput = {
    localDateTime: localDateTimeText(utc, place.tzId),
    timePrecision: "exact",
    tzId: place.tzId,
    latitude: place.latitude,
    longitude: place.longitude,
  };
  return computeWesternChart(input, settings, eph);
}

/**
 * 重置盤：出生時刻（含時區）完全不動，只換經緯度。
 * 行星度數因此與本命盤一模一樣，只有宮頭、軸點與日出日落會變。
 */
export function relocatedBirth(birth: BirthInput, place: ChartPlace): BirthInput {
  return { ...birth, latitude: place.latitude, longitude: place.longitude };
}

export function computeRelocationChart(
  birth: BirthInput,
  place: ChartPlace,
  settings: WesternSettings,
  eph: WesternEphemeris,
): WesternChart {
  return computeWesternChart(relocatedBirth(birth, place), settings, eph);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 把使用者輸入的地點收斂到合法範圍；壞值用 fallback 補 */
export function sanitizePlace(input: unknown, fallback: ChartPlace): ChartPlace {
  if (typeof input !== "object" || input === null) return fallback;
  const raw = input as Record<string, unknown>;
  const latitude = typeof raw.latitude === "number" && Number.isFinite(raw.latitude) ? raw.latitude : fallback.latitude;
  const longitude =
    typeof raw.longitude === "number" && Number.isFinite(raw.longitude) ? raw.longitude : fallback.longitude;
  const tzId = typeof raw.tzId === "string" && raw.tzId.length > 0 ? raw.tzId : fallback.tzId;
  const name = typeof raw.name === "string" ? raw.name : undefined;
  return {
    latitude: clamp(latitude, -90, 90),
    longitude: clamp(longitude, -180, 180),
    tzId,
    ...(name ? { name } : {}),
  };
}
