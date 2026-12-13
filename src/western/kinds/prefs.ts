// SPDX-License-Identifier: AGPL-3.0-only
// 盤種分頁的偏好設定（純資料與純函式，不含 React）。
// 地點只是一組經緯度與時區，不是出生資料；真正的讀寫在 components/western/kinds/prefs.ts。
import { sanitizePlace, type ChartPlace } from "./place";

export interface KindPrefs {
  /** 天象盤與重置盤用的觀測地點；null 代表沿用這張命盤的出生地 */
  place: ChartPlace | null;
  /** 雙圈盤（內本命、外這個盤種） */
  dual: boolean;
  /** 圓盤上標出星座內度數 */
  showDegrees: boolean;
}

export const DEFAULT_KIND_PREFS: KindPrefs = { place: null, dual: false, showDegrees: false };

/** 收斂外來的偏好資料；任何壞值都退回預設 */
export function sanitizeKindPrefs(input: unknown, fallbackPlace: ChartPlace): KindPrefs {
  if (typeof input !== "object" || input === null) return DEFAULT_KIND_PREFS;
  const raw = input as Record<string, unknown>;
  const place =
    typeof raw.place === "object" && raw.place !== null ? sanitizePlace(raw.place, fallbackPlace) : null;
  return {
    place,
    dual: raw.dual === true,
    showDegrees: raw.showDegrees === true,
  };
}
