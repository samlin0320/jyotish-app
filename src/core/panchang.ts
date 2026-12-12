// SPDX-License-Identifier: AGPL-3.0-only
// Panchang 五支：Vara、Tithi、Nakshatra、Yoga、Karana。
import { NAKSHATRA_SPAN } from "./constants";
import type { Ephemeris } from "./ephemeris";
import { julianDayToUtc, offsetMinutesAt, utcToJulianDay } from "./time";
import type { PanchangFacts } from "./types";
import { nakshatraOf, norm360 } from "./zodiac";

/** 1 到 30。日月黃經差每 12 度一個 */
export function tithiOf(sunLongitude: number, moonLongitude: number): number {
  return Math.floor(norm360(moonLongitude - sunLongitude) / 12) + 1;
}

/** 0 到 26。日月恆星黃經和每 13°20′ 一個 */
export function nityaYogaOf(sunLongitude: number, moonLongitude: number): number {
  return Math.min(26, Math.floor(norm360(sunLongitude + moonLongitude) / NAKSHATRA_SPAN));
}

/** 半 Tithi 序號，0 到 59 */
export function karanaIndexOf(sunLongitude: number, moonLongitude: number): number {
  return Math.floor(norm360(moonLongitude - sunLongitude) / 6);
}

/**
 * Karana 名稱序號：
 * 0 到 6 為七個循環的 Karana（Bava、Balava、Kaulava、Taitila、Gara、Vanija、Vishti），
 * 7 到 10 為四個固定的 Karana（Shakuni、Chatushpada、Naga、Kimstughna）。
 */
export function karanaNameIndex(karanaIndex: number): number {
  if (karanaIndex === 0) return 10;
  if (karanaIndex >= 57) return karanaIndex - 50;
  return (karanaIndex - 1) % 7;
}

export interface PanchangInput {
  utc: number;
  tzId: string;
  /** 出生時刻實際採用的時差（分鐘）；沒有給就照時區資料 */
  offsetMinutes?: number;
  latitude: number;
  longitude: number;
  sunLongitude: number;
  moonLongitude: number;
}

export function computePanchang(input: PanchangInput, eph: Ephemeris): PanchangFacts {
  const { utc, tzId, latitude, longitude, sunLongitude, moonLongitude } = input;

  // 找出當地日期的午夜，從那裡往後找當天的日出
  const offsetMs = (input.offsetMinutes ?? offsetMinutesAt(utc, tzId)) * 60_000;
  const localMs = utc + offsetMs;
  const localMidnightUtc = Math.floor(localMs / 86_400_000) * 86_400_000 - offsetMs;
  const civilWeekday = new Date(localMs).getUTCDay();

  const sunriseJd = eph.nextSunrise(utcToJulianDay(localMidnightUtc), latitude, longitude);
  const sunrise = sunriseJd === null ? null : julianDayToUtc(sunriseJd);
  let sunset: number | null = null;
  if (sunriseJd !== null) {
    const sunsetJd = eph.nextSunset(sunriseJd, latitude, longitude);
    sunset = sunsetJd === null ? null : julianDayToUtc(sunsetJd);
  }

  // Vara 以日出為一日之始：日出前出生算前一天
  let vara = civilWeekday;
  if (sunrise !== null && utc < sunrise) vara = (civilWeekday + 6) % 7;

  const karanaIndex = karanaIndexOf(sunLongitude, moonLongitude);
  return {
    vara,
    varaBySunrise: sunrise !== null,
    tithi: tithiOf(sunLongitude, moonLongitude),
    nakshatra: nakshatraOf(moonLongitude).index,
    yoga: nityaYogaOf(sunLongitude, moonLongitude),
    karanaIndex,
    karana: karanaNameIndex(karanaIndex),
    sunrise,
    sunset,
  };
}
