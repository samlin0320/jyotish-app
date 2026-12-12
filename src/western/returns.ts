// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤（太陽返照、月返照）：求出行運星體回到本命度數的時刻，並以該時刻與指定地點起一張完整的盤。
// 純函式：不存取網路、不讀寫任何儲存空間，星曆由呼叫端傳入。
import { birthZonedToUtc, julianDayToUtc, offsetMinutesAt, parseLocalDateTime, utcToJulianDay, utcToLocal, zonedToUtc } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { norm360 } from "@/core/zodiac";
import { findAspects, signedDifference } from "./aspects";
import { computeWesternChart, pointOf } from "./chart";
import { ASPECT_POINTS } from "./constants";
import type { WesternEphemeris } from "./ephemeris";
import { houseOfLongitude } from "./houses";
import type { AspectId, AspectPhase, Orbs, PointId, PointPosition, WesternChart, WesternSettings } from "./types";

export type ReturnKind = "solar" | "lunar";

/** 返照盤要用的地點：可以沿用本命地點，也可以改成現居地 */
export interface ReturnPlace {
  /** IANA 時區識別碼，例如 Asia/Taipei */
  tzId: string;
  /** 北緯為正 */
  latitude: number;
  /** 東經為正 */
  longitude: number;
}

/** 兩種返照各自追的星體 */
export const RETURN_BODY: Record<ReturnKind, "sun" | "moon"> = { solar: "sun", lunar: "moon" };

/** 平均黃經運動（度／日）：只用來估牛頓法的初始猜值，不影響最後精度 */
const MEAN_MOTION: Record<ReturnKind, number> = { solar: 0.9856473, lunar: 13.176358 };

/** 相鄰兩次返照的平均間隔（日）：太陽為回歸年，月亮為恆星月 */
export const RETURN_PERIOD_DAYS: Record<ReturnKind, number> = { solar: 365.2422, lunar: 27.321582 };

/**
 * 收斂條件之一：返照時刻的黃經與本命度數相差小於 1e-7 度（約 0.00036 角秒）。
 * 換成時間，太陽約 8.8 毫秒、月亮約 0.7 毫秒，遠比「精到秒」的要求細。
 */
const TOLERANCE_DEG = 1e-7;
/** 收斂條件之二：兩次疊代的時刻相差小於 1e-11 日（約 0.9 微秒），再細分下去也只是浮點雜訊 */
const TOLERANCE_DAYS = 1e-11;
/** 牛頓法的疊代上限；正常情況下三、四次就收斂 */
const MAX_ITERATIONS = 60;
/** 二分法保底時的疊代次數：每次折半，100 次足以把區間縮到浮點極限 */
const BISECTION_STEPS = 100;

export interface ReturnMoment {
  kind: ReturnKind;
  /** 返照時刻的 UTC 毫秒；不取整，可能帶小數 */
  utc: number;
  julianDay: number;
  /** 搜尋目標：本命該星體的回歸黃經 */
  targetLongitude: number;
  /** 返照時刻該星體的回歸黃經 */
  longitude: number;
  /** 與目標的差距（角秒，帶正負；正表示已經走過目標） */
  residualArcseconds: number;
  /** 疊代次數 */
  iterations: number;
  /** 是否達到收斂條件 */
  converged: boolean;
}

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/**
 * 求出 startJulianDay 之後（含當下）第一次返照的時刻。
 *
 * 以 deviation(jd) = 行運黃經 − 本命黃經（折到 −180…180 度）為目標函式，用牛頓法
 * jd ← jd − deviation / 每日速度 逼近零點。太陽與月亮的黃經速度恆為正，
 * deviation 在一個週期內單調遞增，所以牛頓法不會跑掉；萬一（星曆異常）沒收斂，
 * 再以二分法保底。初始猜值取「還要走幾度 ÷ 平均運動」。
 */
