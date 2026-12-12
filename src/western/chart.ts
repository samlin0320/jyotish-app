// SPDX-License-Identifier: AGPL-3.0-only
// 由出生資料與設定算出整張西洋本命盤的事實。純函式：不存取網路、不寫入任何儲存空間。
import { birthZonedToUtc, julianDayToUtc, offsetMinutesAt, parseLocalDateTime, utcToJulianDay } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { findAspects, type AspectInput } from "./aspects";
import {
  ASPECT_POINTS,
  CHALDEAN_ORDER,
  CLASSICAL,
  PLANETS,
  SIGN_EXALTED,
  SIGN_RULERS,
  WEEKDAY_RULERS,
  WESTERN_ENGINE_VERSION,
} from "./constants";
import type { TropicalState, WesternEphemeris } from "./ephemeris";
import { houseOfLongitude, resolveHouseSystem } from "./houses";
import type {
  DayFacts,
  EssentialDignity,
  HouseFacts,
  PlanetId,
  PointId,
  PointKind,
  PointPosition,
  WesternChart,
  WesternSettings,
  WesternWarningCode,
} from "./types";

const DAY_MS = 86_400_000;
/** 用數值微分估計軸點速度時，前後各取的時間間隔（日）：30 秒 */
const ANGLE_STEP_DAYS = 30 / 86_400;

/** 廟旺陷弱。只對七顆古典行星判定；同時符合時以廟、旺優先 */
export function essentialDignityOf(id: PointId, sign: number): EssentialDignity {
  if (!CLASSICAL.includes(id as PlanetId)) return null;
  if (SIGN_RULERS[sign] === id) return "domicile";
  if (SIGN_EXALTED[sign] === id) return "exaltation";
  if (SIGN_RULERS[(sign + 6) % 12] === id) return "detriment";
  if (SIGN_EXALTED[(sign + 6) % 12] === id) return "fall";
  return null;
}

/**
 * 福點（幸運點）。日生盤：上升 + 月亮 − 太陽；夜生盤：上升 + 太陽 − 月亮。
 */
export function fortuneLongitude(ascendant: number, sun: number, moon: number, isDayChart: boolean): number {
  return norm360(isDayChart ? ascendant + moon - sun : ascendant + sun - moon);
}

/** 太陽是否在地平線上：從上升點沿黃道往前算，太陽落在後半圈（第七到第十二宮那一側） */
export function isSunAboveHorizon(sun: number, ascendant: number): boolean {
  return norm360(sun - ascendant) >= 180;
}

/**
 * 行星時的主星。白天（日出到日落）與夜晚（日落到下一次日出）各分成十二等分，
 * 第一個小時由當天的日主星掌管，之後依迦勒底順序輪替。
 * index 為從日出起算的第幾個小時，0 到 23。
 */
export function planetaryHourRuler(dayRuler: PlanetId, index: number): PlanetId {
  const start = CHALDEAN_ORDER.indexOf(dayRuler);
  return CHALDEAN_ORDER[(start + index) % 7];
}

interface DayContext {
  utc: number;
  tzId: string;
  /** 出生時刻實際採用的時差（分鐘）；沒有給就照時區資料 */
  offsetMinutes?: number;
  latitude: number;
  longitude: number;
  timeKnown: boolean;
  isDayChart: boolean | null;
}

