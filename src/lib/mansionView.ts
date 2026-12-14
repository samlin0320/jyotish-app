// SPDX-License-Identifier: AGPL-3.0-only
// 星宿關係頁用的輔助：把命盤檔案的出生資料換成計算核心要的輸入，以及畫面上的名稱。
import type { Ephemeris } from "@/core/ephemeris";
import {
  DAY_MANSIONS,
  MANSIONS,
  WEEKDAY_PLANETS,
  mansionFacts,
  type LunarDate,
  type MansionBirth,
  type MansionDistance,
  type MansionFacts,
  type MansionMethod,
  type MansionOptions,
  type MansionSettings,
  type SolarTimeMode,
} from "@/core/jyotish/mansion";
import { birthZonedToUtc, parseLocalDateTime, utcToJulianDay } from "@/core/time";
import type { BirthInput } from "@/core/types";

export const MANSION_METHOD_LABEL: Record<MansionMethod, string> = {
  calendar: "宿曜經",
  newMoon: "宿曜經＋新月調節",
  tropical: "月亮回歸黃道",
  sidereal: "月亮恆星黃道",
};

/** 每種算法一句話的說明 */
export const MANSION_METHOD_NOTE: Record<MansionMethod, string> = {
  calendar: "《宿曜經》的月日法：農曆每個月的初一固定是某一宿，之後每天往下一宿。只看農曆幾月幾日。",
  newMoon: "同樣用月日法，但把新月實際發生的那一天當成初一；新月落在午夜前後時，會和曆書差一天。",
  tropical: "回歸黃道等分成二十七段，每段 13°20′，婁宿從白羊座 0° 起；看出生時月亮落在哪一段。",
  sidereal: "恆星黃道等分成二十七段，等同印度占星的月宿（Nakshatra）；歲差依設定頁的選擇。",
};

export const SOLAR_TIME_LABEL: Record<SolarTimeMode, string> = {
  true: "真太陽時",
  mean: "平太陽時",
  clock: "鐘面時間",
};

export const DISTANCE_LABEL: Record<MansionDistance, string> = {
  none: "命業胎",
  near: "近距離",
  mid: "中距離",
  far: "遠距離",
};

export const CYCLE_LABEL = ["命之九", "業之九", "胎之九"] as const;

const LUNAR_MONTH = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
const LUNAR_DAY_TENS = ["初", "十", "廿", "三"];
const LUNAR_DIGIT = ["十", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

/** 「農曆正月廿六」「農曆閏四月初一」 */
export function lunarDateText(date: LunarDate): string {
  let day: string;
  if (date.day === 10) day = "初十";
  else if (date.day === 20) day = "二十";
  else if (date.day === 30) day = "三十";
  else day = `${LUNAR_DAY_TENS[Math.floor(date.day / 10)]}${LUNAR_DIGIT[date.day % 10]}`;
  return `農曆${date.leap ? "閏" : ""}${LUNAR_MONTH[date.month - 1]}月${day}`;
}

/** 從 0 時起算的分鐘數 → 「16:24」 */
export function clockText(minutesOfDay: number): string {
  const hh = String(Math.floor(minutesOfDay / 60)).padStart(2, "0");
  const mm = String(minutesOfDay % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function mansionName(index: number): string {
  return `${MANSIONS[index]}宿`;
}

export function dayMansionName(index: number): string {
  return `${DAY_MANSIONS[index]}宿`;
}

export function weekdayPlanetName(weekday: number): string {
  return `${WEEKDAY_PLANETS[weekday]}曜`;
}

/** 命盤檔案的出生資料 → 計算核心的輸入。出生時間不明時以當地正午計算。 */
export function mansionBirthOf(birth: BirthInput): MansionBirth {
  const local = parseLocalDateTime(birth.localDateTime);
  if (birth.timePrecision === "unknown") {
    local.hour = 12;
    local.minute = 0;
    local.second = 0;
  }
  const zoned = birthZonedToUtc(local, birth.tzId, birth.ignoreDst === true);
  return {
    julianDay: utcToJulianDay(zoned.utc),
    latitude: birth.latitude,
    longitude: birth.longitude,
    utcOffsetMinutes: zoned.offsetMinutes,
  };
}

/** 一個人在四種算法下的結果（值日宿與本命曜四種算法都一樣） */
export type MansionFactsByMethod = Record<MansionMethod, MansionFacts>;

export function mansionFactsOfBirth(
  birth: BirthInput,
  options: MansionOptions,
  eph: Ephemeris,
  settings: MansionSettings,
): MansionFactsByMethod {
  const input = mansionBirthOf(birth);
  return {
    calendar: mansionFacts(input, "calendar", options, eph, settings),
    newMoon: mansionFacts(input, "newMoon", options, eph, settings),
    tropical: mansionFacts(input, "tropical", options, eph, settings),
    sidereal: mansionFacts(input, "sidereal", options, eph, settings),
  };
}
