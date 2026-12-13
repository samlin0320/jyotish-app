// SPDX-License-Identifier: AGPL-3.0-only
// 日弧盤（太陽弧正向推運）：本命每一個點都加上同一個角度，
// 這個角度就是次限推運太陽與本命太陽的差。宮頭沿用本命盤。
// 計算規則與 src/western/transits.ts 的太陽弧相同，這裡只是把結果包成一張 WesternChart，
// 讓盤種分頁可以用圓盤與表格元件畫出來。
// 純函式：不碰網路、不碰儲存空間，星曆由呼叫端傳進來。
import { norm360 } from "@/core/zodiac";
import type { WesternEphemeris } from "../ephemeris";
import type { Orbs, WesternChart, WesternSettings } from "../types";
import { buildDerivedChart, mapChartLongitudes } from "./derive";
import { progressedDays, progressedSourceJulianDay } from "./progressed";

export interface SolarArcChart {
  targetUtc: number;
  /** 次限推運的日數 */
  days: number;
  /** 太陽弧（度） */
  arc: number;
  chart: WesternChart;
}

export interface SolarArcOptions {
  natal: WesternChart;
  targetUtc: number;
  settings: WesternSettings;
  orbs: Orbs;
}

/** 太陽弧：推運太陽減本命太陽 */
export function solarArcDegrees(natalSunLongitude: number, progressedSunLongitude: number): number {
  return norm360(progressedSunLongitude - natalSunLongitude);
}

export function computeSolarArcChart(options: SolarArcOptions, eph: WesternEphemeris): SolarArcChart | null {
  const { natal, targetUtc, orbs } = options;
  const natalSun = natal.points.find((p) => p.id === "sun");
  if (!natalSun) return null;

  const days = progressedDays(natal.meta.utc, targetUtc, "secondary");
  const progressedSun = eph.body(progressedSourceJulianDay(natal.meta.julianDay, days), "sun");
  const arc = solarArcDegrees(natalSun.longitude, progressedSun.longitude);

  // 每個點都平移同一個角度，速度一律是「太陽的推運速度」，也就是每推運日（每年）幾度
  const { points, houses } = mapChartLongitudes(natal, (l) => l + arc, {
    moveHouses: false,
    speed: () => progressedSun.speed,
  });

  const chart = buildDerivedChart({
    points,
    houses,
    orbs,
    natal,
    utc: targetUtc,
    julianDay: natal.meta.julianDay,
  });
  return { targetUtc, days, arc, chart };
}
