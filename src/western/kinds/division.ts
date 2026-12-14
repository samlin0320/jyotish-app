// SPDX-License-Identifier: AGPL-3.0-only
// 分盤（12 分盤、13 分盤）：把每個星座切成 N 等分，從該星座本身開始往下數。
// 規則與印度占星的十二分盤（Dwadasamsa）相同，只是餵進去的是回歸黃經。
// 宮頭沿用本命盤，分盤的軸點只是盤上的一個點。
// 純函式：不碰網路、不碰儲存空間。
import { norm360 } from "@/core/zodiac";
import type { Orbs, WesternChart } from "../types";
import { buildDerivedChart, mapChartLongitudes } from "./derive";

/** 參考站的盤種列上有 12 分盤與 13 分盤兩個分頁 */
export const DIVISION_PARTS = [12, 13] as const;

export type DivisionParts = (typeof DIVISION_PARTS)[number];

export const MIN_DIVISION_PARTS = 2;
export const MAX_DIVISION_PARTS = 60;

/**
 * N 分盤的黃經：
 *
 *     s = floor(l / 30)        星座序號
 *     d = l − 30 s             星座內度數
 *     結果 = (30 s + N d) mod 360
 *
 * 也就是把 30 度的星座切成 N 份、每份 30/N 度，第一份對應該星座，
 * 第二份對應下一個星座，依序數下去。N = 1 時結果等於原本的黃經。
 */
export function divisionLongitude(longitude: number, parts: number): number {
  const l = norm360(longitude);
  const signStart = Math.floor(l / 30) * 30;
  return norm360(signStart + parts * (l - signStart));
}

/** 把 UI 傳進來的份數收斂到合法範圍，壞值一律回 12 */
export function sanitizeDivisionParts(input: unknown): number {
  const n = typeof input === "string" ? Number.parseInt(input, 10) : typeof input === "number" ? input : Number.NaN;
  if (!Number.isFinite(n)) return 12;
  const rounded = Math.round(n);
  if (rounded < MIN_DIVISION_PARTS) return MIN_DIVISION_PARTS;
  if (rounded > MAX_DIVISION_PARTS) return MAX_DIVISION_PARTS;
  return rounded;
}

/**
 * 算出一張分盤。宮頭沿用本命盤（和參考站一致：分盤的上升落在本命的第幾宮，
 * 不是落在自己的第一宮）。速度乘以 N，因為星座內度數被放大了 N 倍。
 */
export function computeDivisionChart(natal: WesternChart, parts: number, orbs: Orbs): WesternChart {
  const { points, houses } = mapChartLongitudes(natal, (l) => divisionLongitude(l, parts), {
    moveHouses: false,
    speed: (s) => s * parts,
  });
  return buildDerivedChart({
    points,
    houses,
    orbs,
    natal,
    utc: natal.meta.utc,
    julianDay: natal.meta.julianDay,
  });
}