export function findReturnMoment(
  eph: WesternEphemeris,
  kind: ReturnKind,
  targetLongitude: number,
  startJulianDay: number,
): ReturnMoment {
  const body = RETURN_BODY[kind];
  const target = norm360(targetLongitude);
  const period = RETURN_PERIOD_DAYS[kind];
  const deviationAt = (jd: number) => signedDifference(target, eph.body(jd, body).longitude);

  const start = eph.body(startJulianDay, body);
  // 還要走幾度才回到本命度數；剛好在本命度數上時為 0，起點本身就是返照時刻
  const ahead = norm360(target - start.longitude);
  let jd = startJulianDay + ahead / MEAN_MOTION[kind];
  let deviation = deviationAt(jd);
  let iterations = 0;

  while (Math.abs(deviation) > TOLERANCE_DEG && iterations < MAX_ITERATIONS) {
    const speed = eph.body(jd, body).speed;
    if (!Number.isFinite(speed) || speed <= 0) break;
    const step = clamp(-deviation / speed, period / 2);
    jd += step;
    iterations++;
    deviation = deviationAt(jd);
    if (Math.abs(step) <= TOLERANCE_DAYS) break;
  }

  if (Math.abs(deviation) > TOLERANCE_DEG) {
    const bracketed = bisectReturn(eph, kind, target, jd);
    if (bracketed) {
      jd = bracketed.julianDay;
      deviation = bracketed.deviation;
      iterations += bracketed.iterations;
    }
  }

  return {
    kind,
    utc: julianDayToUtc(jd),
    julianDay: jd,
    targetLongitude: target,
    longitude: norm360(eph.body(jd, body).longitude),
    residualArcseconds: deviation * 3600,
    iterations,
    converged: Math.abs(deviation) <= TOLERANCE_DEG,
  };
}

/** 牛頓法沒收斂時的保底：在 near 附近逐步放大區間找到變號處，再二分 */
function bisectReturn(
  eph: WesternEphemeris,
  kind: ReturnKind,
  target: number,
  near: number,
): { julianDay: number; deviation: number; iterations: number } | null {
  const body = RETURN_BODY[kind];
  const period = RETURN_PERIOD_DAYS[kind];
  const deviationAt = (jd: number) => signedDifference(target, eph.body(jd, body).longitude);
  for (const half of [period / 64, period / 16, period / 4]) {
    let lo = near - half;
    let hi = near + half;
    if (!(deviationAt(lo) < 0 && deviationAt(hi) > 0)) continue;
    for (let i = 0; i < BISECTION_STEPS; i++) {
      const mid = (lo + hi) / 2;
      if (mid === lo || mid === hi) break;
      if (deviationAt(mid) < 0) lo = mid;
      else hi = mid;
    }
    const julianDay = (lo + hi) / 2;
    return { julianDay, deviation: deviationAt(julianDay), iterations: BISECTION_STEPS };
  }
  return null;
}

/** 指定時區當地某一天 0 時的儒略日 */
function julianDayOfLocalMidnight(year: number, month: number, day: number, tzId: string): number {
  const zoned = zonedToUtc({ year, month, day, hour: 0, minute: 0, second: 0 }, tzId);
  return utcToJulianDay(zoned.utc);
}

export interface ReturnWindow {
  kind: ReturnKind;
  /** 視窗的起、迄（UTC 毫秒），以指定時區的當地日期為界 */
  fromUtc: number;
  untilUtc: number;
  /** 視窗之前最近的一次 */
  previous: ReturnMoment | null;
  /** 落在視窗內的返照，依時間排序；通常一次，偶爾兩次 */
  inWindow: ReturnMoment[];
  /** 視窗之後的下一次 */
  next: ReturnMoment | null;
}

/** 落在 [fromJd, untilJd) 之間的所有返照 */
export function returnMomentsBetween(
  eph: WesternEphemeris,
  kind: ReturnKind,
  targetLongitude: number,
  fromJd: number,
  untilJd: number,
): ReturnMoment[] {
  const period = RETURN_PERIOD_DAYS[kind];
  const found: ReturnMoment[] = [];
  let cursor = fromJd;
  // 視窗最長是一年，月返照最多 14 次左右；上限只是防呆
  for (let guard = 0; guard < 64; guard++) {
    const moment = findReturnMoment(eph, kind, targetLongitude, cursor);
    if (moment.julianDay >= untilJd) break;
    found.push(moment);
    if (!moment.converged) break;
    // 下一次返照在一個週期之後，從半個週期後再找不會重複抓到同一次，也不會跳過下一次
    cursor = moment.julianDay + period / 2;
  }
  return found;
}

