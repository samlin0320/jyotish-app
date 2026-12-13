// SPDX-License-Identifier: AGPL-3.0-only
// 希臘十年（δεκαετηρίς，decennials）：瓦倫斯的時主星法。
// 一輪「十年」其實是 129 個月，也就是 10 年 9 個月；七顆行星依序掌管其中一段，
// 每顆分到的月數剛好等於它的「小年數」（19、25、20、8、15、12、30，相加 129）。
//
// 規則是從參考來源的示範盤歸納出來的，三輪獨立驗證全對（見 handover 筆記）：
// - 起運星：晝生盤從太陽起，夜生盤從月亮起（該站的選項寫「起運算法-晝日夜月」）。
// - 次序：**迦勒底星序**，從起運星接著往下數（該站的選項就叫「迦勒底星序」）。
// - 一個月固定 30 日，一年固定 360 日，所以一輪 3870 日。
// - 下一輪的主星換成迦勒底星序的下一顆，子期也從它重新起算。
import { CHALDEAN_ORDER } from "@/western/constants";
import type { PlanetId } from "@/western/types";

/** 古典的「小年數」。相加等於 129 */
export const MINOR_YEARS: Record<DecennialLord, number> = {
  sun: 19,
  moon: 25,
  mercury: 20,
  venus: 8,
  mars: 15,
  jupiter: 12,
  saturn: 30,
};

export type DecennialLord = Extract<
  PlanetId,
  "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn"
>;

/** 一個月固定 30 日 */
export const DECENNIAL_MONTH_DAYS = 30;
/** 一年固定 360 日 */
export const DECENNIAL_YEAR_DAYS = 360;
/** 一輪的總月數，等於七顆星小年數的和 */
export const DECENNIAL_MONTHS = 129;

const DAY_MS = 86_400_000;

/** 迦勒底星序，由土星起算 */
export const DECENNIAL_ORDER: readonly DecennialLord[] = CHALDEAN_ORDER as readonly DecennialLord[];

/** 從某顆星起算的迦勒底星序，七顆一輪 */
export function orderFrom(lord: DecennialLord): DecennialLord[] {
  const at = DECENNIAL_ORDER.indexOf(lord);
  return Array.from({ length: 7 }, (_, i) => DECENNIAL_ORDER[(at + i) % 7]);
}

/** 迦勒底星序裡的下一顆 */
export function nextLord(lord: DecennialLord): DecennialLord {
  const at = DECENNIAL_ORDER.indexOf(lord);
  return DECENNIAL_ORDER[(at + 1) % 7];
}

/** 晝生盤從太陽起，夜生盤從月亮起 */
export function startingLord(isDayChart: boolean): DecennialLord {
  return isDayChart ? "sun" : "moon";
}

export interface DecennialSubPeriod {
  lord: DecennialLord;
  /** 這一段的月數，等於該星的小年數 */
  months: number;
  startUtc: number;
  endUtc: number;
  /** 以 360 日年計的年紀 */
  startAge: number;
  endAge: number;
}

export interface DecennialPeriod {
  /** 這一輪的主星 */
  lord: DecennialLord;
  index: number;
  startUtc: number;
  endUtc: number;
  startAge: number;
  endAge: number;
  subPeriods: DecennialSubPeriod[];
}

/** 以 360 日年計，從出生到某一刻是幾歲 */
export function decennialAge(birthUtc: number, atUtc: number): number {
  return (atUtc - birthUtc) / (DECENNIAL_YEAR_DAYS * DAY_MS);
}

/**
 * 從出生起算的各輪十年，直到超過上限年歲。
 * 每一輪 129 個月，內含七段子期，子期長度就是該星的小年數（月）。
 */
export function decennials(birthUtc: number, isDayChart: boolean, maxAge: number): DecennialPeriod[] {
  const periods: DecennialPeriod[] = [];
  let lord = startingLord(isDayChart);
  let cursor = birthUtc;

  for (let index = 0; index < 200; index += 1) {
    const startAge = decennialAge(birthUtc, cursor);
    if (startAge > maxAge) break;

    const subPeriods: DecennialSubPeriod[] = [];
    let subCursor = cursor;
    for (const sub of orderFrom(lord)) {
      const months = MINOR_YEARS[sub];
      const end = subCursor + months * DECENNIAL_MONTH_DAYS * DAY_MS;
      subPeriods.push({
        lord: sub,
        months,
        startUtc: subCursor,
        endUtc: end,
        startAge: decennialAge(birthUtc, subCursor),
        endAge: decennialAge(birthUtc, end),
      });
      subCursor = end;
    }

    periods.push({
      lord,
      index,
      startUtc: cursor,
      endUtc: subCursor,
      startAge,
      endAge: decennialAge(birthUtc, subCursor),
      subPeriods,
    });
    cursor = subCursor;
    lord = nextLord(lord);
  }

  return periods;
}

export interface ActiveDecennial {
  period: DecennialPeriod;
  subPeriod: DecennialSubPeriod;
}

/** 某一刻落在哪一輪的哪一段 */
export function activeDecennial(periods: DecennialPeriod[], atUtc: number): ActiveDecennial | null {
  for (const period of periods) {
    if (atUtc < period.startUtc || atUtc >= period.endUtc) continue;
    for (const subPeriod of period.subPeriods) {
      if (atUtc >= subPeriod.startUtc && atUtc < subPeriod.endUtc) return { period, subPeriod };
    }
  }
  return null;
}
