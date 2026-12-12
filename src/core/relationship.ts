// SPDX-License-Identifier: AGPL-3.0-only
// 兩個人的合盤：組合盤（各星取中點）與時空盤（出生時間與地點取中點，再照一般方式起盤）。
import type { Ephemeris } from "./ephemeris";
import { computeMoment, momentPoint, type MomentGraha, type MomentPoint, type MomentSettings } from "./moment";
import type { ChartFacts } from "./types";
import { norm360 } from "./zodiac";

export interface RelationFacts {
  /** 任一方出生時間不明時為 null */
  lagna: MomentPoint | null;
  grahas: MomentGraha[];
  /** 時空盤才有：取中點後的時刻與地點 */
  utc?: number;
  latitude?: number;
  longitude?: number;
}

/** 兩個黃經在較短那一段弧上的中點 */
export function midpointLongitude(a: number, b: number): number {
  const diff = ((norm360(b - a) + 180) % 360) - 180;
  return norm360(a + diff / 2);
}

/**
 * 組合盤：上升與每一顆星各取兩人位置的中點（走較短的那一段弧）。
 * 計都固定在羅睺的正對面。順逆看兩人速度的平均（羅睺、計都、日月不標逆行）。
 */
export function compositeChart(a: ChartFacts, b: ChartFacts): RelationFacts {
  const grahas: MomentGraha[] = a.grahas.map((ga) => {
    const gb = b.grahas.find((g) => g.id === ga.id)!;
    const isNode = ga.id === "rahu" || ga.id === "ketu";
    return {
      id: ga.id,
      ...momentPoint(midpointLongitude(ga.longitude, gb.longitude)),
      retrograde: !isNode && ga.id !== "sun" && ga.id !== "moon" && ga.speed + gb.speed < 0,
    };
  });
  const rahu = grahas.find((g) => g.id === "rahu")!;
  const ketu = grahas.findIndex((g) => g.id === "ketu");
  grahas[ketu] = { id: "ketu", ...momentPoint(norm360(rahu.longitude + 180)), retrograde: false };
  return {
    lagna: a.lagna && b.lagna ? momentPoint(midpointLongitude(a.lagna.longitude, b.lagna.longitude)) : null,
    grahas,
  };
}

export interface BirthPlaceTime {
  utc: number;
  latitude: number;
  longitude: number;
  /** 出生時間是否可用（不明時不算上升） */
  timeKnown: boolean;
}

/** 時空盤：兩人出生時刻的中點、出生地經緯度的中點，在那一刻、那個地點起的盤 */
export function davisonChart(a: BirthPlaceTime, b: BirthPlaceTime, settings: MomentSettings, eph: Ephemeris): RelationFacts {
  const utc = (a.utc + b.utc) / 2;
  const latitude = (a.latitude + b.latitude) / 2;
  // 經度取較短那一段弧的中點，再換回 -180 到 180
  const mid = midpointLongitude(norm360(a.longitude), norm360(b.longitude));
  const longitude = mid > 180 ? mid - 360 : mid;
  const moment = computeMoment(utc, latitude, longitude, settings, eph);
  return {
    lagna: a.timeKnown && b.timeKnown ? moment.lagna : null,
    grahas: moment.grahas,
    utc,
    latitude,
    longitude,
  };
}
