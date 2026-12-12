// SPDX-License-Identifier: AGPL-3.0-only
// 阿拉伯點（希臘化時期稱為 lots、克洛伊）：福點、精神點、愛情點、必要點、勇氣點、勝利點、復仇點，
// 以及讓使用者自訂「A + B − C」的算法。
//
// 採用的流派：Paulus Alexandrinus《Introductory Matters》第 23 章的七行星克洛伊，也就是現代希臘化占星
// 常見的那一份對照表。七個點都是「上升 + B − C」，夜生盤把 B 與 C 互換：
//   福點 B 月 C 日、精神點 B 日 C 月、必要點 B 福點 C 水、愛情點 B 精神點 C 金、
//   勇氣點 B 福點 C 火、勝利點 B 精神點 C 木、復仇點 B 福點 C 土。
// 福點本身直接呼叫 src/western/chart.ts 的 fortuneLongitude()，和本命盤那一頁用的是同一段程式與同一套晝夜判斷。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { fortuneLongitude } from "@/western/chart";

export type LotId = "fortune" | "spirit" | "necessity" | "eros" | "courage" | "victory" | "nemesis";

/** 公式裡可以當項的東西：上升、七顆古典行星，以及先算出來的福點與精神點 */
export type LotTermId =
  | "asc"
  | "sun"
  | "moon"
  | "mercury"
  | "venus"
  | "mars"
  | "jupiter"
  | "saturn"
  | "fortune"
  | "spirit";

export const LOT_TERMS: LotTermId[] = [
  "asc",
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "fortune",
  "spirit",
];

export interface LotDefinition {
  id: LotId;
  /** 日生盤的公式為「上升 + add − subtract」，夜生盤把兩項互換 */
  add: LotTermId;
  subtract: LotTermId;
}

/** 七個阿拉伯點的定義，依傳統的七行星順序（月、日、水、金、火、木、土）排列 */
export const LOT_DEFINITIONS: readonly LotDefinition[] = [
  { id: "fortune", add: "moon", subtract: "sun" },
  { id: "spirit", add: "sun", subtract: "moon" },
  { id: "necessity", add: "fortune", subtract: "mercury" },
  { id: "eros", add: "spirit", subtract: "venus" },
  { id: "courage", add: "fortune", subtract: "mars" },
  { id: "victory", add: "spirit", subtract: "jupiter" },
  { id: "nemesis", add: "fortune", subtract: "saturn" },
];

/** 算一個點需要的黃經。全部是回歸黃經，0 到 360 */
export interface LotPositions {
  asc: number;
  sun: number;
  moon: number;
  mercury: number;
  venus: number;
  mars: number;
  jupiter: number;
  saturn: number;
}

export interface LotResult {
  id: LotId;
  longitude: number;
  sign: number;
  degree: number;
  /** 實際採用的公式：上升 + add − subtract（已經套用晝夜） */
  add: LotTermId;
  subtract: LotTermId;
  /** 這個點所在的宮位；沒有宮頭資料時為 null */
  house: number | null;
}

/** 「A + B − C」的通用算法 */
export function lotLongitude(a: number, b: number, c: number): number {
  return norm360(a + b - c);
}

/** 取出公式裡某一項的黃經；fortune 與 spirit 要先算好才查得到 */
export function lotTermLongitude(
  term: LotTermId,
  positions: LotPositions,
  resolved: Partial<Record<LotId, number>> = {},
): number | null {
  if (term === "fortune" || term === "spirit") {
    const value = resolved[term];
    return value === undefined ? null : value;
  }
  // 自訂公式可能來自瀏覽器裡存的舊設定，認不出來的項目一律回傳 null
  const value = positions[term as keyof LotPositions];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * 七個阿拉伯點。isDayChart 為 true 用日生盤公式，false 用夜生盤公式。
 * houseOf 可以傳入把黃經換成宮位的函式（例如 houseOfLongitude 配上宮頭）。
 */
export function computeLots(
  positions: LotPositions,
  isDayChart: boolean,
  houseOf?: (longitude: number) => number | null,
): LotResult[] {
  const resolved: Partial<Record<LotId, number>> = {};
  const results: LotResult[] = [];

  for (const def of LOT_DEFINITIONS) {
    // 夜生盤把加項與減項互換
    const add = isDayChart ? def.add : def.subtract;
    const subtract = isDayChart ? def.subtract : def.add;
    let longitude: number;
    if (def.id === "fortune") {
      // 和本命盤同一段程式：日生盤為上升 + 月 − 日，夜生盤相反
      longitude = fortuneLongitude(positions.asc, positions.sun, positions.moon, isDayChart);
    } else {
      const b = lotTermLongitude(add, positions, resolved);
      const c = lotTermLongitude(subtract, positions, resolved);
      if (b === null || c === null) continue;
      longitude = lotLongitude(positions.asc, b, c);
    }
    resolved[def.id] = longitude;
    results.push({
      id: def.id,
      longitude,
      sign: rashiOf(longitude),
      degree: degreeInRashi(longitude),
      add,
      subtract,
      house: houseOf ? houseOf(longitude) : null,
    });
  }
  return results;
}

export interface CustomLotSpec {
  a: LotTermId;
  b: LotTermId;
  c: LotTermId;
  /** true 時夜生盤自動把 B 與 C 互換（傳統上大部分的點都這樣處理） */
  reverseAtNight: boolean;
}

export interface CustomLotResult {
  longitude: number;
  sign: number;
  degree: number;
  a: LotTermId;
  b: LotTermId;
  c: LotTermId;
  house: number | null;
}

/** 自訂的「A + B − C」。傳進來的 lots 用來支援以福點或精神點當項 */
export function computeCustomLot(
  spec: CustomLotSpec,
  positions: LotPositions,
  isDayChart: boolean,
  lots: LotResult[] = [],
  houseOf?: (longitude: number) => number | null,
): CustomLotResult | null {
  const resolved: Partial<Record<LotId, number>> = {};
  for (const lot of lots) resolved[lot.id] = lot.longitude;

  const swap = spec.reverseAtNight && !isDayChart;
  const b = swap ? spec.c : spec.b;
  const c = swap ? spec.b : spec.c;
  const av = lotTermLongitude(spec.a, positions, resolved);
  const bv = lotTermLongitude(b, positions, resolved);
  const cv = lotTermLongitude(c, positions, resolved);
  if (av === null || bv === null || cv === null) return null;

  const longitude = lotLongitude(av, bv, cv);
  return {
    longitude,
    sign: rashiOf(longitude),
    degree: degreeInRashi(longitude),
    a: spec.a,
    b,
    c,
    house: houseOf ? houseOf(longitude) : null,
  };
}
