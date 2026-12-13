// SPDX-License-Identifier: AGPL-3.0-only
// 「某一刻、某一地」的盤：雙圈盤外圈用的資料（行運、日返、月返）。
// 與 computeChart 的差別：直接吃 UTC 時刻，不算 Dasha、Yoga、Panchang。
import { GRAHAS } from "./constants";
import type { Ephemeris } from "./ephemeris";
import { utcToJulianDay } from "./time";
import type { AyanamsaId, GrahaId, NakshatraPosition, NodeType, PositionMode, ZodiacMode } from "./types";
import { degreeInRashi, nakshatraOf, norm360, rashiOf } from "./zodiac";

export interface MomentPoint {
  /** 恆星黃經，0 到 360 */
  longitude: number;
  rashi: number;
  degree: number;
  nakshatra: NakshatraPosition;
}

export interface MomentGraha extends MomentPoint {
  id: GrahaId;
  retrograde: boolean;
}

export interface MomentFacts {
  utc: number;
  lagna: MomentPoint;
  grahas: MomentGraha[];
}

export interface MomentSettings {
  ayanamsa: AyanamsaId;
  /** 歲差選「自訂」時扣掉的度數 */
  customAyanamsa?: number;
  node: NodeType;
  positions?: PositionMode;
  zodiac?: ZodiacMode;
}

const skyOptions = (s: MomentSettings) => ({ positions: s.positions, zodiac: s.zodiac, customAyanamsa: s.customAyanamsa });

export function momentPoint(longitude: number): MomentPoint {
  return { longitude, rashi: rashiOf(longitude), degree: degreeInRashi(longitude), nakshatra: nakshatraOf(longitude) };
}

/** 指定時刻與地點的上升與九曜 */
export function computeMoment(
  utc: number,
  latitude: number,
  longitude: number,
  settings: MomentSettings,
  eph: Ephemeris,
): MomentFacts {
  const jd = utcToJulianDay(utc);
  const sky = eph.sky(jd, settings.ayanamsa, settings.node, skyOptions(settings));
  return {
    utc,
    lagna: momentPoint(norm360(eph.ascendantTropical(jd, latitude, longitude) - sky.ayanamsaApplied)),
    grahas: GRAHAS.map((id) => {
      const state = sky.bodies[id];
      const isNode = id === "rahu" || id === "ketu";
      return {
        id,
        ...momentPoint(state.longitude),
        retrograde: !isNode && id !== "sun" && id !== "moon" && state.speed < 0,
      };
    }),
  };
}

const DAY_MS = 86_400_000;
/** 恆星年與恆星月的平均長度（天），只用來估第一個猜測值與往前退一圈 */
const PERIOD_DAYS = { sun: 365.2564, moon: 27.3217 } as const;

/** 帶正負號的角度差，-180 到 180 */
const signedDiff = (a: number, b: number) => ((norm360(a - b) + 180) % 360) - 180;

/**
 * 太陽或月亮「回到指定恆星黃經」的時刻：回傳不晚於 beforeUtc 的最近一次。
 * 日返（Solar Return）用本命太陽的黃經，月返（Lunar Return）用本命月亮的黃經。
 */
export function findReturn(
  body: "sun" | "moon",
  targetLongitude: number,
  beforeUtc: number,
  settings: MomentSettings,
  eph: Ephemeris,
): number {
  const period = PERIOD_DAYS[body] * DAY_MS;
  const state = (utc: number) => eph.sky(utcToJulianDay(utc), settings.ayanamsa, settings.node, skyOptions(settings)).bodies[body];
  // 先用平均速度估：現在超過目標多少度，就往回退多少時間
  let t = beforeUtc - (norm360(state(beforeUtc).longitude - targetLongitude) / 360) * period;
  for (let attempt = 0; attempt < 3; attempt++) {
    for (let i = 0; i < 20; i++) {
      const s = state(t);
      const diff = signedDiff(s.longitude, targetLongitude);
      if (Math.abs(diff) < 1e-7) break;
      t -= (diff / s.speed) * DAY_MS;
    }
    // 容許 1 秒的誤差：剛好落在回歸時刻上也算這一次
    if (t <= beforeUtc + 1000) return t;
    t -= period;
  }
  return t;
}
