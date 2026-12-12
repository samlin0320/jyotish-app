// SPDX-License-Identifier: AGPL-3.0-only
// 「虛星」與「特殊點」共用的日出相關計算：
// 1. findDayContext：找出出生當下所屬的那一個「日出到次日日出」（純函式，星曆由外部傳入）。
// 2. createSpecialAstro：日出日落、太陽恆星黃經、任意時刻的上升點。
//
// 共用的星曆介面（@/core/ephemeris）只有「日輪上緣、計入大氣折射」的日出，
// 印度曆書慣用的「日輪中心、不計折射」沒有，所以這裡另外包一層 @swisseph/browser。
// 與 src/core/swissEphemeris.ts 一樣用內建的 Moshier 模式，不需要星曆資料檔，也不連外部網路。
import { CalculationFlag, HouseSystem, Planet, RiseTransitFlag, SiderealMode, SwissEphemeris } from "@swisseph/browser";
import { norm360 } from "../zodiac";

/**
 * 日出日落以日輪的哪個部位為準：
 * - center：日輪中心在地平線上
 * - limb：日輪上緣在地平線上
 * 要不要計入大氣折射是另一個獨立的選項（見 SpecialAstro.sunEvents 的 refraction）。
 * 沒有指定折射時沿用原本的兩種組合：
 * - center 不計折射（印度曆書與多數印度占星軟體的慣例）
 * - limb 計入折射（天文年曆的慣例，也是本站五支曆分頁用的定義）
 * 這兩種組合在中低緯度相差大約 3 到 4 分鐘；只差部位約 1 分鐘，只差折射約 2 分多鐘。
 */
export type SunriseMode = "center" | "limb";

/** 沒有指定折射時，各部位預設要不要計入折射 */
export function defaultRefraction(mode: SunriseMode): boolean {
  return mode === "limb";
}

export const SUNRISE_MODES: SunriseMode[] = ["center", "limb"];

/** Swiss Ephemeris 的 SE_BIT_DISC_CENTER 與 SE_BIT_NO_REFRACTION */
const DISC_CENTER = 256;
const NO_REFRACTION = 512;
/**
 * 計入折射時假設的大氣條件：海平面氣壓 1013.25 hPa、氣溫 20 °C（地平線上的折射約 32.7 角分）。
 * 星曆程式庫沒有指定氣溫時會當成 0 °C（折射約 36.7 角分），日出會再早十幾秒。
 */
const REFRACTION_PRESSURE_HPA = 1013.25;
const REFRACTION_TEMPERATURE_C = 20;

export interface DayContext {
  /** 出生時刻之前（含）最近的一次日出，儒略日 UT */
  sunrise: number;
  /** 該次日出之後的日落 */
  sunset: number;
  /** 該次日落之後的日出 */
  nextSunrise: number;
  /** 出生在日落之後 */
  isNight: boolean;
  /** 以日出為一日之始的星期：0 = 星期日 到 6 = 星期六 */
  weekday: number;
  /** 從日出到出生經過的分鐘數 */
  minutesSinceSunrise: number;
}

export interface SunEvents {
  /** start 之後的下一次日出；永晝永夜時回傳 null */
  rise(startJulianDayUt: number): number | null;
  /** start 之後的下一次日落；永晝永夜時回傳 null */
  set(startJulianDayUt: number): number | null;
}

/** 儒略日（已換成當地時間）是星期幾：0 = 星期日 */
export function weekdayOfLocalJulianDay(localJulianDay: number): number {
  return ((Math.floor(localJulianDay + 1.5) % 7) + 7) % 7;
}

/**
 * 找出出生時刻所屬的那一天：出生之前最近的一次日出、其後的日落與次日日出。
 * 從出生前一天多往後找，逐次推進到最後一個不晚於出生時刻的日出。
 * 永晝永夜（找不到日出或日落）時回傳 null。
 */
