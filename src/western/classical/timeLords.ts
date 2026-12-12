// SPDX-License-Identifier: AGPL-3.0-only
// 時間主星：法達（Firdaria）與小限（annual profection）。兩者都只做時間段的切分與主星推算，不做吉凶判斷。
//
// 採用的流派：
// - 法達：波斯傳統（Abu Ma'shar、Abū Bakr 一系，Ben Dykes 譯本與 Lilly《Christian Astrology》所載的那一份）。
//   日生盤順序 日 10、金 8、水 13、月 9、土 11、木 12、火 7，夜生盤由月亮起算 月 9、土 11、木 12、火 7、
//   日 10、金 8、水 13；兩者最後都接北交點 3 年與南交點 2 年，合計 75 年。
//   七顆行星的大期各自均分成七個次期，由大期主星自己起算，依同一個行星循環往下輪；
//   兩個交點的期間依傳統不分次期。
// - 年長：法達用 365.25 日的朱利安年（波斯傳統的做法）。
// - 小限：一年走一個星座（一宮），由上升起算；年主星為小限所在星座的古典守護星。
//   年、月、日三層都是等分：一年 12 等分為「月」，一個月再 12 等分為「日」，每一等分往前推一個星座。
//   年的起點用 365.2421988 日的平回歸年推算，和真正的太陽返照相差不到一天（介面上會註明）。
import { SIGN_RULERS } from "@/western/constants";
import type { PlanetId } from "@/western/types";

/** 法達用的朱利安年（日） */
export const FIRDARIA_YEAR_DAYS = 365.25;
/** 小限用的平回歸年（日） */
export const PROFECTION_YEAR_DAYS = 365.2421988;
const DAY_MS = 86_400_000;

/** 法達只用七顆古典行星與兩個交點 */
export type FirdariaPlanet = Extract<PlanetId, "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn">;
export type FirdariaLord = FirdariaPlanet | "northNode" | "southNode";

export interface FirdariaStep {
  lord: FirdariaLord;
  years: number;
}

/** 次期輪替用的行星循環（日生盤順序，首尾相接） */
export const FIRDARIA_CYCLE: readonly FirdariaPlanet[] = ["sun", "venus", "mercury", "moon", "saturn", "jupiter", "mars"];

/** 各行星的法達年數 */
export const FIRDARIA_YEARS: Record<FirdariaLord, number> = {
  sun: 10,
  venus: 8,
  mercury: 13,
  moon: 9,
  saturn: 11,
  jupiter: 12,
  mars: 7,
  northNode: 3,
  southNode: 2,
};

/** 交點的期間不分次期，所以要分得出來是不是行星 */
export function isFirdariaPlanet(lord: FirdariaLord): lord is FirdariaPlanet {
  return lord !== "northNode" && lord !== "southNode";
}

function orderFrom(start: FirdariaPlanet): FirdariaStep[] {
  const at = FIRDARIA_CYCLE.indexOf(start);
  const planets = Array.from({ length: 7 }, (_, i) => FIRDARIA_CYCLE[(at + i) % 7]);
  const steps: FirdariaStep[] = planets.map((lord) => ({ lord, years: FIRDARIA_YEARS[lord] }));
  steps.push({ lord: "northNode", years: FIRDARIA_YEARS.northNode });
  steps.push({ lord: "southNode", years: FIRDARIA_YEARS.southNode });
  return steps;
}

/** 日生盤的法達順序 */
export const FIRDARIA_DAY_ORDER: readonly FirdariaStep[] = orderFrom("sun");
/** 夜生盤的法達順序 */
export const FIRDARIA_NIGHT_ORDER: readonly FirdariaStep[] = orderFrom("moon");

export function firdariaOrder(isDayChart: boolean): readonly FirdariaStep[] {
  return isDayChart ? FIRDARIA_DAY_ORDER : FIRDARIA_NIGHT_ORDER;
}

export interface FirdariaSubPeriod {
  lord: FirdariaLord;
  subLord: FirdariaLord;
  startUtc: number;
  endUtc: number;
  years: number;
}

export interface FirdariaPeriod {
  lord: FirdariaLord;
  years: number;
  startUtc: number;
  endUtc: number;
  /** 交點的期間不分次期，這時為空陣列 */
  subPeriods: FirdariaSubPeriod[];
}

