// SPDX-License-Identifier: AGPL-3.0-only
// 度數相關的傳統資料表：緊要度數（critical degrees）與各星座的曜升度數（exaltation degrees）。
// 「特徵」與「特殊度數」兩個分頁共用這一份。
//
// 採用的流派：
// - 緊要度數沿用月亮每日平均行度 13°20′ 切出的二十八宿起點，整理成常見的三組：
//   啟動（本位）星座 0°、13°、26°；固定星座 9°、21°；變動星座 4°、17°。
//   判定方式是「度數落在那一度之內」，也就是無條件捨去後等於表上的數字（13°52′ 算 13°）。
// - 曜升度數用傳統的精確擢升度：牡羊 19°（太陽）、金牛 3°（月亮）、雙子 3°（北交點）、
//   巨蟹 15°（木星）、處女 15°（水星）、天秤 21°（土星）、射手 3°（南交點）、
//   摩羯 28°（火星）、雙魚 27°（金星）。獅子、天蠍、水瓶沒有擢升度。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import type { PointId } from "@/western/types";

/** 0 啟動（本位）、1 固定、2 變動 */
export type Modality = 0 | 1 | 2;

export const MODALITY_ZH: Record<Modality, string> = { 0: "本位", 1: "固定", 2: "變動" };

export function modalityOf(sign: number): Modality {
  return (sign % 3) as Modality;
}

/** 三種星座各自的緊要度數 */
export const CRITICAL_DEGREES: Record<Modality, readonly number[]> = {
  0: [0, 13, 26],
  1: [9, 21],
  2: [4, 17],
};

export interface CriticalHit {
  modality: Modality;
  /** 表上的那一度 */
  degree: number;
}

/** 這個黃經是不是落在緊要度數裡；不是的話回傳 null */
export function criticalDegreeAt(longitude: number): CriticalHit | null {
  const sign = rashiOf(longitude);
  const modality = modalityOf(sign);
  const whole = Math.floor(degreeInRashi(longitude));
  const hit = CRITICAL_DEGREES[modality].find((d) => d === whole);
  return hit === undefined ? null : { modality, degree: hit };
}

export interface ExaltationDegree {
  /** 在這個星座擢升的星體 */
  id: PointId;
  /** 星座內的度數 */
  degree: number;
}

/** 各星座的曜升度數，索引 0 = 牡羊；沒有的星座為 null */
export const SIGN_EXALTATION_DEGREE: readonly (ExaltationDegree | null)[] = [
  { id: "sun", degree: 19 },
  { id: "moon", degree: 3 },
  { id: "northNode", degree: 3 },
  { id: "jupiter", degree: 15 },
  null,
  { id: "mercury", degree: 15 },
  { id: "saturn", degree: 21 },
  null,
  { id: "southNode", degree: 3 },
  { id: "mars", degree: 28 },
  null,
  { id: "venus", degree: 27 },
];

export interface ExaltationHit {
  sign: number;
  /** 這個星座的曜升度數 */
  degree: number;
  /** 在這個星座擢升的星體 */
  id: PointId;
  /** 實際位置減掉曜升度數（正值代表已經走過） */
  delta: number;
}

/**
 * 這個黃經是不是落在所在星座的曜升度數附近。
 * orb 是容許度（度），預設 1°；星座沒有曜升度數時回傳 null。
 */
export function exaltationDegreeAt(longitude: number, orb = 1): ExaltationHit | null {
  const sign = rashiOf(longitude);
  const entry = SIGN_EXALTATION_DEGREE[sign];
  if (!entry) return null;
  const delta = degreeInRashi(longitude) - entry.degree;
  if (Math.abs(delta) > orb) return null;
  return { sign, degree: entry.degree, id: entry.id, delta };
}

/** 兩個黃經是不是「同度」：各自在自己星座裡的整數度相同 */
export function sameWholeDegree(a: number, b: number): boolean {
  return Math.floor(degreeInRashi(norm360(a))) === Math.floor(degreeInRashi(norm360(b)));
}

export interface SpecialDegreeInput {
  id: PointId;
  longitude: number;
}

export interface SpecialDegreeRow {
  id: PointId;
  longitude: number;
  sign: number;
  degree: number;
  /** 落在緊要度數時的資料 */
  critical: CriticalHit | null;
  /** 落在所在星座的曜升度數附近時的資料 */
  exaltation: ExaltationHit | null;
}

/** 落在特殊度數上的點。沒有命中任何一項的點不列入 */
export function specialDegreeRows(points: SpecialDegreeInput[], exaltationOrb = 1): SpecialDegreeRow[] {
  const rows: SpecialDegreeRow[] = [];
  for (const point of points) {
    const longitude = norm360(point.longitude);
    const critical = criticalDegreeAt(longitude);
    const exaltation = exaltationDegreeAt(longitude, exaltationOrb);
    if (!critical && !exaltation) continue;
    rows.push({
      id: point.id,
      longitude,
      sign: rashiOf(longitude),
      degree: degreeInRashi(longitude),
      critical,
      exaltation,
    });
  }
  return rows;
}
