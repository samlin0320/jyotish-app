// SPDX-License-Identifier: AGPL-3.0-only
// 日食與月食：型別、旗標的解讀，以及「從某個時刻往前或往後找 N 次食」的搜尋。
// 這一層不直接碰 Swiss Ephemeris，實際計算由 EclipseEngine 提供（見 eclipseEngine.ts）。
import { aspectBetween, type AspectInput } from "../aspects";
import type { Aspect, Orbs, PointId } from "../types";

export type EclipseKind = "solar" | "lunar";

/** 日食的種類 */
export type SolarEclipseType = "total" | "annular" | "hybrid" | "partial";
/** 月食的種類 */
export type LunarEclipseType = "total" | "partial" | "penumbral";
export type EclipseType = SolarEclipseType | LunarEclipseType;

/** 搜尋範圍：全球的食，或在指定地點看得到的食 */
export type EclipseScope = "global" | "local";
/** 搜尋方向 */
export type EclipseDirection = "forward" | "backward";

export interface GeoPlace {
  /** 東經為正 */
  longitude: number;
  /** 北緯為正 */
  latitude: number;
  /** 海拔（公尺） */
  altitude?: number;
}

/**
 * 食的各個階段，單位是儒略日（UT）。沒有發生的階段為 null。
 * 日食與月食用同一組欄位：
 * 日食的「初虧／復圓」是偏食的開始與結束，「食既／生光」是全食或環食的開始與結束。
 */
export interface EclipseContacts {
  /** 半影食始，只有月食有 */
  penumbralBegin: number | null;
  /** 初虧 */
  partialBegin: number | null;
  /** 食既（日食是全食或環食開始） */
  totalBegin: number | null;
  /** 食甚 */
  maximum: number;
  /** 生光（日食是全食或環食結束） */
  totalEnd: number | null;
  /** 復圓 */
  partialEnd: number | null;
  /** 半影食終，只有月食有 */
  penumbralEnd: number | null;
}

interface EclipseEventBase {
  scope: EclipseScope;
  contacts: EclipseContacts;
  /**
   * 食分。日食是月面遮住日面直徑的比例；月食是本影食分。
   * 半影月食的本影食分是負的或零，這時要看 penumbralMagnitude。
   */
  magnitude: number;
  /** 沙羅序列編號與序列中的第幾次；算不出來時為 null */
  sarosSeries: number | null;
  sarosMember: number | null;
  /** 當地搜尋時，食甚那一刻日（月）在所選地點的地平高度；全球搜尋時為 null */
  altitude: number | null;
}

export interface SolarEclipseEvent extends EclipseEventBase {
  kind: "solar";
  type: SolarEclipseType;
}

export interface LunarEclipseEvent extends EclipseEventBase {
  kind: "lunar";
  type: LunarEclipseType;
  /** 半影食分，只有月食有 */
  penumbralMagnitude: number;
}

export type EclipseEvent = SolarEclipseEvent | LunarEclipseEvent;

/** 搜尋的上限，避免一次算太久 */
export const MAX_ECLIPSE_RESULTS = 24;
export const DEFAULT_ECLIPSE_RESULTS = 6;

export interface EclipseEngine {
  /** 從 fromJulianDay 起找下一次（或上一次）日食；找不到時回傳 null */
  solar(fromJulianDay: number, scope: EclipseScope, place: GeoPlace, backward: boolean): EclipseEvent | null;
  /** 從 fromJulianDay 起找下一次（或上一次）月食 */
  lunar(fromJulianDay: number, scope: EclipseScope, place: GeoPlace, backward: boolean): EclipseEvent | null;
}

export interface EclipseSearchOptions {
  /** 起點（儒略日 UT） */
  fromJulianDay: number;
  /** 要日食、月食還是都要 */
  kinds: EclipseKind[];
  scope: EclipseScope;
  place: GeoPlace;
  direction: EclipseDirection;
  /** 最多幾筆 */
  count: number;
}

/* ---------- Swiss Ephemeris 的旗標 ---------- */