function buildWindow(
  eph: WesternEphemeris,
  kind: ReturnKind,
  targetLongitude: number,
  fromJd: number,
  untilJd: number,
): ReturnWindow {
  const period = RETURN_PERIOD_DAYS[kind];
  const before = returnMomentsBetween(eph, kind, targetLongitude, fromJd - period * 1.3, fromJd);
  const inWindow = returnMomentsBetween(eph, kind, targetLongitude, fromJd, untilJd);
  return {
    kind,
    fromUtc: julianDayToUtc(fromJd),
    untilUtc: julianDayToUtc(untilJd),
    previous: before.length > 0 ? before[before.length - 1] : null,
    inWindow,
    next: findReturnMoment(eph, kind, targetLongitude, untilJd),
  };
}

/** 本命盤上的太陽（太陽返照）或月亮（月返照）黃經 */
export function returnTargetLongitude(natal: WesternChart, kind: ReturnKind): number {
  const point = pointOf(natal, RETURN_BODY[kind]);
  if (!point) throw new Error(`本命盤上找不到${kind === "solar" ? "太陽" : "月亮"}`);
  return point.longitude;
}

/** 目標年份的太陽返照；年界以指定時區的當地 1 月 1 日 0 時為準 */
export function solarReturnsForYear(
  eph: WesternEphemeris,
  natalSunLongitude: number,
  year: number,
  tzId: string,
): ReturnWindow {
  return buildWindow(
    eph,
    "solar",
    natalSunLongitude,
    julianDayOfLocalMidnight(year, 1, 1, tzId),
    julianDayOfLocalMidnight(year + 1, 1, 1, tzId),
  );
}

/** 目標月份的月返照；月界以指定時區的當地 1 日 0 時為準 */
export function lunarReturnsForMonth(
  eph: WesternEphemeris,
  natalMoonLongitude: number,
  year: number,
  month: number,
  tzId: string,
): ReturnWindow {
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return buildWindow(
    eph,
    "lunar",
    natalMoonLongitude,
    julianDayOfLocalMidnight(year, month, 1, tzId),
    julianDayOfLocalMidnight(nextYear, nextMonth, 1, tzId),
  );
}

/**
 * UTC+8 → "Etc/GMT-8"。Etc 區的符號和一般習慣相反（Etc/GMT+5 其實是 UTC−5）。
 * 只有整小時的時差有對應的 Etc 區；其餘回傳 null。
 */
