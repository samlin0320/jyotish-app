// SPDX-License-Identifier: AGPL-3.0-only
// 推運盤：次限盤（一日抵一回歸年）與三限盤（一日抵一恆星月）。
// 星體位置取自推運儒略日；軸點另外用 Naibod 日率推進赤經天頂（RAMC），
// 這是從參考站公開示範盤的數值反推出來的做法，誤差在 0.8 角分以內。
// 純函式：不碰網路、不碰儲存空間，星曆由呼叫端傳進來。
import { norm360 } from "@/core/zodiac";
import { fortuneLongitude, isSunAboveHorizon } from "../chart";
import { PLANETS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { resolveHouseSystem } from "../houses";
import type { Orbs, PointId, WesternChart, WesternSettings } from "../types";
import { buildDerivedChart, type DerivedHouses, type DerivedPoint } from "./derive";

const DAY_MS = 86_400_000;

/** 回歸年的平均長度（日）：次限盤的「一年」 */
export const TROPICAL_YEAR_DAYS = 365.242_19;

/** 恆星月的平均長度（日）：三限盤的「一個月」。朔望月 29.53 日對不上參考站的數值 */
export const SIDEREAL_MONTH_DAYS = 27.321_661;

/** 地球相對春分點每個平太陽日轉過的角度 */
export const EARTH_ROTATION_PER_DAY = 360.985_647_36;

/** Naibod 日率：恆星日與太陽日的每日差，也等於太陽的平均日行度 360 ÷ 365.2422 */
export const NAIBOD_RATE = EARTH_ROTATION_PER_DAY - 360;

export type ProgressionId = "secondary" | "tertiary";

export const PROGRESSIONS: ProgressionId[] = ["secondary", "tertiary"];

/** 一個推運日代表幾個實際日 */
export const PROGRESSION_UNIT_DAYS: Record<ProgressionId, number> = {
  secondary: TROPICAL_YEAR_DAYS,
  tertiary: SIDEREAL_MONTH_DAYS,
};

/** 出生到目標時刻之間，換算成幾個推運日 */
export function progressedDays(natalUtc: number, targetUtc: number, progression: ProgressionId): number {
  return (targetUtc - natalUtc) / DAY_MS / PROGRESSION_UNIT_DAYS[progression];
}

/** 取星體位置用的儒略日：本命儒略日加上推運日數 */
export function progressedSourceJulianDay(natalJulianDay: number, days: number): number {
  return natalJulianDay + days;
}

/**
 * 取軸點用的儒略日。要讓 RAMC 剛好推進 `days × 0.985647°`，
 * 而 RAMC 每個實際日前進 360.985647°，所以偏移量是 days × NAIBOD_RATE ÷ EARTH_ROTATION_PER_DAY。
 * 這個偏移不到一天，黃赤交角與章動都還是出生那天的值。
 */
export function naibodAngleJulianDay(natalJulianDay: number, days: number): number {
  return natalJulianDay + (days * NAIBOD_RATE) / EARTH_ROTATION_PER_DAY;
}

export interface ProgressedChart {
  progression: ProgressionId;
  /** 使用者選的目標時刻（UTC 毫秒） */
  targetUtc: number;
  /** 推運日數 */
  days: number;
  /** 星體位置取自這個儒略日 */
  sourceJulianDay: number;
  /** 軸點取自這個儒略日 */
  angleJulianDay: number;
  chart: WesternChart;
}

/** 推運盤要畫的點（下降與天底由上升、天頂鏡射而來，一起列出來方便表格） */
const ANGLE_IDS: PointId[] = ["asc", "mc", "dsc", "ic"];

export interface ProgressedOptions {
  natal: WesternChart;
  /** 出生地：軸點一律用出生地的緯度與經度展開 */
  latitude: number;
  longitude: number;
  targetUtc: number;
  progression: ProgressionId;
  settings: WesternSettings;
  orbs: Orbs;
}

export function computeProgressedChart(options: ProgressedOptions, eph: WesternEphemeris): ProgressedChart {
  const { natal, latitude, longitude, targetUtc, progression, settings, orbs } = options;
  const days = progressedDays(natal.meta.utc, targetUtc, progression);
  const sourceJulianDay = progressedSourceJulianDay(natal.meta.julianDay, days);
  const angleJulianDay = naibodAngleJulianDay(natal.meta.julianDay, days);

  const points: DerivedPoint[] = PLANETS.map((id) => {
    const state = eph.body(sourceJulianDay, id);
    return { id, kind: "planet" as const, longitude: state.longitude, latitude: state.latitude, speed: state.speed };
  });

  const node = eph.body(sourceJulianDay, settings.node === "true" ? "trueNode" : "meanNode");
  points.push({ id: "northNode", kind: "node", longitude: node.longitude, latitude: node.latitude, speed: node.speed });
  points.push({
    id: "southNode",
    kind: "node",
    longitude: node.longitude + 180,
    latitude: -node.latitude,
    speed: node.speed,
  });
  const lilith = eph.body(sourceJulianDay, "meanLilith");
  points.push({
    id: "lilith",
    kind: "point",
    longitude: lilith.longitude,
    latitude: lilith.latitude,
    speed: lilith.speed,
  });

  // ---- 軸點與宮頭 ----
  let houses: DerivedHouses | null = null;
  if (natal.houses) {
    const obliquity = natal.meta.obliquity;
    const used = resolveHouseSystem(settings.houseSystem, latitude, obliquity);
    const state = eph.houses(angleJulianDay, latitude, longitude, used);
    // 軸點的速度：前後各半個推運日的差，單位是「每推運日幾度」
    const before = eph.houses(naibodAngleJulianDay(natal.meta.julianDay, days - 0.5), latitude, longitude, used);
    const after = eph.houses(naibodAngleJulianDay(natal.meta.julianDay, days + 0.5), latitude, longitude, used);
    const rate = (a: number, b: number) => {
      const d = norm360(b - a);
      return d > 180 ? d - 360 : d;
    };
    const ascSpeed = rate(before.ascendant, after.ascendant);
    const mcSpeed = rate(before.mc, after.mc);

    houses = {
      requested: settings.houseSystem,
      used,
      cusps: state.cusps,
      ascendant: state.ascendant,
      mc: state.mc,
      vertex: state.vertex,
    };

    const sun = points[0];
    const moon = points[1];
    const isDay = isSunAboveHorizon(sun.longitude, state.ascendant);
    points.push({
      id: "fortune",
      kind: "point",
      longitude: fortuneLongitude(state.ascendant, sun.longitude, moon.longitude, isDay),
      latitude: 0,
      speed: ascSpeed + (isDay ? 1 : -1) * (moon.speed - sun.speed),
    });
    const angleLongitudes: Record<string, number> = {
      asc: state.ascendant,
      mc: state.mc,
      dsc: state.ascendant + 180,
      ic: state.mc + 180,
    };
    for (const id of ANGLE_IDS) {
      points.push({
        id,
        kind: "angle",
        longitude: angleLongitudes[id],
        latitude: 0,
        speed: id === "asc" || id === "dsc" ? ascSpeed : mcSpeed,
      });
    }
  }

  const chart = buildDerivedChart({
    points,
    houses,
    orbs,
    natal,
    utc: targetUtc,
    julianDay: sourceJulianDay,
  });

  return { progression, targetUtc, days, sourceJulianDay, angleJulianDay, chart };
}
