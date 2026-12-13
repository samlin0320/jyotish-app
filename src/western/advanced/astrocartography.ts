// SPDX-License-Identifier: AGPL-3.0-only
// 地點占星（astrocartography）：算出每顆星「在天頂、天底、上升、下降」的那些地理位置。
//
// 四種線的定義（以天體本身是否在子午線上／地平線上為準，也就是 in mundo 的做法）：
// - 天頂線（MC）：地方恆星時等於該星赤經的經線 → 地理經度 = 赤經 − 格林恆星時。
// - 天底線（IC）：天頂線的對面經線。
// - 上升線（ASC）／下降線（DSC）：該星高度為 0 的地方。由 cos H = −tanφ·tanδ 解出時角，
//   取負的那一支是上升（東邊），正的那一支是下降（西邊），再換成地理經度。
//   |tanφ·tanδ| > 1 的緯度沒有解（該星在那裡恆升或恆沒），那一段就沒有線。
//
// 不依賴任何地圖資料或外部服務；回傳的是純粹的經緯度。
import { norm360 } from "@/core/zodiac";
import { eclipticToEquatorial, type EquatorialPosition } from "./localSpace";
import type { PlanetId } from "@/western/types";

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** 上升／下降線取樣的緯度上下限。再往極區走線條會貼著極點，畫出來沒有意義 */
export const MAX_LINE_LATITUDE = 72;
/** 取樣間隔（度） */
export const LINE_STEP_DEGREES = 2;

export type AstroLineKind = "mc" | "ic" | "asc" | "dsc";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface AstroLine {
  planet: PlanetId;
  kind: AstroLineKind;
  /** 由南往北排列的取樣點。天頂、天底線是經線，只有兩個端點 */
  points: GeoPoint[];
}

export interface BodyEquatorial extends EquatorialPosition {
  planet: PlanetId;
}

/** 把經度折到 [−180, 180)。±180° 是同一條經線，這裡一律取 −180 */
export function wrapLongitude(longitude: number): number {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/**
 * 格林恆星時（度）。
 * 地方恆星時＝格林恆星時＋當地地理經度，所以反過來就能由出生地的恆星時求出格林恆星時。
 */
export function greenwichSiderealTime(localSiderealTime: number, geoLongitude: number): number {
  return norm360(localSiderealTime - geoLongitude);
}

/** 天頂線（或天底線）所在的地理經度 */
export function meridianLongitude(rightAscension: number, gmst: number, opposite = false): number {
  return wrapLongitude(rightAscension + (opposite ? 180 : 0) - gmst);
}

/**
 * 某個緯度上，這顆星正在上升（或下降）的地理經度。
 * 那個緯度上沒有解（恆升或恆沒）時回傳 null。
 */
export function horizonLongitudeAt(
  { rightAscension, declination }: EquatorialPosition,
  gmst: number,
  latitude: number,
  rising: boolean,
): number | null {
  const cosH = -Math.tan(latitude * RAD) * Math.tan(declination * RAD);
  if (!Number.isFinite(cosH) || Math.abs(cosH) > 1) return null;
  const hourAngle = Math.acos(cosH) * DEG;
  // 時角為負表示天體在子午線東邊，正在往上升
  const h = rising ? -hourAngle : hourAngle;
  return wrapLongitude(rightAscension + h - gmst);
}

/** 黃道位置換成這裡要用的赤道位置 */
export function toEquatorial(
  planet: PlanetId,
  longitude: number,
  latitude: number,
  obliquity: number,
): BodyEquatorial {
  return { planet, ...eclipticToEquatorial(longitude, latitude, obliquity) };
}

/** 一顆星的四條線 */
export function linesOf(body: BodyEquatorial, gmst: number, step = LINE_STEP_DEGREES): AstroLine[] {
  const meridian = (kind: AstroLineKind, opposite: boolean): AstroLine => {
    const longitude = meridianLongitude(body.rightAscension, gmst, opposite);
    return {
      planet: body.planet,
      kind,
      points: [
        { latitude: -MAX_LINE_LATITUDE, longitude },
        { latitude: MAX_LINE_LATITUDE, longitude },
      ],
    };
  };

  const horizon = (kind: AstroLineKind, rising: boolean): AstroLine => {
    const points: GeoPoint[] = [];
    for (let latitude = -MAX_LINE_LATITUDE; latitude <= MAX_LINE_LATITUDE + 1e-9; latitude += step) {
      const longitude = horizonLongitudeAt(body, gmst, latitude, rising);
      if (longitude !== null) points.push({ latitude, longitude });
    }
    return { planet: body.planet, kind, points };
  };

  return [meridian("mc", false), meridian("ic", true), horizon("asc", true), horizon("dsc", false)];
}

/** 一整組星體的所有線 */
export function astroLines(bodies: BodyEquatorial[], gmst: number, step = LINE_STEP_DEGREES): AstroLine[] {
  return bodies.flatMap((body) => linesOf(body, gmst, step));
}

export interface LineDistance {
  planet: PlanetId;
  kind: AstroLineKind;
  /** 這條線在該緯度上的地理經度 */
  longitude: number;
  /** 與目標地點的東西向距離（度），已乘上緯度的收斂係數 cos(緯度) */
  distance: number;
}

/** 預設的「附近」範圍（度） */
export const DEFAULT_NEAR_DEGREES = 5;
export const MAX_NEAR_DEGREES = 20;

/**
 * 經過某個地點附近的線。
 * 距離取「同一緯度上的經度差」再乘以 cos(緯度)，也就是沿著緯圈量的東西向距離，單位是度。
 * 這是地點占星常用的近似做法，不是大圓距離。
 */
export function linesNear(
  place: GeoPoint,
  bodies: BodyEquatorial[],
  gmst: number,
  maxDegrees: number,
): LineDistance[] {
  const shrink = Math.cos(place.latitude * RAD);
  const found: LineDistance[] = [];
  for (const body of bodies) {
    const candidates: { kind: AstroLineKind; longitude: number | null }[] = [
      { kind: "mc", longitude: meridianLongitude(body.rightAscension, gmst, false) },
      { kind: "ic", longitude: meridianLongitude(body.rightAscension, gmst, true) },
      { kind: "asc", longitude: horizonLongitudeAt(body, gmst, place.latitude, true) },
      { kind: "dsc", longitude: horizonLongitudeAt(body, gmst, place.latitude, false) },
    ];
    for (const { kind, longitude } of candidates) {
      if (longitude === null) continue;
      const distance = Math.abs(wrapLongitude(longitude - place.longitude)) * shrink;
      if (distance <= maxDegrees) found.push({ planet: body.planet, kind, longitude, distance });
    }
  }
  return found.sort((a, b) => a.distance - b.distance);
}
