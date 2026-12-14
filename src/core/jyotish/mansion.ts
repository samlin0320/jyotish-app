// SPDX-License-Identifier: AGPL-3.0-only
// 星宿關係（宿曜）：二十七宿的本命宿、值日宿、本命曜，以及兩個宿之間的「三九」關係。
//
// 出處：
// - 本命宿的月日法與「命、業、胎／榮衰安危成壞友親」的排法出自《宿曜經》
//   （不空譯《文殊師利菩薩及諸仙所說吉凶時日善惡宿曜經》）：每個農曆月的初一固定是某一宿，
//   之後每天往下一宿；二十七宿不含牛宿。
// - 「近、中、遠」距離是近代宿曜占星通行的分法，不在經文裡。
// - 值日宿是曆書上二十八宿（含牛宿）連續輪值的排法，與星期同步（角宿永遠是星期四）。
// - 農曆月日自己用星曆算：以東經 120° 的民用時（UTC+8）定日，朔日為初一，
//   含冬至的月是十一月，兩個冬至月之間有十三個月時，第一個不含中氣的月是閏月。
//
// 以下幾點查不到公開的定義，是依參考站畫面與說明歸納的，三筆示範盤沒有觸發不同的結果，尚未驗證：
// - 「新月調節」：把新月實際發生的那一天（依使用者選的時間制與子時算法）當成初一。
// - 閏月沿用前一個月的初一宿。
// - 值日宿與「子時換曜」的換日時刻跟著時間制與子時設定走。
import type { Ephemeris, SkyOptions } from "../ephemeris";
import type { AyanamsaId } from "../types";
import { norm360 } from "../zodiac";

/** 二十七宿，從婁宿起算（與 Ashwini 起算的 Nakshatra 序號一一對應） */
export const MANSIONS: readonly string[] = [
  "婁", "胃", "昴", "畢", "觜", "參", "井", "鬼", "柳",
  "星", "張", "翼", "軫", "角", "亢", "氐", "房", "心",
  "尾", "箕", "斗", "女", "虛", "危", "室", "壁", "奎",
];

/** 值日用的二十八宿，從角宿起算 */
export const DAY_MANSIONS: readonly string[] = [
  "角", "亢", "氐", "房", "心", "尾", "箕",
  "斗", "牛", "女", "虛", "危", "室", "壁",
  "奎", "婁", "胃", "昴", "畢", "觜", "參",
  "井", "鬼", "柳", "星", "張", "翼", "軫",
];

/** 七曜，依星期日到星期六 */
export const WEEKDAY_PLANETS: readonly string[] = ["日", "月", "火", "水", "木", "金", "土"];

/** 三九關係：位置 0 到 8 的名稱；第二輪的頭一個叫「業」、第三輪的頭一個叫「胎」 */
const RELATION_NAMES = ["命", "榮", "衰", "安", "危", "成", "壞", "友", "親"] as const;
export type RelationName = (typeof RELATION_NAMES)[number] | "業" | "胎";
export type MansionDistance = "none" | "near" | "mid" | "far";

export interface MansionRelation {
  /** 從自己的宿往下數到對方的宿，0 到 26 */
  position: number;
  name: RelationName;
  /** 第幾輪：0 = 命之九、1 = 業之九、2 = 胎之九 */
  cycle: 0 | 1 | 2;
  distance: MansionDistance;
}

/** 從 self 這一宿看 other 這一宿是什麼關係（兩者都是 MANSIONS 的序號） */
export function mansionRelation(self: number, other: number): MansionRelation {
  const position = (((other - self) % 27) + 27) % 27;
  const cycle = Math.floor(position / 9) as 0 | 1 | 2;
  const step = position % 9;
  const name: RelationName = step === 0 ? (["命", "業", "胎"] as const)[cycle] : RELATION_NAMES[step];
  const fromNearest = Math.min(position, 27 - position);
  let distance: MansionDistance;
  if (step === 0) distance = "none";
  else if (cycle === 1) distance = "far";
  else distance = fromNearest <= 4 ? "near" : "mid";
  return { position, name, cycle, distance };
}

/** 從某一宿看出去的整圈二十七宿 */
export function mansionWheel(self: number): { mansion: number; relation: MansionRelation }[] {
  return MANSIONS.map((_, i) => {
    const mansion = (self + i) % 27;
    return { mansion, relation: mansionRelation(self, mansion) };
  });
}

// ── 農曆月日 ──────────────────────────────────────────────

const SYNODIC_MONTH = 29.530588;
/** 農曆以東經 120° 的民用時定日 */
const CALENDAR_OFFSET_MINUTES = 480;
const TROPICAL: SkyOptions = { zodiac: "tropical" };