export function fixedOffsetZone(offsetMinutes: number): string | null {
  if (!Number.isInteger(offsetMinutes) || offsetMinutes % 60 !== 0) return null;
  const hours = offsetMinutes / 60;
  if (hours < -12 || hours > 14) return null;
  if (hours === 0) return "Etc/GMT";
  return `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** 把 UTC 時刻寫成某時區的當地時間字串（到秒），格式與 BirthInput.localDateTime 相同 */
export function localDateTimeString(utc: number, tzId: string): string {
  const t = utcToLocal(utc, tzId);
  const year = `${t.year < 0 ? "-" : ""}${pad(Math.abs(t.year), 4)}`;
  return `${year}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}`;
}

export interface ReturnBirthInput {
  birth: BirthInput;
  /** 實際用來起盤的 UTC 毫秒（已取整到秒） */
  utc: number;
  /** 當地時間字串換不回原本的時刻（日光節約時間重複時段，且時差不是整小時） */
  shifted: boolean;
}

/**
 * 把返照時刻與地點包成 computeWesternChart 要的 BirthInput。
 *
 * 兩個要留意的地方：
 * 1. localDateTime 只到秒，所以時刻會四捨五入到整秒。換算成角度，太陽最多差 0.02 角秒、
 *    月亮最多差 0.28 角秒，對宮位與相位都沒有實際影響。
 * 2. 返照時刻若落在日光節約時間結束時重複的那一小時，同一個當地時間字串對應到兩個時刻，
 *    zonedToUtc 會取較早的那一次，盤就會差一小時。遇到這種情形改用同樣時差的固定時差時區
 *    （Etc/GMT±H），就能明確指到我們要的那一刻；時差不是整小時時無法這樣處理，回報 shifted。
 */
export function returnBirthInput(utc: number, place: ReturnPlace): ReturnBirthInput {
  const rounded = Math.round(utc / 1000) * 1000;
  const make = (tzId: string): BirthInput => ({
    localDateTime: localDateTimeString(rounded, tzId),
    timePrecision: "exact",
    tzId,
    latitude: place.latitude,
    longitude: place.longitude,
  });
  const roundTrip = (birth: BirthInput) =>
    birthZonedToUtc(parseLocalDateTime(birth.localDateTime), birth.tzId, birth.ignoreDst === true).utc;

  let birth = make(place.tzId);
  let back = roundTrip(birth);
  if (Math.abs(back - rounded) > 1000) {
    const zone = fixedOffsetZone(offsetMinutesAt(rounded, place.tzId));
    if (zone) {
      birth = make(zone);
      back = roundTrip(birth);
    }
  }
  return { birth, utc: back, shifted: Math.abs(back - rounded) > 1000 };
}

export interface CrossAspect {
  /** 返照盤上的點 */
  returnPoint: PointId;
  /** 本命盤上的點 */
  natalPoint: PointId;
  type: AspectId;
  /** 相位的標準角度：0、60、90、120、180 */
  angle: number;
  /** 兩點實際的角距，0 到 180 */
  separation: number;
  /** 與標準角度的差距（絕對值，度） */
  orb: number;
  /** 本命位置視為定格，只看返照星體往哪邊走 */
  phase: AspectPhase;
}

/**
 * 返照盤對本命盤的相位。
 *
 * 跨盤的兩個點可能是同一個 PointId（返照太陽對本命太陽），而 Aspect 的 a、b 都只是 PointId，
 * 無法表達它們分屬哪一張盤，所以這裡對每一組配對呼叫 findAspects（兩個元素只有一組配對，
 * 回傳的 a 必定是本命、b 必定是返照），判定規則與本命盤完全一致。
 * 本命點的速度傳 0：本命位置是定格的，入相／出相代表返照星體繼續走之後是靠近還是離開。
 */
export function crossAspects(returnChart: WesternChart, natal: WesternChart, orbs: Orbs): CrossAspect[] {
  const pick = (chart: WesternChart): PointPosition[] =>
    ASPECT_POINTS.flatMap((id) => chart.points.filter((p) => p.id === id));
  const returnPoints = pick(returnChart);
  const natalPoints = pick(natal);
  const found: CrossAspect[] = [];
  for (const ret of returnPoints) {
    for (const nat of natalPoints) {
      const [aspect] = findAspects(
        [
          { id: nat.id, longitude: nat.longitude, speed: 0 },
          { id: ret.id, longitude: ret.longitude, speed: ret.speed },
        ],
        orbs,
      );
      if (!aspect) continue;
      found.push({
        returnPoint: ret.id,
        natalPoint: nat.id,
        type: aspect.type,
        angle: aspect.angle,
        separation: aspect.separation,
        orb: aspect.orb,
        phase: aspect.phase,
      });
    }
  }
  const order = new Map(ASPECT_POINTS.map((id, i) => [id, i]));
  return found.sort(
    (x, y) =>
      order.get(x.returnPoint)! - order.get(y.returnPoint)! ||
      order.get(x.natalPoint)! - order.get(y.natalPoint)! ||
      x.orb - y.orb,
  );
}

export interface AngleCrossing {
  /** 這個軸點屬於哪一張盤 */
  from: "return" | "natal";
  angle: "asc" | "mc";
  longitude: number;
  /** 落在另一張盤的第幾宮；另一張盤沒有宮位時為 null */
  house: number | null;
}

/** 返照的上升、天頂落在本命的第幾宮，以及本命的上升、天頂落在返照盤的第幾宮 */
export function angleCrossings(returnChart: WesternChart, natal: WesternChart): AngleCrossing[] {
  const cuspsOf = (chart: WesternChart) => chart.houses?.cusps.map((c) => c.longitude) ?? null;
  const returnCusps = cuspsOf(returnChart);
  const natalCusps = cuspsOf(natal);
  const entry = (from: "return" | "natal", angle: "asc" | "mc"): AngleCrossing | null => {
    const source = from === "return" ? returnChart : natal;
    const point = pointOf(source, angle);
    if (!point) return null;
    const target = from === "return" ? natalCusps : returnCusps;
    return {
      from,
      angle,
      longitude: point.longitude,
      house: target ? houseOfLongitude(point.longitude, target) : null,
    };
  };
  return [entry("return", "asc"), entry("return", "mc"), entry("natal", "asc"), entry("natal", "mc")].filter(
    (x): x is AngleCrossing => x !== null,
  );
}

/** 返照盤各星體落在本命的第幾宮；本命沒有宮位時回傳空物件 */
export function natalHouseOfReturnPoints(
  returnChart: WesternChart,
  natal: WesternChart,
): Partial<Record<PointId, number>> {
  const cusps = natal.houses?.cusps.map((c) => c.longitude);
  if (!cusps) return {};
  const out: Partial<Record<PointId, number>> = {};
  for (const p of returnChart.points) out[p.id] = houseOfLongitude(p.longitude, cusps);
  return out;
}

export type ReturnWarningCode = "moment_not_converged" | "natal_time_unknown" | "return_time_shifted";

export interface ReturnChartInput {
  kind: ReturnKind;
  /** 已經算好的本命盤 */
  natal: WesternChart;
  /** 返照時刻 */
  moment: ReturnMoment;
  /** 返照地點 */
  place: ReturnPlace;
  /** 返照盤本體的排盤設定（宮位制、交點、盤內相位容許度） */
  settings: WesternSettings;
  /** 返照對本命的相位容許度 */
  crossOrbs: Orbs;
}

export interface ReturnChartResult {
  kind: ReturnKind;
  moment: ReturnMoment;
  place: ReturnPlace;
  /** 實際起盤用的資料（返照時刻 + 返照地點） */
  birth: BirthInput;
  chart: WesternChart;
  crossAspects: CrossAspect[];
  angleCrossings: AngleCrossing[];
  natalHouses: Partial<Record<PointId, number>>;
  warnings: ReturnWarningCode[];
}

/** 用返照時刻與指定地點算出完整的返照盤，並與本命盤比對 */
export function computeReturnChart(eph: WesternEphemeris, input: ReturnChartInput): ReturnChartResult {
  const { kind, natal, moment, place, settings, crossOrbs } = input;
  const built = returnBirthInput(moment.utc, place);
  const chart = computeWesternChart(built.birth, settings, eph);
  const warnings: ReturnWarningCode[] = [];
  if (!moment.converged) warnings.push("moment_not_converged");
  if (natal.meta.warnings.includes("time_unknown")) warnings.push("natal_time_unknown");
  if (built.shifted) warnings.push("return_time_shifted");
  return {
    kind,
    moment,
    place,
    birth: built.birth,
    chart,
    crossAspects: crossAspects(chart, natal, crossOrbs),
    angleCrossings: angleCrossings(chart, natal),
    natalHouses: natalHouseOfReturnPoints(chart, natal),
    warnings,
  };
}

/** 返照對本命的預設容許度：比本命盤小一些，和行運的用法一致 */
export const DEFAULT_RETURN_ORBS: Orbs = { conjunction: 3, opposition: 3, trine: 2.5, square: 2.5, sextile: 2 };
