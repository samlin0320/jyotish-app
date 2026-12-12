// SPDX-License-Identifier: AGPL-3.0-only
// Bhava／Chalit 盤的宮位。
// 預設是等宮制：以上升點的度數當第一宮的中點，每一宮 30°，
// 所以第一宮是「上升點前 15° 到後 15°」。星落在哪一宮看它的黃經落在哪一段，
// 靠近星座頭尾的星可能和整宮制差一宮。
// 另外可以選分宮制、參考點、第一宮以參考點為中點或起點。
import type { QuadrantHouseSystem } from "./types";
import { QUADRANT_HOUSE_SYSTEMS } from "./types";
import { NAKSHATRA_SPAN } from "./constants";
import { norm360 } from "./zodiac";

export interface BhavaHouse {
  /** 1 到 12 */
  house: number;
  /** 這一宮對應的星座，0 = 牡羊 */
  rashi: number;
  /** 宮頭 */
  cusp: number;
  /** 起點的黃經，0 到 360 */
  start: number;
  /** 中點的黃經，0 到 360 */
  middle: number;
  /** 終點的黃經，0 到 360 */
  end: number;
}

/** 分宮制：equal = 每宮 30°；rasi = 一個星座一宮；pada = 以 nakshatra pada 中點為準的等宮；其餘是象限制 */
export const BHAVA_SYSTEMS = ["equal", "rasi", "pada", ...QUADRANT_HOUSE_SYSTEMS] as const;
export type BhavaSystem = (typeof BHAVA_SYSTEMS)[number];
/** 第一宮裡參考點的位置：middle = 參考點在宮的中點，start = 參考點在宮的起點 */
export type BhavaAnchor = "middle" | "start";

export interface BhavaInput {
  /** 上升點的黃經 */
  lagna: number;
  system?: BhavaSystem;
  anchor?: BhavaAnchor;
  /**
   * 參考點不是上升時，給參考點的黃經：宮頭落在每個星座裡「參考點的星座內度數」那一度，
   * 第一宮是包含上升點的那一宮。此時象限制一律改用每宮 30°。
   */
  reference?: number;
  /** 參考點的星座內度數改從星座尾端倒著算（羅睺、計都用） */
  reverseDegree?: boolean;
  /** 象限制第 1 到第 12 宮的宮頭；沒有給的話退回等宮制 */
  quadrantCusps?: number[] | null;
}

const rashiOfLongitude = (longitude: number) => Math.min(11, Math.floor(norm360(longitude) / 30));
/** 從 a 順著黃道走到 b 的中點 */
const midpoint = (a: number, b: number) => norm360(a + norm360(b - a) / 2);
const isQuadrant = (system: BhavaSystem): system is QuadrantHouseSystem =>
  (QUADRANT_HOUSE_SYSTEMS as readonly string[]).includes(system);
const PADA_SPAN = NAKSHATRA_SPAN / 4;

/** 參考點所在 nakshatra pada 的中點 */
export function padaMidpoint(longitude: number): number {
  const l = norm360(longitude);
  return Math.floor(l / PADA_SPAN) * PADA_SPAN + PADA_SPAN / 2;
}

/** 十二宮的宮頭、起點、中點、終點 */
export function bhavaLayout(input: BhavaInput): BhavaHouse[] {
  const lagna = norm360(input.lagna);
  const anchor = input.anchor ?? "middle";
  let system = input.system ?? "equal";
  const hasReference = input.reference !== undefined;
  if (isQuadrant(system) && (hasReference || !input.quadrantCusps || input.quadrantCusps.length !== 12)) system = "equal";

  // 第一宮的基準點：上升，或是「每個星座的第 d 度」當中包住上升的那一個
  let base = lagna;
  let degreeInSign = lagna % 30;
  if (hasReference) {
    const d = norm360(input.reference!) % 30;
    degreeInSign = input.reverseDegree ? 30 - d : d;
    const back = anchor === "middle" ? 15 : 0;
    // 找出 start <= 上升 < start + 30 的那一宮
    const offset = norm360(lagna - degreeInSign + back);
    base = norm360(degreeInSign + Math.floor(offset / 30) * 30);
  }

  if (system === "rasi") {
    const first = rashiOfLongitude(lagna);
    return Array.from({ length: 12 }, (_, i) => {
      const rashi = (first + i) % 12;
      const start = rashi * 30;
      return { house: i + 1, rashi, cusp: start, start, middle: norm360(start + (degreeInSign % 30)), end: norm360(start + 30) };
    });
  }

  if (isQuadrant(system)) {
    const cusps = input.quadrantCusps!.map(norm360);
    return cusps.map((cusp, i) => {
      const next = cusps[(i + 1) % 12];
      const prev = cusps[(i + 11) % 12];
      if (anchor === "start") {
        return { house: i + 1, rashi: rashiOfLongitude(cusp), cusp, start: cusp, middle: midpoint(cusp, next), end: next };
      }
      return { house: i + 1, rashi: rashiOfLongitude(cusp), cusp, start: midpoint(prev, cusp), middle: cusp, end: midpoint(cusp, next) };
    });
  }

  if (system === "pada") base = padaMidpoint(base);
  return Array.from({ length: 12 }, (_, i) => {
    const cusp = norm360(base + i * 30);
    if (anchor === "start") {
      const middle = norm360(cusp + 15);
      return { house: i + 1, rashi: rashiOfLongitude(middle), cusp, start: cusp, middle, end: norm360(cusp + 30) };
    }
    return { house: i + 1, rashi: rashiOfLongitude(cusp), cusp, start: norm360(cusp - 15), middle: cusp, end: norm360(cusp + 15) };
  });
}

/** 這個黃經落在第幾宮（1 到 12）。剛好在分界上的算進後一宮 */
export function houseOfLongitude(houses: BhavaHouse[], longitude: number): number {
  const l = norm360(longitude);
  for (const h of houses) {
    const span = norm360(h.end - h.start) || 360;
    if (norm360(l - h.start) < span) return h.house;
  }
  // 浮點誤差造成的縫隙：歸到起點最接近的那一宮
  let best = houses[0];
  for (const h of houses) if (norm360(l - h.start) < norm360(l - best.start)) best = h;
  return best.house;
}

/** 等宮制的十二宮（以上升點為第一宮中點） */
export function bhavaHouses(lagnaLongitude: number): BhavaHouse[] {
  return bhavaLayout({ lagna: lagnaLongitude });
}

/** 等宮制下這個黃經落在第幾宮（1 到 12）。剛好在分界上的算進後一宮 */
export function bhavaHouseOf(longitude: number, lagnaLongitude: number): number {
  const offset = norm360(longitude - lagnaLongitude + 15);
  return Math.min(11, Math.floor(offset / 30)) + 1;
}