function computeDay(ctx: DayContext, eph: WesternEphemeris): DayFacts {
  const { utc, tzId, latitude, longitude } = ctx;
  const offsetMs = (ctx.offsetMinutes ?? offsetMinutesAt(utc, tzId)) * 60_000;
  const localMs = utc + offsetMs;
  const localMidnightUtc = Math.floor(localMs / DAY_MS) * DAY_MS - offsetMs;
  const weekday = new Date(localMs).getUTCDay();

  const rise = (fromUtc: number) => {
    const jd = eph.nextSunrise(utcToJulianDay(fromUtc), latitude, longitude);
    return jd === null ? null : julianDayToUtc(jd);
  };
  const set = (fromUtc: number) => {
    const jd = eph.nextSunset(utcToJulianDay(fromUtc), latitude, longitude);
    return jd === null ? null : julianDayToUtc(jd);
  };

  const sunrise = rise(localMidnightUtc);
  const sunset = sunrise === null ? null : set(sunrise);
  const facts: DayFacts = { sunrise, sunset, isDayChart: ctx.isDayChart, dayRuler: null, hourRuler: null };
  if (!ctx.timeKnown || sunrise === null || sunset === null) return facts;

  if (utc >= sunrise && utc < sunset) {
    // 白天：從日出起算
    const dayRuler = WEEKDAY_RULERS[weekday];
    const index = Math.min(11, Math.floor(((utc - sunrise) / (sunset - sunrise)) * 12));
    return { ...facts, dayRuler, hourRuler: planetaryHourRuler(dayRuler, index) };
  }
  if (utc >= sunset) {
    // 入夜到午夜：仍屬於今天這個行星日
    const nextRise = rise(sunset);
    if (nextRise === null) return facts;
    const dayRuler = WEEKDAY_RULERS[weekday];
    const index = 12 + Math.min(11, Math.floor(((utc - sunset) / (nextRise - sunset)) * 12));
    return { ...facts, dayRuler, hourRuler: planetaryHourRuler(dayRuler, index) };
  }
  // 午夜到日出前：屬於前一個行星日的夜晚
  const previousRise = rise(localMidnightUtc - DAY_MS);
  const previousSet = previousRise === null ? null : set(previousRise);
  if (previousSet === null || previousSet >= sunrise) return facts;
  const dayRuler = WEEKDAY_RULERS[(weekday + 6) % 7];
  const index = 12 + Math.min(11, Math.floor(((utc - previousSet) / (sunrise - previousSet)) * 12));
  return { ...facts, dayRuler, hourRuler: planetaryHourRuler(dayRuler, index) };
}