/** 從出生時刻排出整串法達（75 年） */
export function firdariaPeriods(birthUtc: number, isDayChart: boolean): FirdariaPeriod[] {
  const order = firdariaOrder(isDayChart);
  const periods: FirdariaPeriod[] = [];
  let cursor = birthUtc;
  for (const step of order) {
    const length = step.years * FIRDARIA_YEAR_DAYS * DAY_MS;
    const startUtc = cursor;
    const endUtc = cursor + length;
    const subPeriods: FirdariaSubPeriod[] = [];
    if (isFirdariaPlanet(step.lord)) {
      const at = FIRDARIA_CYCLE.indexOf(step.lord);
      const subLength = length / 7;
      for (let i = 0; i < 7; i += 1) {
        subPeriods.push({
          lord: step.lord,
          subLord: FIRDARIA_CYCLE[(at + i) % 7],
          startUtc: startUtc + i * subLength,
          endUtc: startUtc + (i + 1) * subLength,
          years: step.years / 7,
        });
      }
    }
    periods.push({ lord: step.lord, years: step.years, startUtc, endUtc, subPeriods });
    cursor = endUtc;
  }
  return periods;
}

export interface FirdariaActive {
  period: FirdariaPeriod;
  sub: FirdariaSubPeriod | null;
}

/** 某個時刻落在哪一段法達；超出 75 年時為 null */
export function activeFirdaria(periods: FirdariaPeriod[], atUtc: number): FirdariaActive | null {
  const period = periods.find((p) => atUtc >= p.startUtc && atUtc < p.endUtc);
  if (!period) return null;
  const sub = period.subPeriods.find((s) => atUtc >= s.startUtc && atUtc < s.endUtc) ?? null;
  return { period, sub };
}

export interface ProfectionLevel {
  /** 這一層的序號：年為足歲，月與日為 0 到 11 */
  index: number;
  /** 由上升起算的宮位，1 到 12 */
  house: number;
  /** 小限所在星座，0 = 牡羊 */
  sign: number;
  /** 該星座的古典守護星 */
  lord: PlanetId;
  startUtc: number;
  endUtc: number;
}

export interface ProfectionNow {
  year: ProfectionLevel;
  month: ProfectionLevel;
  day: ProfectionLevel;
}

function level(index: number, ascSign: number, offset: number, startUtc: number, endUtc: number): ProfectionLevel {
  const sign = (((ascSign + offset) % 12) + 12) % 12;
  return {
    index,
    house: (((offset % 12) + 12) % 12) + 1,
    sign,
    lord: SIGN_RULERS[sign],
    startUtc,
    endUtc,
  };
}

/** 第 age 個小限年（足歲 age 的那一年） */
export function profectionYear(birthUtc: number, ascSign: number, age: number): ProfectionLevel {
  const yearMs = PROFECTION_YEAR_DAYS * DAY_MS;
  const startUtc = birthUtc + age * yearMs;
  return level(age, ascSign, age, startUtc, startUtc + yearMs);
}

/** 連續幾個小限年 */
export function profectionYears(birthUtc: number, ascSign: number, fromAge: number, count: number): ProfectionLevel[] {
  return Array.from({ length: count }, (_, i) => profectionYear(birthUtc, ascSign, fromAge + i));
}

/** 某個時刻的年、月、日三層小限；出生之前回傳 null */
export function profectionAt(birthUtc: number, ascSign: number, atUtc: number): ProfectionNow | null {
  if (atUtc < birthUtc) return null;
  const yearMs = PROFECTION_YEAR_DAYS * DAY_MS;
  const age = Math.floor((atUtc - birthUtc) / yearMs);
  const year = profectionYear(birthUtc, ascSign, age);

  const monthMs = yearMs / 12;
  const monthIndex = Math.min(11, Math.floor((atUtc - year.startUtc) / monthMs));
  const monthStart = year.startUtc + monthIndex * monthMs;
  // 月的小限由年的小限星座再往前推 monthIndex 個星座
  const month = level(monthIndex, ascSign, age + monthIndex, monthStart, monthStart + monthMs);

  const dayMs = monthMs / 12;
  const dayIndex = Math.min(11, Math.floor((atUtc - monthStart) / dayMs));
  const dayStart = monthStart + dayIndex * dayMs;
  const day = level(dayIndex, ascSign, age + monthIndex + dayIndex, dayStart, dayStart + dayMs);

  return { year, month, day };
}

/** 一個小限年裡的十二個「月」 */
export function profectionMonths(year: ProfectionLevel, ascSign: number): ProfectionLevel[] {
  const monthMs = (year.endUtc - year.startUtc) / 12;
  return Array.from({ length: 12 }, (_, i) =>
    level(i, ascSign, year.index + i, year.startUtc + i * monthMs, year.startUtc + (i + 1) * monthMs),
  );
}
