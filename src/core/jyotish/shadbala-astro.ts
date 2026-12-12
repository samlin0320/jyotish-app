// SPDX-License-Identifier: AGPL-3.0-only
// Shadbala 需要、但 Ephemeris 介面沒有提供的天文量：赤經赤緯、黃緯、真黃赤交角、天頂（MC）與恆星時、日出日落。
// 這裡直接包一層 @swisseph/browser（Moshier 模式，與 swissEphemeris.ts 相同），不改共用檔。
import { CalculationFlag, HouseSystem, Planet, RiseTransitFlag, SwissEphemeris } from "@swisseph/browser";
import { SEVEN } from "../constants";
import type { ChartFacts } from "../types";
import { julianDayToUtc, utcToLocal } from "../time";
import { norm360 } from "../zodiac";
import { computeShadbala, type SevenId, type ShadbalaInput, type ShadbalaResult } from "./shadbala";

const RAD = Math.PI / 180;
const TROPICAL = CalculationFlag.MoshierEphemeris | CalculationFlag.Speed;
const EQUATORIAL = TROPICAL | CalculationFlag.Equatorial;

const BODY: Record<SevenId, number> = {
  sun: Planet.Sun,
  moon: Planet.Moon,
  mars: Planet.Mars,
  mercury: Planet.Mercury,
  jupiter: Planet.Jupiter,
  venus: Planet.Venus,
  saturn: Planet.Saturn,
};

/** Meeus《Astronomical Algorithms》表 31.A：平均黃經（度）= L0 + L1 × T，T 為 J2000 起算的儒略世紀 */
const MEAN_LONGITUDE: Record<"mercury" | "venus" | "earth" | "mars" | "jupiter" | "saturn", [number, number]> = {
  mercury: [252.250906, 149474.0722491],
  venus: [181.979801, 58519.2130302],
  earth: [100.466457, 36000.7698278],
  mars: [355.433, 19141.6964471],
  jupiter: [34.351519, 3036.3027748],
  saturn: [50.077444, 1223.5110686],
};

export function meanLongitudeTropical(name: keyof typeof MEAN_LONGITUDE, jd: number): number {
  const t = (jd - 2451545) / 36525;
  const [l0, l1] = MEAN_LONGITUDE[name];
  return norm360(l0 + l1 * t);
}

let pending: Promise<SwissEphemeris> | null = null;