export function computeWesternChart(
  birth: BirthInput,
  settings: WesternSettings,
  eph: WesternEphemeris,
): WesternChart {
  const warnings: WesternWarningCode[] = [];
  const local = parseLocalDateTime(birth.localDateTime);
  const timeKnown = birth.timePrecision !== "unknown";
  if (!timeKnown) {
    // 出生時間不明：以當地正午起盤，並隱藏所有依賴出生時間的結果（宮位、軸點、福點）
    local.hour = 12;
    local.minute = 0;
    local.second = 0;
    warnings.push("time_unknown");
  } else if (birth.timePrecision === "approx") {
    warnings.push("time_approximate");
  }

  const zoned = birthZonedToUtc(local, birth.tzId, birth.ignoreDst === true);
  if (timeKnown && zoned.status === "ambiguous") warnings.push("local_time_ambiguous");
  if (timeKnown && zoned.status === "nonexistent") warnings.push("local_time_nonexistent");
  if (zoned.dstIgnored) warnings.push("dst_ignored");

  const jd = utcToJulianDay(zoned.utc);
  const obliquity = eph.obliquity(jd);

  // ---- 宮位與軸點 ----
  let houses: HouseFacts | null = null;
  let cusps: number[] | null = null;
  let ascSpeed = 0;
  let mcSpeed = 0;
  if (timeKnown) {
    const used = resolveHouseSystem(settings.houseSystem, birth.latitude, obliquity);
    if (used !== settings.houseSystem) warnings.push("house_system_fallback");
    const state = eph.houses(jd, birth.latitude, birth.longitude, used);
    cusps = state.cusps;
    houses = {
      requested: settings.houseSystem,
      used,
      cusps: state.cusps.map((longitude, i) => ({
        house: i + 1,
        longitude,
        sign: rashiOf(longitude),
        degree: degreeInRashi(longitude),
      })),
      ascendant: state.ascendant,
      mc: state.mc,
      vertex: state.vertex,
    };
    // 軸點隨地球自轉移動，一天大約繞一圈。用前後各 30 秒的位置差估計它們的速度，
    // 入相／出相的判定才會反映「軸點追上行星」這個實際情況。
    const before = eph.houses(jd - ANGLE_STEP_DAYS, birth.latitude, birth.longitude, used);
    const after = eph.houses(jd + ANGLE_STEP_DAYS, birth.latitude, birth.longitude, used);
    const rate = (a: number, b: number) => {
      const d = norm360(b - a);
      return (d > 180 ? d - 360 : d) / (2 * ANGLE_STEP_DAYS);
    };
    ascSpeed = rate(before.ascendant, after.ascendant);
    mcSpeed = rate(before.mc, after.mc);
  }

  const dignityHouses = (id: PointId): number[] => {
    if (!cusps || !CLASSICAL.includes(id as PlanetId)) return [];
    const ruled: number[] = [];
    cusps.forEach((cusp, i) => {
      if (SIGN_RULERS[rashiOf(cusp)] === id) ruled.push(i + 1);
    });
    return ruled;
  };

  const makePoint = (id: PointId, kind: PointKind, state: TropicalState): PointPosition => {
    const longitude = norm360(state.longitude);
    const sign = rashiOf(longitude);
    return {
      id,
      kind,
      longitude,
      latitude: state.latitude,
      speed: state.speed,
      sign,
      degree: degreeInRashi(longitude),
      house: cusps ? houseOfLongitude(longitude, cusps) : null,
      retrograde: kind === "planet" && state.speed < 0,
      dignity: essentialDignityOf(id, sign),
      rulesHouses: dignityHouses(id),
    };
  };

  // ---- 行星、交點、莉莉絲 ----
  const points: PointPosition[] = PLANETS.map((id) => makePoint(id, "planet", eph.body(jd, id)));
  const node = eph.body(jd, settings.node === "true" ? "trueNode" : "meanNode");
  points.push(makePoint("northNode", "node", node));
  points.push(
    makePoint("southNode", "node", {
      longitude: node.longitude + 180,
      latitude: -node.latitude,
      speed: node.speed,
    }),
  );
  points.push(makePoint("lilith", "point", eph.body(jd, "meanLilith")));

  // ---- 福點與軸點（需要出生時間） ----
  const sun = points[0];
  const moon = points[1];
  let isDayChart: boolean | null = null;
  if (houses) {
    isDayChart = isSunAboveHorizon(sun.longitude, houses.ascendant);
    const sign = isDayChart ? 1 : -1;
    points.push(
      makePoint("fortune", "point", {
        longitude: fortuneLongitude(houses.ascendant, sun.longitude, moon.longitude, isDayChart),
        latitude: 0,
        speed: ascSpeed + sign * (moon.speed - sun.speed),
      }),
    );
    points.push(makePoint("asc", "angle", { longitude: houses.ascendant, latitude: 0, speed: ascSpeed }));
    points.push(makePoint("mc", "angle", { longitude: houses.mc, latitude: 0, speed: mcSpeed }));
    points.push(makePoint("dsc", "angle", { longitude: houses.ascendant + 180, latitude: 0, speed: ascSpeed }));
    points.push(makePoint("ic", "angle", { longitude: houses.mc + 180, latitude: 0, speed: mcSpeed }));
  }

  // ---- 相位 ----
  const inputs: AspectInput[] = [];
  for (const id of ASPECT_POINTS) {
    const p = points.find((x) => x.id === id);
    if (p) inputs.push({ id: p.id, longitude: p.longitude, speed: p.speed });
  }
  const isAngle = (id: PointId) => id === "asc" || id === "mc";
  // 上升與天頂彼此的夾角由出生地緯度決定，不算相位；福點由上升推導而來，也不與軸點比較
  const aspects = findAspects(
    inputs,
    settings.orbs,
    (a, b) => (isAngle(a) || a === "fortune") && (isAngle(b) || b === "fortune"),
  );

  const day = computeDay(
    {
      utc: zoned.utc,
      tzId: birth.tzId,
      offsetMinutes: zoned.offsetMinutes,
      latitude: birth.latitude,
      longitude: birth.longitude,
      timeKnown,
      isDayChart,
    },
    eph,
  );
  if (day.sunrise === null || day.sunset === null) warnings.push("sunrise_unavailable");

  return {
    meta: {
      engineVersion: WESTERN_ENGINE_VERSION,
      ephemeris: eph.name,
      ephemerisVersion: eph.version,
      zodiac: "tropical",
      node: settings.node,
      orbs: { ...settings.orbs },
      utc: zoned.utc,
      julianDay: jd,
      utcOffsetMinutes: zoned.offsetMinutes,
      obliquity,
      warnings,
    },
    points,
    houses,
    aspects,
    day,
  };
}

/** 取出某個點；不存在（例如出生時間不明時的軸點）回傳 undefined */
export function pointOf(chart: WesternChart, id: PointId): PointPosition | undefined {
  return chart.points.find((p) => p.id === id);
}
