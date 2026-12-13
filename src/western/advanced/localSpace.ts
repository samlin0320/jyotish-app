// SPDX-License-Identifier: AGPL-3.0-only
// 地平占星（local space）：把每一顆星在出生當下的「方位角」與「地平高度」算出來，
// 也就是站在出生地往哪個方向看會看到這顆星。
//
// 不另外開 Swiss Ephemeris 實體：黃道座標換成赤道座標、再換成地平座標都是標準球面三角，
// 需要的兩個外部數值（真黃赤交角、地方恆星時）都能從既有的 WesternEphemeris 介面取得——
// 地方恆星時等於天頂的赤經（RAMC），而天頂由 eph.houses() 給。
import { norm360 } from "@/core/zodiac";
import { findAspects, type AspectInput } from "@/western/aspects";
import type { Aspect, Orbs, PointId } from "@/western/types";

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** 方位相位的容許度範圍（度） */
export const MIN_AZIMUTH_ORB = 1;
export const MAX_AZIMUTH_ORB = 10;
export const DEFAULT_AZIMUTH_ORB = 7;

export interface EquatorialPosition {
  /** 赤經，0 到 360 */
  rightAscension: number;
  /** 赤緯，−90 到 90 */
  declination: number;
}

export interface HorizontalPosition {
  /** 方位角，以正北為 0°、向東增加，0 到 360 */
  azimuth: number;
  /** 地平高度，−90 到 90。正值表示在地平線上 */
  altitude: number;
}

export interface LocalSpacePoint extends HorizontalPosition {
  id: PointId;
  longitude: number;
}

/** 黃道座標換成赤道座標。obliquity 是真黃赤交角（度） */
export function eclipticToEquatorial(
  longitude: number,
  latitude: number,
  obliquity: number,
): EquatorialPosition {
  const l = longitude * RAD;
  const b = latitude * RAD;
  const e = obliquity * RAD;
  const sinDec = Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l);
  const declination = Math.asin(Math.max(-1, Math.min(1, sinDec))) * DEG;
  const y = Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e);
  const x = Math.cos(l);
  return { rightAscension: norm360(Math.atan2(y, x) * DEG), declination };
}

/**
 * 赤道座標換成地平座標。
 * localSiderealTime 與 rightAscension 都用度；geoLatitude 是觀測地緯度（北為正）。
 * 方位角以**正北為 0°、向東增加**，與羅盤一致。
 */
export function equatorialToHorizontal(
  { rightAscension, declination }: EquatorialPosition,
  localSiderealTime: number,
  geoLatitude: number,
): HorizontalPosition {
  const h = (localSiderealTime - rightAscension) * RAD;
  const d = declination * RAD;
  const p = geoLatitude * RAD;
  const sinAlt = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * DEG;
  // atan2 的這一組參數給出「由南起算、往西為正」的方位角，加 180° 換成由北起算、往東為正
  const y = Math.sin(h);
  const x = Math.cos(h) * Math.sin(p) - Math.tan(d) * Math.cos(p);
  const azimuth = norm360(Math.atan2(y, x) * DEG + 180);
  return { azimuth, altitude };
}

/**
 * 地方恆星時（度）＝ 天頂的赤經。
 * 天頂在黃道上的黃緯是 0，所以只要把它的黃經換成赤經就是 RAMC。
 */
export function localSiderealTimeFromMc(mcLongitude: number, obliquity: number): number {
  return eclipticToEquatorial(mcLongitude, 0, obliquity).rightAscension;
}

export interface LocalSpaceInput {
  id: PointId;
  longitude: number;
  latitude: number;
}

/** 一整組點的地平位置 */
export function localSpacePositions(
  points: LocalSpaceInput[],
  localSiderealTime: number,
  geoLatitude: number,
  obliquity: number,
): LocalSpacePoint[] {
  return points.map((p) => {
    const equatorial = eclipticToEquatorial(p.longitude, p.latitude, obliquity);
    const horizontal = equatorialToHorizontal(equatorial, localSiderealTime, geoLatitude);
    return { id: p.id, longitude: p.longitude, ...horizontal };
  });
}

/** 八個方位的分界，用來把方位角說成「東北偏北」這種話 */
const COMPASS = [
  "北",
  "北北東",
  "東北",
  "東北偏東",
  "東",
  "東南偏東",
  "東南",
  "南南東",
  "南",
  "南南西",
  "西南",
  "西南偏西",
  "西",
  "西北偏西",
  "西北",
  "北北西",
] as const;

/** 方位角換成十六方位的名稱 */
export function compassName(azimuth: number): string {
  const index = Math.round(norm360(azimuth) / 22.5) % 16;
  return COMPASS[index];
}

/**
 * 方位之間的相位。
 * 地平占星的慣例是把方位角當成一個圓周來找合、沖、刑、拱、六合，五種相位共用同一個容許度。
 */
export function azimuthAspects(points: LocalSpacePoint[], orb: number): Aspect[] {
  const orbs: Orbs = { conjunction: orb, opposition: orb, trine: orb, square: orb, sextile: orb };
  const inputs: AspectInput[] = points.map((p) => ({ id: p.id, longitude: p.azimuth, speed: 0 }));
  return findAspects(inputs, orbs).sort((a, b) => a.orb - b.orb);
}
