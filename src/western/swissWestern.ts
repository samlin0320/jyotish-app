// SPDX-License-Identifier: AGPL-3.0-only
// Swiss Ephemeris（WebAssembly）的西洋占星轉接層。
// 使用內建的 Moshier 模式：不需要額外的星曆資料檔，也不會連到外部網路。
// Moshier 模式算不了凱龍與小行星（需要另外的資料檔），所以這裡沒有它們。
import {
  CalculationFlag,
  HouseSystem,
  LunarPoint,
  Planet,
  RiseTransitFlag,
  SwissEphemeris,
} from "@swisseph/browser";
import { norm360 } from "@/core/zodiac";
import type { EphemerisBody, HouseState, TropicalState, WesternEphemeris } from "./ephemeris";
import type { HouseSystemId } from "./types";

const TROPICAL = CalculationFlag.MoshierEphemeris | CalculationFlag.Speed;

const BODY_CODE: Record<EphemerisBody, number> = {
  sun: Planet.Sun,
  moon: Planet.Moon,
  mercury: Planet.Mercury,
  venus: Planet.Venus,
  mars: Planet.Mars,
  jupiter: Planet.Jupiter,
  saturn: Planet.Saturn,
  uranus: Planet.Uranus,
  neptune: Planet.Neptune,
  pluto: Planet.Pluto,
  meanNode: LunarPoint.MeanNode,
  trueNode: LunarPoint.TrueNode,
  meanLilith: LunarPoint.MeanApogee,
};

const HOUSE_CODE: Record<HouseSystemId, HouseSystem> = {
  placidus: HouseSystem.Placidus,
  koch: HouseSystem.Koch,
  regiomontanus: HouseSystem.Regiomontanus,
  campanus: HouseSystem.Campanus,
  porphyry: HouseSystem.Porphyrius,
  alcabitius: HouseSystem.Alcabitus,
  equal: HouseSystem.Equal,
  wholeSign: HouseSystem.WholeSign,
};

export interface SwissWesternOptions {
  /** swisseph.wasm 的網址。瀏覽器端要指定（例如 /swisseph.wasm）；Node 端可省略 */
  wasmUrl?: string;
}

export async function createSwissWesternEphemeris(options: SwissWesternOptions = {}): Promise<WesternEphemeris> {
  const swe = new SwissEphemeris();
  // 套件在初始化時會印出一行版本訊息，這裡暫時攔下來，避免干擾主控台
  const originalLog = console.log;
  console.log = () => {};
  try {
    await swe.init(options.wasmUrl);
  } finally {
    console.log = originalLog;
  }
  const version = swe.version();

  function riseOrSet(start: number, flag: number, latitude: number, longitude: number): number | null {
    try {
      const r = swe.calculateRiseTransitSet(start, Planet.Sun, flag, longitude, latitude, 0);
      return Number.isFinite(r.time) && r.time > 0 ? r.time : null;
    } catch {
      return null;
    }
  }

  return {
    name: "swisseph-moshier",
    version,
    body(jd: number, body: EphemerisBody): TropicalState {
      const p = swe.calculatePosition(jd, BODY_CODE[body], TROPICAL);
      return { longitude: norm360(p.longitude), latitude: p.latitude, speed: p.longitudeSpeed };
    },
    houses(jd: number, latitude: number, longitude: number, system: HouseSystemId): HouseState {
      const h = swe.calculateHouses(jd, latitude, longitude, HOUSE_CODE[system]);
      return {
        cusps: h.cusps.slice(1, 13).map(norm360),
        ascendant: norm360(h.ascendant),
        mc: norm360(h.mc),
        vertex: norm360(h.vertex),
      };
    },
    obliquity(jd: number): number {
      // 以「黃道與章動」這個特殊星體查詢時，第一個欄位是真黃赤交角
      return swe.calculatePosition(jd, Planet.EclipticNutation, CalculationFlag.MoshierEphemeris).longitude;
    },
    nextSunrise(start: number, latitude: number, longitude: number): number | null {
      return riseOrSet(start, RiseTransitFlag.Rise, latitude, longitude);
    },
    nextSunset(start: number, latitude: number, longitude: number): number | null {
      return riseOrSet(start, RiseTransitFlag.Set, latitude, longitude);
    },
  };
}
