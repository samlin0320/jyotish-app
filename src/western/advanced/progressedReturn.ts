// SPDX-License-Identifier: AGPL-3.0-only
// 次限日返（progressed solar return）：把次限推運與太陽返照合起來的年度盤。
//
// **採用的定義（重要，請看）**：先用次限推運把太陽推到目標日期，得到「次限太陽」的黃經；
// 再找行運太陽回到那個度數的時刻，以該時刻起一張盤。因為次限太陽每年約前進 1°，
// 而行運太陽每日約走 1°，所以這張盤比一般的太陽返照每年晚大約「年紀」那麼多天。
//
// 參考來源那一頁只看得到「返照時間」顯示出生時刻，分不出它用的是這個定義還是
// 「次限太陽回到本命太陽」那個（週期約 360 年）。兩種定義在 0 歲都會得到出生時刻，
// 所以單一個觀察值無法分辨。本程式採上面這個定義，頁面上也寫明，
// **不要當成已經和參考來源核對過**。
import { TROPICAL_YEAR_DAYS, progressedDays, progressedSourceJulianDay } from "@/western/kinds/progressed";
import { findReturnMoment, type ReturnMoment } from "@/western/returns";
import type { WesternEphemeris } from "@/western/ephemeris";
import type { WesternChart } from "@/western/types";

export interface ProgressedReturnOptions {
  natal: WesternChart;
  /** 要看哪一年：取這個時刻往前一個回歸年之內的那一次返照 */
  targetUtc: number;
}

export interface ProgressedReturnResult {
  /** 次限太陽的黃經（推到目標日期） */
  progressedSunLongitude: number;
  /** 本命太陽的黃經 */
  natalSunLongitude: number;
  /** 次限太陽比本命太陽多走的度數 */
  progressedArc: number;
  /** 次限日返時刻 */
  moment: ReturnMoment;
  /** 同一年的一般太陽返照時刻，拿來對照 */
  ordinary: ReturnMoment;
  /** 次限日返比一般太陽返照晚幾天 */
  offsetDays: number;
  /** 推運日數 */
  progressionDays: number;
}

const DAY_MS = 86_400_000;

/** 本命太陽的黃經 */
function natalSunOf(natal: WesternChart): number {
  const sun = natal.points.find((p) => p.id === "sun");
  if (!sun) throw new Error("本命盤裡找不到太陽");
  return sun.longitude;
}

/**
 * 次限太陽的黃經：把本命盤依次限推運推到目標時刻之後，太陽所在的度數。
 * 只要太陽一顆，所以不必算整張推運盤。
 */
export function progressedSunLongitude(
  eph: WesternEphemeris,
  natal: WesternChart,
  targetUtc: number,
): number {
  const days = progressedDays(natal.meta.utc, targetUtc, "secondary");
  return eph.body(progressedSourceJulianDay(natal.meta.julianDay, days), "sun").longitude;
}

/**
 * 次限日返的時刻。搜尋起點取目標時刻往前一個回歸年，
 * 所以得到的是「包含目標時刻的那一年」的返照。
 */
export function progressedSolarReturn(
  eph: WesternEphemeris,
  options: ProgressedReturnOptions,
): ProgressedReturnResult {
  const { natal, targetUtc } = options;
  const progressionDays = progressedDays(natal.meta.utc, targetUtc, "secondary");
  const progressed = progressedSunLongitude(eph, natal, targetUtc);
  const natalSun = natalSunOf(natal);

  // 先定出這一年的一般太陽返照，再從它往後找次限日返。
  // 次限太陽一定在本命太陽之前方，所以次限日返就落在同一年的太陽返照之後幾十天內。
  // 兩者若各自從同一個起點搜尋，會因為起點正好落在兩次返照之間而掉到不同年份去。
  // 搜尋起點取目標時刻往前一個回歸年，再往後挪四分之一日：
  // 太陽返照的間隔就是一個回歸年，起點若不挪，目標時刻本身是返照時刻時
  // （例如把目標設在出生當下）會剛好踩在前一次返照上，抓到前一年那一次。
  const targetJulianDay = natal.meta.julianDay + (targetUtc - natal.meta.utc) / DAY_MS;
  const searchFrom = targetJulianDay - TROPICAL_YEAR_DAYS + 0.25;
  const ordinary = findReturnMoment(eph, "solar", natalSun, searchFrom);
  // 退半天，讓推運弧為 0（出生當下）的情形也能收斂到同一刻
  const moment = findReturnMoment(eph, "solar", progressed, ordinary.julianDay - 0.5);

  return {
    progressedSunLongitude: progressed,
    natalSunLongitude: natalSun,
    progressedArc: ((progressed - natalSun) % 360 + 360) % 360,
    moment,
    ordinary,
    offsetDays: moment.julianDay - ordinary.julianDay,
    progressionDays,
  };
}