/** 載入（一次）。瀏覽器端指定 /swisseph.wasm；Node 端可省略 */
export function loadShadbalaSwe(wasmUrl?: string): Promise<SwissEphemeris> {
  if (!pending) {
    pending = (async () => {
      const swe = new SwissEphemeris();
      const originalLog = console.log;
      console.log = () => {};
      try {
        await swe.init(wasmUrl);
      } finally {
        console.log = originalLog;
      }
      return swe;
    })().catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

export interface ShadbalaBirthContext {
  latitude: number;
  longitude: number;
  tzId: string;
}

export interface ShadbalaRun extends ShadbalaResult {
  /** 日出日落取不到時（極區）改用當地 06:00／18:00 估算 */
  sunTimesEstimated: boolean;
  sunriseUtc: number;
  sunsetUtc: number;
}

function riseSet(swe: SwissEphemeris, start: number, flag: number, ctx: ShadbalaBirthContext): number | null {
  try {
    const r = swe.calculateRiseTransitSet(start, Planet.Sun, flag, ctx.longitude, ctx.latitude, 0);
    return Number.isFinite(r.time) && r.time > 0 ? r.time : null;
  } catch {
    return null;
  }
}

/** 由本命盤事實與出生地點，湊齊 Shadbala 的輸入並計算。lagna 為 null（出生時間不明）時回傳 null */
export function runShadbala(
  swe: SwissEphemeris,
  chart: ChartFacts,
  ctx: ShadbalaBirthContext,
  options: { digCusps?: "equal" | "mc"; doubleMoonPaksha?: boolean; luminaryCheshtaInTotal?: boolean } = {},
): ShadbalaRun | null {
  if (!chart.lagna) return null;
  const jd = chart.meta.julianDay;

  const eq = {} as Record<SevenId, { ra: number; dec: number; lat: number; tropLon: number }>;
  for (const id of SEVEN as SevenId[]) {
    const e = swe.calculatePosition(jd, BODY[id], EQUATORIAL);
    const t = swe.calculatePosition(jd, BODY[id], TROPICAL);
    eq[id] = { ra: norm360(e.longitude), dec: e.latitude, lat: t.latitude, tropLon: norm360(t.longitude) };
  }
  // 實際扣除的歲差：用太陽的回歸黃經減去本命盤的恆星黃經
  const sunSidereal = chart.grahas.find((g) => g.id === "sun")!.longitude;
  const ayanamsa = norm360(eq.sun.tropLon - sunSidereal);
  const obliquity = swe.calculatePosition(jd, -1, TROPICAL).longitude; // SE_ECL_NUT：第一個值是真黃赤交角

  const houses = swe.calculateHouses(jd, ctx.latitude, ctx.longitude, HouseSystem.WholeSign);
  const ascendant = chart.lagna.longitude;
  // 十宮（Dig Bala 的 Bhava Madhya）：預設用等宮，即上升度數 − 90°；
  // 選項 "mc" 則改用真正的天頂（Sripati 宮位的十宮中點）
  const midheaven = options.digCusps === "mc" ? norm360(houses.mc - ayanamsa) : norm360(ascendant - 90);
  let hourAngle = norm360(houses.armc - eq.sun.ra);
  if (hourAngle > 180) hourAngle -= 360;

  // 當日日出：找出「出生時刻之前最近的一次日出」
  let estimated = false;
  let sunrise = riseSet(swe, jd - 1.5, RiseTransitFlag.Rise, ctx);
  let nextSunrise: number | null = null;
  if (sunrise !== null) {
    nextSunrise = riseSet(swe, sunrise + 0.1, RiseTransitFlag.Rise, ctx);
    for (let i = 0; i < 4 && nextSunrise !== null && nextSunrise <= jd; i++) {
      sunrise = nextSunrise;
      nextSunrise = riseSet(swe, sunrise + 0.1, RiseTransitFlag.Rise, ctx);
    }
  }
  let sunset = sunrise === null ? null : riseSet(swe, sunrise, RiseTransitFlag.Set, ctx);
  if (sunrise === null || sunset === null || nextSunrise === null) {
    estimated = true;
    const offset = chart.meta.utcOffsetMinutes / 1440;
    const localDayStart = Math.floor(jd + offset + 0.5) - 0.5 - offset; // 當地午夜（JD）
    sunrise = localDayStart + 0.25;
    sunset = localDayStart + 0.75;
    nextSunrise = localDayStart + 1.25;
    if (jd < sunrise) {
      sunrise -= 1;
      sunset -= 1;
      nextSunrise -= 1;
    }
  }

  // 日出起算的當地民用日期 → Julian Day Number（正午整數）與星期
  const sunriseLocal = utcToLocal(julianDayToUtc(sunrise), ctx.tzId);
  const varaDayJdn = civilDateToJdn(sunriseLocal.year, sunriseLocal.month, sunriseLocal.day);
  const vara = (varaDayJdn + 1) % 7;

  // Cheshta 的平均黃經（轉為恆星）：外行星 Seeghra = 平均太陽、Madhya = 自己；水金相反
  const meanSun = norm360(meanLongitudeTropical("earth", jd) + 180 - ayanamsa);
  const own = (name: "mercury" | "venus" | "mars" | "jupiter" | "saturn") =>
    norm360(meanLongitudeTropical(name, jd) - ayanamsa);
  const cheshtaMean = {
    mars: { seeghra: meanSun, madhya: own("mars") },
    jupiter: { seeghra: meanSun, madhya: own("jupiter") },
    saturn: { seeghra: meanSun, madhya: own("saturn") },
    mercury: { seeghra: own("mercury"), madhya: meanSun },
    venus: { seeghra: own("venus"), madhya: meanSun },
  };

  const grahas = {} as ShadbalaInput["grahas"];
  for (const id of SEVEN as SevenId[]) {
    const g = chart.grahas.find((x) => x.id === id)!;
    grahas[id] = {
      longitude: g.longitude,
      latitude: eq[id].lat,
      // Ayana Bala 用的赤緯（Kranti）：由回歸黃經與真黃赤交角推算，不含黃緯（古典算法）
      declination: Math.asin(Math.sin(obliquity * RAD) * Math.sin(eq[id].tropLon * RAD)) / RAD,
      speed: g.speed,
      house: g.house ?? 1,
    };
  }

  const result = computeShadbala({
    grahas,
    ascendant,
    midheaven,
    obliquity,
    sunHourAngle: hourAngle,
    birthJd: jd,
    sunriseJd: sunrise,
    sunsetJd: sunset,
    nextSunriseJd: nextSunrise,
    vara,
    varaDayJdn,
    cheshtaMean,
  }, { doubleMoonPaksha: options.doubleMoonPaksha, luminaryCheshtaInTotal: options.luminaryCheshtaInTotal });
  return {
    ...result,
    sunTimesEstimated: estimated,
    sunriseUtc: julianDayToUtc(sunrise),
    sunsetUtc: julianDayToUtc(sunset),
  };
}

/** 西曆（proleptic Gregorian）日期 → Julian Day Number（該日正午的整數） */
export function civilDateToJdn(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(2000, month - 1, day));
  d.setUTCFullYear(year);
  return Math.floor(d.getTime() / 86_400_000) + 2440588;
}