export interface LunarDate {
  /** 1 到 12 */
  month: number;
  /** 初一 = 1 */
  day: number;
  leap: boolean;
}

/** 儒略日（UT）加上時差之後落在哪一個民用日（儒略日數，中午換號的整數） */
function dayNumber(julianDayUt: number, offsetMinutes: number): number {
  return Math.floor(julianDayUt + 0.5 + offsetMinutes / 1440);
}

/** 某個民用日 0 時的儒略日（UT） */
function dayStart(day: number, offsetMinutes: number): number {
  return day - 0.5 - offsetMinutes / 1440;
}

function sunTropical(eph: Ephemeris, jd: number): number {
  return eph.sky(jd, "lahiri", "mean", TROPICAL).bodies.sun.longitude;
}

/** 距離 jd 最近的一次朔（日月黃經相等）的時刻 */
function newMoonNear(eph: Ephemeris, jd: number): number {
  let t = jd;
  for (let i = 0; i < 8; i++) {
    const { sun, moon } = eph.sky(t, "lahiri", "mean", TROPICAL).bodies;
    const gap = ((norm360(moon.longitude - sun.longitude) + 180) % 360) - 180;
    const step = gap / (moon.speed - sun.speed);
    t -= step;
    if (Math.abs(step) < 1e-6) break;
  }
  return t;
}

/** jd 當下或之前最近的一次朔 */
function newMoonAtOrBefore(eph: Ephemeris, jd: number): number {
  const { sun, moon } = eph.sky(jd, "lahiri", "mean", TROPICAL).bodies;
  const age = norm360(moon.longitude - sun.longitude) / (moon.speed - sun.speed);
  const t = newMoonNear(eph, jd - age);
  return t <= jd ? t : newMoonNear(eph, t - SYNODIC_MONTH);
}

/** 朔日的日數（UTC+8） */
function monthStartOnOrBefore(eph: Ephemeris, day: number): number {
  const endOfDay = dayStart(day + 1, CALENDAR_OFFSET_MINUTES) - 1e-6;
  return dayNumber(newMoonAtOrBefore(eph, endOfDay), CALENDAR_OFFSET_MINUTES);
}

function nextMonthStart(eph: Ephemeris, start: number): number {
  return dayNumber(newMoonNear(eph, dayStart(start, CALENDAR_OFFSET_MINUTES) + 0.5 + SYNODIC_MONTH), CALENDAR_OFFSET_MINUTES);
}

function previousMonthStart(eph: Ephemeris, start: number): number {
  return dayNumber(newMoonNear(eph, dayStart(start, CALENDAR_OFFSET_MINUTES) + 0.5 - SYNODIC_MONTH), CALENDAR_OFFSET_MINUTES);
}

/** 這個月（start 到 end 的前一天）裡有沒有中氣；solstice 為真時只問有沒有冬至 */
function hasPrincipalTerm(eph: Ephemeris, start: number, end: number, solstice = false): boolean {
  const a = sunTropical(eph, dayStart(start, CALENDAR_OFFSET_MINUTES));
  const b = sunTropical(eph, dayStart(end, CALENDAR_OFFSET_MINUTES));
  if (solstice) return norm360(a - 270) > 180 && norm360(b - 270) < 180;
  return Math.floor(a / 30) !== Math.floor(b / 30);
}

/** 民用日（UTC+8 的儒略日數）對應的農曆月日 */
export function lunarDateOfDay(day: number, eph: Ephemeris): LunarDate {
  const start = monthStartOnOrBefore(eph, day);
  // 往回找到含冬至的那個月（十一月）
  let anchor = start;
  let anchorEnd = nextMonthStart(eph, anchor);
  let back = 0;
  while (!hasPrincipalTerm(eph, anchor, anchorEnd, true)) {
    anchorEnd = anchor;
    anchor = previousMonthStart(eph, anchor);
    if (++back > 13) throw new Error("找不到冬至所在的農曆月");
  }
  // 從十一月往後排到下一個十一月
  const months: { start: number; end: number }[] = [{ start: anchor, end: anchorEnd }];
  for (let i = 0; i < 13; i++) {
    const s = months[months.length - 1].end;
    const m = { start: s, end: nextMonthStart(eph, s) };
    if (hasPrincipalTerm(eph, m.start, m.end, true)) break;
    months.push(m);
  }
  const leapIndex = months.length === 13 ? months.findIndex((m, i) => i > 0 && !hasPrincipalTerm(eph, m.start, m.end)) : -1;
  const index = months.findIndex((m) => m.start === start);
  if (index < 0) throw new Error("農曆月份推算失敗");
  const shift = leapIndex > 0 && index >= leapIndex ? 1 : 0;
  const month = ((10 + index - shift) % 12) + 1;
  return { month, day: day - start + 1, leap: index === leapIndex };
}