/** swisseph 的食別旗標。和 @swisseph/core 的 EclipseType 列舉同值，這裡自己寫一份以免相依型別 */
export const ECLIPSE_FLAG = {
  central: 1,
  nonCentral: 2,
  total: 4,
  annular: 8,
  partial: 16,
  annularTotal: 32,
  penumbral: 64,
} as const;

/** 由旗標判定日食的種類。混合食（全環食）要排在全食之前判斷 */
export function solarTypeFromFlags(flags: number): SolarEclipseType {
  if (flags & ECLIPSE_FLAG.annularTotal) return "hybrid";
  if (flags & ECLIPSE_FLAG.total) return "total";
  if (flags & ECLIPSE_FLAG.annular) return "annular";
  return "partial";
}

/** 由旗標判定月食的種類 */
export function lunarTypeFromFlags(flags: number): LunarEclipseType {
  if (flags & ECLIPSE_FLAG.total) return "total";
  if (flags & ECLIPSE_FLAG.partial) return "partial";
  return "penumbral";
}

/** swisseph 用 0 表示「這個階段沒有發生」 */
export function contactOrNull(julianDay: number): number | null {
  return Number.isFinite(julianDay) && julianDay > 0 ? julianDay : null;
}

/** 食甚之後的下一個階段時刻，用來判斷一筆結果是不是真的往前（或往後）推進了 */
const SEARCH_NUDGE_DAYS = 1;

/**
 * 從起點往一個方向找出連續數次食。
 * 每找到一筆就把游標挪到那次食甚之後（或之前）一天，避免同一筆被重複找到。
 * 日食與月食各自搜尋，最後依時間排序。
 */
export function searchEclipses(engine: EclipseEngine, options: EclipseSearchOptions): EclipseEvent[] {
  const backward = options.direction === "backward";
  const limit = Math.min(Math.max(1, Math.floor(options.count)), MAX_ECLIPSE_RESULTS);
  const found: EclipseEvent[] = [];

  for (const kind of options.kinds) {
    let cursor = options.fromJulianDay;
    let previous: number | null = null;
    for (let i = 0; i < limit; i++) {
      const event =
        kind === "solar"
          ? engine.solar(cursor, options.scope, options.place, backward)
          : engine.lunar(cursor, options.scope, options.place, backward);
      if (!event) break;
      const maximum = event.contacts.maximum;
      // 這一筆沒有比上一筆更晚（或更早）就停下來，避免同一筆被重複收下或無窮迴圈
      if (previous !== null && (backward ? maximum >= previous : maximum <= previous)) break;
      found.push(event);
      previous = maximum;
      cursor = maximum + (backward ? -SEARCH_NUDGE_DAYS : SEARCH_NUDGE_DAYS);
    }
  }

  found.sort((a, b) => (backward ? b.contacts.maximum - a.contacts.maximum : a.contacts.maximum - b.contacts.maximum));
  return found.slice(0, limit);
}

/** 月食要用哪一個食分顯示：半影月食沒有本影食分，改用半影食分 */
export function displayMagnitude(event: EclipseEvent): { value: number; penumbral: boolean } {
  if (event.kind === "lunar" && event.type === "penumbral") {
    return { value: event.penumbralMagnitude, penumbral: true };
  }
  return { value: event.magnitude, penumbral: false };
}

/** 整個食從頭到尾有多久（日）；只有食甚一個時刻時回傳 0 */
export function eclipseDurationDays(contacts: EclipseContacts): number {
  const start = contacts.penumbralBegin ?? contacts.partialBegin ?? contacts.maximum;
  const end = contacts.penumbralEnd ?? contacts.partialEnd ?? contacts.maximum;
  return Math.max(0, end - start);
}

/**
 * 食發生的度數對本命盤各點的相位。
 * 日食與月食都發生在日月的連線上，所以只用一個黃經去比對。
 */
export function aspectsToNatal(
  longitude: number,
  natal: AspectInput[],
  orbs: Orbs,
  id: PointId = "sun",
): Aspect[] {
  const moving: AspectInput = { id, longitude, speed: 1 };
  const hits: Aspect[] = [];
  for (const point of natal) {
    const aspect = aspectBetween(moving, point, orbs);
    if (aspect) hits.push(aspect);
  }
  return hits.sort((a, b) => a.orb - b.orb);
}