export function findDayContext(birthJulianDayUt: number, utcOffsetMinutes: number, events: SunEvents): DayContext | null {
  let sunrise = events.rise(birthJulianDayUt - 1.5);
  if (sunrise === null || sunrise > birthJulianDayUt) return null;
  for (let guard = 0; guard < 4; guard++) {
    const next = events.rise(sunrise + 0.5);
    if (next === null) return null;
    if (next > birthJulianDayUt) break;
    sunrise = next;
  }
  const sunset = events.set(sunrise);
  if (sunset === null) return null;
  const nextSunrise = events.rise(sunset);
  if (nextSunrise === null) return null;
  // 這一天應該包住出生時刻，而且長度接近一天；否則（極區的邊界情況）視為算不出來
  if (!(sunrise <= birthJulianDayUt && birthJulianDayUt < nextSunrise)) return null;
  if (!(sunrise < sunset && sunset < nextSunrise && nextSunrise - sunrise < 1.5)) return null;
  return {
    sunrise,
    sunset,
    nextSunrise,
    isNight: birthJulianDayUt >= sunset,
    weekday: weekdayOfLocalJulianDay(sunrise + utcOffsetMinutes / 1440),
    minutesSinceSunrise: (birthJulianDayUt - sunrise) * 1440,
  };
}

export interface SpecialAstro {
  /**
   * 指定地點、指定定義的日出日落。
   * refraction：是否計入大氣折射；省略時 center 不計、limb 計入（見 defaultRefraction）。
   */
  sunEvents(latitude: number, longitude: number, mode: SunriseMode, refraction?: boolean): SunEvents;
  /** 太陽的恆星黃經（Lahiri） */
  sunSidereal(julianDayUt: number): number;
  /** 指定時刻、地點的上升點恆星黃經（Lahiri） */
  ascendantSidereal(julianDayUt: number, latitude: number, longitude: number): number;
}

export interface SpecialAstroOptions {
  /** swisseph.wasm 的網址。瀏覽器端要指定（例如 /swisseph.wasm）；Node 端可省略 */
  wasmUrl?: string;
}

export async function createSpecialAstro(options: SpecialAstroOptions = {}): Promise<SpecialAstro> {
  const swe = new SwissEphemeris();
  // 套件在初始化時會印出一行版本訊息，這裡暫時攔下來，避免干擾主控台
  const originalLog = console.log;
  console.log = () => {};
  try {
    await swe.init(options.wasmUrl);
  } finally {
    console.log = originalLog;
  }
  swe.setSiderealMode(SiderealMode.Lahiri);

  const TROPICAL = CalculationFlag.MoshierEphemeris;
  const SIDEREAL = TROPICAL | CalculationFlag.Sidereal;
  const sunTropical = (jd: number) => norm360(swe.calculatePosition(jd, Planet.Sun, TROPICAL).longitude);
  const sunSidereal = (jd: number) => norm360(swe.calculatePosition(jd, Planet.Sun, SIDEREAL).longitude);

  function event(
    start: number,
    kind: number,
    latitude: number,
    longitude: number,
    mode: SunriseMode,
    refraction: boolean,
  ): number | null {
    const flags = kind | (mode === "center" ? DISC_CENTER : 0) | (refraction ? 0 : NO_REFRACTION);
    try {
      const r = refraction
        ? swe.calculateRiseTransitSet(
            start,
            Planet.Sun,
            flags,
            longitude,
            latitude,
            0,
            TROPICAL,
            REFRACTION_PRESSURE_HPA,
            REFRACTION_TEMPERATURE_C,
          )
        : swe.calculateRiseTransitSet(start, Planet.Sun, flags, longitude, latitude, 0, TROPICAL);
      return Number.isFinite(r.time) && r.time > start ? r.time : null;
    } catch {
      return null;
    }
  }

  return {
    sunEvents(latitude, longitude, mode, refraction = defaultRefraction(mode)) {
      return {
        rise: (start) => event(start, RiseTransitFlag.Rise, latitude, longitude, mode, refraction),
        set: (start) => event(start, RiseTransitFlag.Set, latitude, longitude, mode, refraction),
      };
    },
    sunSidereal,
    ascendantSidereal(jd, latitude, longitude) {
      // 與命盤的做法一致：實際扣除的歲差（含章動）由太陽的回歸黃經減恆星黃經反推
      const applied = norm360(sunTropical(jd) - sunSidereal(jd));
      const tropical = swe.calculateHouses(jd, latitude, longitude, HouseSystem.WholeSign).ascendant;
      return norm360(tropical - applied);
    },
  };
}

let pending: Promise<SpecialAstro> | null = null;

/** 瀏覽器端用：整個分頁只載入一次 */
export function loadSpecialAstro(): Promise<SpecialAstro> {
  if (!pending) {
    pending = createSpecialAstro({ wasmUrl: "/swisseph.wasm" }).catch((error) => {
      pending = null; // 失敗後允許重試
      throw error;
    });
  }
  return pending;
}