// ── 時間制 ────────────────────────────────────────────────

/** 定「哪一天、幾點」用的時間：真太陽時、平太陽時（只修正經度）或當地的鐘面時間 */
export type SolarTimeMode = "true" | "mean" | "clock";
export const SOLAR_TIME_MODES: SolarTimeMode[] = ["true", "mean", "clock"];

/** 本命宿的四種算法 */
export type MansionMethod = "calendar" | "newMoon" | "tropical" | "sidereal";
export const MANSION_METHODS: MansionMethod[] = ["calendar", "newMoon", "tropical", "sidereal"];

export interface MansionOptions {
  solarTime: SolarTimeMode;
  /** 區分早晚子時：23 點到 24 點仍算當天（關掉的話 23 點起算隔天） */
  lateZiSameDay: boolean;
  /** 值日輪到牛宿時當成哪一宿（二十七宿沒有牛宿） */
  oxAs: "女" | "斗";
  /** 本命曜以日出為一天的開始；關掉的話跟著日期換 */
  weekdayFromSunrise: boolean;
}

export const DEFAULT_MANSION_OPTIONS: MansionOptions = {
  solarTime: "true",
  lateZiSameDay: true,
  oxAs: "女",
  weekdayFromSunrise: true,
};

export interface MansionBirth {
  /** 出生時刻的儒略日（UT） */
  julianDay: number;
  latitude: number;
  /** 東經為正 */
  longitude: number;
  /** 出生當時鐘面時間與 UTC 的時差（分鐘） */
  utcOffsetMinutes: number;
}

/** 均時差（真太陽時減平太陽時），單位分鐘；精確到幾秒 */
export function equationOfTimeMinutes(julianDayUt: number, eph: Ephemeris): number {
  const centuries = (julianDayUt - 2451545) / 36525;
  const meanLongitude = norm360(280.46646 + 36000.76983 * centuries + 0.0003032 * centuries * centuries);
  const obliquity = ((23.439291 - 0.0130042 * centuries) * Math.PI) / 180;
  const lambda = (sunTropical(eph, julianDayUt) * Math.PI) / 180;
  const rightAscension = norm360((Math.atan2(Math.cos(obliquity) * Math.sin(lambda), Math.cos(lambda)) * 180) / Math.PI);
  const degrees = ((norm360(meanLongitude - 0.0057183 - rightAscension) + 180) % 360) - 180;
  return degrees * 4;
}

/** 指定時間制下，某個時刻與 UTC 的時差（分鐘） */
export function solarOffsetMinutes(julianDayUt: number, birth: MansionBirth, mode: SolarTimeMode, eph: Ephemeris): number {
  if (mode === "clock") return birth.utcOffsetMinutes;
  const mean = birth.longitude * 4;
  return mode === "mean" ? mean : mean + equationOfTimeMinutes(julianDayUt, eph);
}

// ── 本命宿、值日宿、本命曜 ───────────────────────────────

/** 農曆各月初一的宿（MANSIONS 的序號）：正月室、二月奎、三月胃……十二月虛 */
const MONTH_FIRST_MANSION = [24, 26, 1, 3, 5, 7, 10, 13, 15, 17, 20, 22];
const MANSION_SPAN = 360 / 27;
/** 值日宿的基準：儒略日數 2451605（西元 2000 年 3 月 1 日，星期三）是參宿 */
const DAY_MANSION_EPOCH = 2451605;
const DAY_MANSION_AT_EPOCH = 20;

/** 農曆月日對應的宿（月日法） */
export function mansionOfLunarDate(date: LunarDate): number {
  return (MONTH_FIRST_MANSION[date.month - 1] + date.day - 1) % 27;
}

/** 黃經對應的宿：黃道等分成二十七段，婁宿從 0° 起 */
export function mansionOfLongitude(longitude: number): number {
  return Math.floor(norm360(longitude) / MANSION_SPAN) % 27;
}

/** 某個民用日的值日宿（DAY_MANSIONS 的序號） */
export function dayMansionOfDay(day: number): number {
  return (((day - DAY_MANSION_EPOCH + DAY_MANSION_AT_EPOCH) % 28) + 28) % 28;
}

/** 民用日是星期幾：0 = 星期日 */
function weekdayOfDay(day: number): number {
  return (((day + 1) % 7) + 7) % 7;
}

export interface MansionSettings {
  ayanamsa: AyanamsaId;
  customAyanamsa?: number;
}

