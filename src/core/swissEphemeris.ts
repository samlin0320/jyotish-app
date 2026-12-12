// SPDX-License-Identifier: AGPL-3.0-only
// Swiss Ephemeris（WebAssembly）的轉接層。
// 使用內建的 Moshier 模式：不需要額外的星曆資料檔，也不會連到外部網路。
import {
  CalculationFlag,
  HouseSystem,
  LunarPoint,
  Planet,
  RiseTransitFlag,
  SiderealMode,
  SwissEphemeris,
} from "@swisseph/browser";
import type { BodyState, Ephemeris, SkyOptions, SkyState } from "./ephemeris";
import type { AyanamsaId, GrahaId, NodeType, OuterPlanetId, QuadrantHouseSystem } from "./types";
import { norm360 } from "./zodiac";

const SIDEREAL_MODE: Record<AyanamsaId, number> = {
  lahiri: SiderealMode.Lahiri,
  trueCitra: SiderealMode.TrueCitra,
  galacticCenterGilBrand: SiderealMode.GalacticCenterGilBrand,
  galacticEquatorMidMula: SiderealMode.GalacticEquatorMidMula,
  trueRevati: SiderealMode.TrueRevati,
  truePushya: SiderealMode.TruePushya,
  faganBradley: SiderealMode.FaganBradley,
  deLuce: SiderealMode.DeLuce,
  raman: SiderealMode.Raman,
  ushashashi: SiderealMode.Ushashashi,
  krishnamurti: SiderealMode.Krishnamurti,
  djwhalKhul: SiderealMode.DjwhalKhul,
  yukteshwar: SiderealMode.Yukteshwar,
  jnBhasin: SiderealMode.JNBhasin,
};

const TROPICAL = CalculationFlag.MoshierEphemeris | CalculationFlag.Speed;

/** 依設定組出計算旗標：恆星或回歸黃道、視位置或真實位置 */
function flagsFor(options: SkyOptions = {}): number {
  let flags = TROPICAL;
  if (options.zodiac !== "tropical") flags |= CalculationFlag.Sidereal;
  if (options.positions === "true") flags |= CalculationFlag.TruePositions;
  return flags;
}

const HOUSE_SYSTEM: Record<QuadrantHouseSystem, HouseSystem> = {
  porphyry: HouseSystem.Porphyrius,
  placidus: HouseSystem.Placidus,
  koch: HouseSystem.Koch,
  regiomontanus: HouseSystem.Regiomontanus,
  campanus: HouseSystem.Campanus,
  axial: HouseSystem.Meridian,
  topocentric: HouseSystem.PolichPage,
  alcabitus: HouseSystem.Alcabitus,
};

const OUTER_BODIES: [OuterPlanetId, number][] = [
  ["uranus", Planet.Uranus],
  ["neptune", Planet.Neptune],
  ["pluto", Planet.Pluto],
];

const SEVEN_BODIES: [GrahaId, number][] = [
  ["sun", Planet.Sun],
  ["moon", Planet.Moon],
  ["mars", Planet.Mars],
  ["mercury", Planet.Mercury],
  ["jupiter", Planet.Jupiter],
  ["venus", Planet.Venus],
  ["saturn", Planet.Saturn],
];

export interface SwissOptions {
  /** swisseph.wasm 的網址。瀏覽器端要指定（例如 /swisseph.wasm）；Node 端可省略 */
  wasmUrl?: string;
}

export async function createSwissEphemeris(options: SwissOptions = {}): Promise<Ephemeris> {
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

  function body(jd: number, target: number, flags: number): BodyState {
    const p = swe.calculatePosition(jd, target, flags);
    return { longitude: norm360(p.longitude), latitude: p.latitude, speed: p.longitudeSpeed };
  }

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
    sky(jd: number, ayanamsa: AyanamsaId, node: NodeType, options: SkyOptions = {}): SkyState {
      swe.setSiderealMode(SIDEREAL_MODE[ayanamsa]);
      const flags = flagsFor(options);
      const tropical = options.zodiac === "tropical";
      const bodies = {} as Record<GrahaId, BodyState>;
      for (const [id, target] of SEVEN_BODIES) bodies[id] = body(jd, target, flags);
      const rahu = body(jd, node === "true" ? LunarPoint.TrueNode : LunarPoint.MeanNode, flags);
      bodies.rahu = rahu;
      bodies.ketu = {
        longitude: norm360(rahu.longitude + 180),
        latitude: -rahu.latitude,
        speed: rahu.speed,
      };
      if (tropical) return { bodies, ayanamsaMean: 0, ayanamsaApplied: 0 };
      // 歲差一律用視位置來量，真實位置時扣掉的量才會和視位置時相同
      const sunTropical = body(jd, Planet.Sun, TROPICAL);
      const sunSidereal = options.positions === "true" ? body(jd, Planet.Sun, flagsFor({})) : bodies.sun;
      return {
        bodies,
        ayanamsaMean: swe.getAyanamsa(jd),
        ayanamsaApplied: norm360(sunTropical.longitude - sunSidereal.longitude),
      };
    },
    outerPlanets(jd: number, ayanamsa: AyanamsaId, options: SkyOptions = {}) {
      swe.setSiderealMode(SIDEREAL_MODE[ayanamsa]);
      const flags = flagsFor(options);
      const out = {} as Record<OuterPlanetId, BodyState>;
      for (const [id, target] of OUTER_BODIES) out[id] = body(jd, target, flags);
      return out;
    },
    houseCuspsTropical(jd: number, latitude: number, longitude: number, system: QuadrantHouseSystem): number[] | null {
      try {
        const cusps = swe.calculateHouses(jd, latitude, longitude, HOUSE_SYSTEM[system]).cusps.slice(1, 13);
        return cusps.length === 12 && cusps.every((c) => Number.isFinite(c)) ? cusps.map(norm360) : null;
      } catch {
        return null;
      }
    },
    ascendantTropical(jd: number, latitude: number, longitude: number): number {
      return norm360(swe.calculateHouses(jd, latitude, longitude, HouseSystem.WholeSign).ascendant);
    },
    nextSunrise(start: number, latitude: number, longitude: number): number | null {
      return riseOrSet(start, RiseTransitFlag.Rise, latitude, longitude);
    },
    nextSunset(start: number, latitude: number, longitude: number): number | null {
      return riseOrSet(start, RiseTransitFlag.Set, latitude, longitude);
    },
  };
}
