// SPDX-License-Identifier: AGPL-3.0-only
// 宮位相關的純函式：落宮判定、宮位制的高緯度退路。
import { norm360 } from "@/core/zodiac";
import { POLAR_LIMITED } from "./constants";
import type { HouseSystemId } from "./types";

/**
 * 黃經落在第幾宮（1 到 12）。
 * 一宮的範圍是「這個宮頭（含）到下一個宮頭（不含）」；只看黃經，不考慮黃緯。
 */
export function houseOfLongitude(longitude: number, cusps: number[]): number {
  const lon = norm360(longitude);
  for (let i = 0; i < 12; i++) {
    const start = norm360(cusps[i]);
    const span = norm360(cusps[(i + 1) % 12] - start);
    const offset = norm360(lon - start);
    if (offset < span) return i + 1;
  }
  // 宮頭資料異常（例如跨度總和不是 360）時的保底：退回等宮的算法
  return (Math.floor(norm360(lon - cusps[0]) / 30) % 12) + 1;
}

/** 宮頭是否依黃道順序排列一圈：每一宮的跨度都大於 0，總和為 360 */
export function cuspsAreOrdered(cusps: number[]): boolean {
  if (cusps.length !== 12) return false;
  let total = 0;
  for (let i = 0; i < 12; i++) {
    const span = norm360(cusps[(i + 1) % 12] - cusps[i]);
    if (!(span > 0)) return false;
    total += span;
  }
  return Math.abs(total - 360) < 1e-6;
}

/**
 * Placidus 與 Koch 以「星體在地平線上下各停留多久」來分宮，
 * 緯度到了極圈（90° 減黃赤交角）以內，黃道上有些度數永遠不升起或不落下，這兩種宮位制就沒有定義。
 */
export function isBeyondPolarLimit(latitude: number, obliquity: number): boolean {
  return Math.abs(latitude) >= 90 - obliquity;
}

/**
 * 決定實際採用的宮位制。
 * 算不出來時退回 Porphyry：它只需要上升與天頂，在任何緯度都有定義，
 * 而且同樣以上升為第一宮頭、天頂為第十宮頭，是與原本設定最接近的替代方案。
 */
export function resolveHouseSystem(requested: HouseSystemId, latitude: number, obliquity: number): HouseSystemId {
  if (POLAR_LIMITED.includes(requested) && isBeyondPolarLimit(latitude, obliquity)) return "porphyry";
  return requested;
}