export interface MansionFacts {
  method: MansionMethod;
  /** 本命宿（MANSIONS 的序號） */
  natal: number;
  /** 月日法用到的農曆月日；用月亮黃經的兩種算法也附上，供顯示 */
  lunar: LunarDate;
  /** 依時間制換算後的時刻，從 0 時起算的分鐘數 */
  minutesOfDay: number;
  /** 值日宿（DAY_MANSIONS 的序號，含牛宿） */
  dayMansion: number;
  /** 值日宿換到二十七宿裡的序號（牛宿依設定當成女宿或斗宿） */
  dayMansionIn27: number;
  /** 本命曜：0 = 日曜 到 6 = 土曜 */
  weekday: number;
}

/** 依時間制與子時設定，某個時刻落在哪一個民用日 */
function localDay(jd: number, birth: MansionBirth, options: MansionOptions, eph: Ephemeris): number {
  const shift = options.lateZiSameDay ? 0 : 60;
  return dayNumber(jd, solarOffsetMinutes(jd, birth, options.solarTime, eph) + shift);
}

function natalWeekday(birth: MansionBirth, options: MansionOptions, eph: Ephemeris, today: number): number {
  if (!options.weekdayFromSunrise) return weekdayOfDay(today);
  // 找出生之前最近的一次日出；星期看那次日出所在的日子
  let rise = eph.nextSunrise(birth.julianDay - 1.05, birth.latitude, birth.longitude);
  if (rise === null || rise > birth.julianDay) return weekdayOfDay(today);
  for (let i = 0; i < 3; i++) {
    const next = eph.nextSunrise(rise + 0.5, birth.latitude, birth.longitude);
    if (next === null || next > birth.julianDay) break;
    rise = next;
  }
  return weekdayOfDay(dayNumber(rise, birth.longitude * 4));
}

/** 新月調節：新月實際發生的那一天（依使用者的時間制與子時設定）當成初一 */
function newMoonLunarDate(birth: MansionBirth, options: MansionOptions, eph: Ephemeris, today: number): LunarDate {
  let moon = newMoonAtOrBefore(eph, birth.julianDay + 1.5);
  while (localDay(moon, birth, options, eph) > today) moon = newMoonNear(eph, moon - SYNODIC_MONTH);
  const standard = lunarDateOfDay(dayNumber(moon, CALENDAR_OFFSET_MINUTES), eph);
  return { month: standard.month, leap: standard.leap, day: today - localDay(moon, birth, options, eph) + 1 };
}

/** 一個人的本命宿、值日宿與本命曜 */
export function mansionFacts(
  birth: MansionBirth,
  method: MansionMethod,
  options: MansionOptions,
  eph: Ephemeris,
  settings: MansionSettings = { ayanamsa: "lahiri" },
): MansionFacts {
  const jd = birth.julianDay;
  const offset = solarOffsetMinutes(jd, birth, options.solarTime, eph);
  const today = localDay(jd, birth, options, eph);
  // 四捨五入到分鐘；23:59:30 之後不進位到隔天的 00:00（日期還沒換），停在 23:59
  const exactMinutes = (jd + 0.5) * 1440 + offset;
  const roundedMinutes = Math.round(exactMinutes);
  const sameDay = Math.floor(roundedMinutes / 1440) === Math.floor(exactMinutes / 1440);
  const minutesOfDay = sameDay ? ((roundedMinutes % 1440) + 1440) % 1440 : 1439;
  const lunar = method === "newMoon" ? newMoonLunarDate(birth, options, eph, today) : lunarDateOfDay(today, eph);

  let natal: number;
  if (method === "tropical") {
    natal = mansionOfLongitude(eph.sky(jd, "lahiri", "mean", TROPICAL).bodies.moon.longitude);
  } else if (method === "sidereal") {
    const sky = eph.sky(jd, settings.ayanamsa, "mean", { zodiac: "sidereal", customAyanamsa: settings.customAyanamsa });
    natal = mansionOfLongitude(sky.bodies.moon.longitude);
  } else {
    natal = mansionOfLunarDate(lunar);
  }

  const dayMansion = dayMansionOfDay(today);
  const dayName = DAY_MANSIONS[dayMansion] === "牛" ? options.oxAs : DAY_MANSIONS[dayMansion];
  return {
    method,
    natal,
    lunar,
    minutesOfDay,
    dayMansion,
    dayMansionIn27: MANSIONS.indexOf(dayName),
    weekday: natalWeekday(birth, options, eph, today),
  };
}

export interface MansionPair {
  /** 從甲的宿看乙 */
  aSeesB: MansionRelation;
  /** 從乙的宿看甲 */
  bSeesA: MansionRelation;
}

/** 兩個宿互看的關係 */
export function mansionPair(a: number, b: number): MansionPair {
  return { aSeesB: mansionRelation(a, b), bSeesA: mansionRelation(b, a) };
}
