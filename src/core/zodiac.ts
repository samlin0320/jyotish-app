// SPDX-License-Identifier: AGPL-3.0-only
// 黃經相關的純函式：星座、月宿、Navamsa、宮位。
import { NAKSHATRA_SPAN, PADA_SPAN, VIMSHOTTARI_ORDER } from "./constants";
import type { NakshatraPosition } from "./types";

export function norm360(x: number): number {
  const r = x % 360;
  return r < 0 ? r + 360 : r;
}

/** 兩個黃經之間的最短角距，0 到 180 */
export function angularDistance(a: number, b: number): number {
  const d = Math.abs(norm360(a) - norm360(b));
  return d > 180 ? 360 - d : d;
}

export function rashiOf(longitude: number): number {
  return Math.floor(norm360(longitude) / 30) % 12;
}

export function degreeInRashi(longitude: number): number {
  return norm360(longitude) % 30;
}

export function nakshatraOf(longitude: number): NakshatraPosition {
  const lon = norm360(longitude);
  const index = Math.min(26, Math.floor(lon / NAKSHATRA_SPAN));
  const within = lon - index * NAKSHATRA_SPAN;
  const pada = Math.min(4, Math.floor(within / PADA_SPAN) + 1);
  return {
    index,
    pada,
    lord: VIMSHOTTARI_ORDER[index % 9],
    fraction: within / NAKSHATRA_SPAN,
  };
}

/**
 * Navamsa（D9）星座。
 * 全黃道分成 108 份，每份 3°20′，從 Mesha 0° 起依序對應 12 星座並循環 9 次。
 * 這與「活動星座從本座起、固定星座從第 9 座起、變動星座從第 5 座起」的傳統說法等價。
 */
export function navamsaRashiOf(longitude: number): number {
  return Math.floor((norm360(longitude) * 108) / 360) % 12;
}

/** 整宮制：從 fromRashi 起算，rashi 是第幾宮（1 到 12） */
export function houseFrom(fromRashi: number, rashi: number): number {
  return ((rashi - fromRashi + 12) % 12) + 1;
}

/** 從某一宮起算的第 n 宮（含本宮）落在第幾宮 */
export function nthHouseFrom(house: number, n: number): number {
  return ((house - 1 + n - 1) % 12) + 1;
}
