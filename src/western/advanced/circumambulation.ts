// SPDX-License-Identifier: AGPL-3.0-only
// 繞行（circumambulation through the bounds）：古希臘的推運法。指示星沿黃道往前走，
// 每進入一段「界」就換一位界主星掌管那一段人生。與主限推運的差別在量弧的方式——
// 繞行用的是**星座上升表**（各段黃道在出生緯度的上升時間，也就是斜上升差），
// 不是普拉西度半弧法。
//
// 參考來源那一頁的設定列寫的是「星座上升表 · 一度推進一年 · 0-120歲 · 埃及界」，
// 本模組就照這一組做，另外把鑰匙開成選項（托勒密 1°／年，或奈波德）。
import { norm360 } from "@/core/zodiac";
import { EGYPTIAN_TERMS, type TermBound } from "@/western/classical/dignities";
import type { PlanetId } from "@/western/types";
import { eclipticToEquatorial } from "./localSpace";
import { MAX_DIRECTION_AGE, arcToYears, obliqueAscension, type DirectionKey } from "./primaryDirections";

/** 黃道上某一點（黃緯取 0）的斜上升。高緯度無解時回傳 null */
export function obliqueAscensionOf(longitude: number, latitude: number, obliquity: number): number | null {
  return obliqueAscension(eclipticToEquatorial(norm360(longitude), 0, obliquity), latitude);
}

/**
 * 從 from 走到 to 的上升弧（度），也就是這一段黃道在該緯度的上升時間。
 * 一律往黃道順行方向算，所以結果落在 [0, 360)。高緯度無解時回傳 null。
 */
export function ascensionalArc(
  from: number,
  to: number,
  latitude: number,
  obliquity: number,
): number | null {
  const a = obliqueAscensionOf(from, latitude, obliquity);
  const b = obliqueAscensionOf(to, latitude, obliquity);
  if (a === null || b === null) return null;
  return norm360(b - a);
}

/** 一個星座在該緯度的上升時間 */
export function signRisingTime(sign: number, latitude: number, obliquity: number): number | null {
  return ascensionalArc(sign * 30, sign * 30 + 30, latitude, obliquity);
}

/** 十二星座的上升表 */
export function risingTimes(latitude: number, obliquity: number): (number | null)[] {
  return Array.from({ length: 12 }, (_, sign) => signRisingTime(sign, latitude, obliquity));
}

export interface BoundStart {
  /** 這一段界的起點黃經 */
  longitude: number;
  ruler: PlanetId;
  sign: number;
}

/** 整圈 60 段埃及界的起點，依黃經排序 */
export function boundStarts(): BoundStart[] {
  const list: BoundStart[] = [];
  EGYPTIAN_TERMS.forEach((bounds: readonly TermBound[], sign: number) => {
    for (const bound of bounds) {
      list.push({ longitude: sign * 30 + bound.from, ruler: bound.ruler, sign });
    }
  });
  return list;
}

export interface BoundPeriod {
  ruler: PlanetId;
  sign: number;
  /** 這一段界的起點與終點黃經 */
  fromLongitude: number;
  toLongitude: number;
  /** 指示星走到這一段起點時的累積上升弧（度）。第一段是 0 */
  arc: number;
  startAge: number;
  endAge: number;
}

export interface CircumambulationOptions {
  latitude: number;
  obliquity: number;
  key: DirectionKey;
  maxAge?: number;
}

/**
 * 指示星從它所在的位置開始，依序走過各段界，直到超過上限年歲。
 * 第一段是指示星當下所在的那一段界，起算年歲為 0。
 */
export function circumambulation(
  significatorLongitude: number,
  options: CircumambulationOptions,
): BoundPeriod[] {
  const { latitude, obliquity, key } = options;
  const maxAge = options.maxAge ?? MAX_DIRECTION_AGE;
  const start = norm360(significatorLongitude);
  if (obliqueAscensionOf(start, latitude, obliquity) === null) return [];

  const starts = boundStarts();
  // 從指示星所在的那一段開始，依黃道順序往前繞
  const index = starts.findIndex((b, i) => {
    const next = starts[(i + 1) % starts.length].longitude;
    const end = next <= b.longitude ? next + 360 : next;
    const s = start < b.longitude ? start + 360 : start;
    return s >= b.longitude && s < end;
  });
  if (index < 0) return [];

  const periods: BoundPeriod[] = [];
  let cursor = start;
  let arc = 0;
  for (let step = 0; step < 400; step += 1) {
    const current = starts[(index + step) % starts.length];
    const next = starts[(index + step + 1) % starts.length];
    const toLongitude = next.longitude;
    const span = ascensionalArc(cursor, toLongitude, latitude, obliquity);
    if (span === null) break;
    const startAge = arcToYears(arc, key);
    if (startAge > maxAge) break;
    const endAge = arcToYears(arc + span, key);
    periods.push({
      ruler: current.ruler,
      sign: current.sign,
      fromLongitude: cursor,
      toLongitude,
      arc,
      startAge,
      endAge,
    });
    arc += span;
    cursor = toLongitude;
  }
  return periods;
}
