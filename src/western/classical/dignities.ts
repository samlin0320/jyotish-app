// SPDX-License-Identifier: AGPL-3.0-only
// 完整的本質尊貴（essential dignity）：廟、旺、三分性、界、面，以及對面的陷與弱，附上常見的尊貴分數。
// 既有的 src/western/chart.ts 只判定廟旺陷弱四種，這個檔案補上三分性、界、面，並把七欄整理成一張表。
//
// 採用的流派：
// - 廟與旺：古典七行星的傳統對應（與 constants.ts 的 SIGN_RULERS、SIGN_EXALTED 同一份）。
// - 三分性：Dorothean（都洛西亞斯）晝夜三主星，也就是 Ptolemy《Tetrabiblos》I.18 與 William Lilly
//   《Christian Astrology》尊貴表所用的那一組（火：日／木／土，土：金／月／火，風：土／水／木，水：金／火／月）。
// - 界（terms / bounds）：Egyptian terms（埃及界），Ptolemy《Tetrabiblos》I.21 所載、Lilly 尊貴表採用的那一份。
// - 面（face / decan）：迦勒底順序（土→木→火→日→金→水→月）自牡羊 0° 的第一個十度起算，第一面為火星。
// - 分數：Lilly 式的加權（廟 +5、旺 +4、三分 +3、界 +2、面 +1、陷 −5、弱 −4）。三分性只計入「當令」的那一顆
//   （日生盤算晝主星、夜生盤算夜主星），共同主星（participating）只呈現、不計分。
import { norm360, rashiOf } from "@/core/zodiac";
import { CHALDEAN_ORDER, CLASSICAL, PLANETS, SIGN_EXALTED, SIGN_RULERS, elementOf } from "@/western/constants";
import type { PlanetId } from "@/western/types";

export type DignityKind = "domicile" | "exaltation" | "triplicity" | "term" | "face" | "detriment" | "fall";

/** 尊貴分數表（Lilly 式加權） */
export const DIGNITY_SCORE: Record<DignityKind, number> = {
  domicile: 5,
  exaltation: 4,
  triplicity: 3,
  term: 2,
  face: 1,
  detriment: -5,
  fall: -4,
};

export interface TriplicityRulers {
  /** 日生盤的三分主星 */
  day: PlanetId;
  /** 夜生盤的三分主星 */
  night: PlanetId;
  /** 共同主星，晝夜都參與，但這裡不計分 */
  participating: PlanetId;
}

/** 四元素的三分性主星，索引同 elementOf()：0 火、1 土、2 風、3 水 */
export const TRIPLICITY_RULERS: readonly TriplicityRulers[] = [
  { day: "sun", night: "jupiter", participating: "saturn" },
  { day: "venus", night: "moon", participating: "mars" },
  { day: "saturn", night: "mercury", participating: "jupiter" },
  { day: "venus", night: "mars", participating: "moon" },
];

export interface TermBound {
  ruler: PlanetId;
  /** 星座內的起始度數（含） */
  from: number;
  /** 星座內的結束度數（不含） */
  to: number;
}

/** 埃及界。每個星座五段，段長相加等於 30°；索引 0 = 牡羊 */
export const EGYPTIAN_TERMS: readonly (readonly TermBound[])[] = [
  // 牡羊
  [
    { ruler: "jupiter", from: 0, to: 6 },
    { ruler: "venus", from: 6, to: 12 },
    { ruler: "mercury", from: 12, to: 20 },
    { ruler: "mars", from: 20, to: 25 },
    { ruler: "saturn", from: 25, to: 30 },
  ],
  // 金牛
  [
    { ruler: "venus", from: 0, to: 8 },
    { ruler: "mercury", from: 8, to: 14 },
    { ruler: "jupiter", from: 14, to: 22 },
    { ruler: "saturn", from: 22, to: 27 },
    { ruler: "mars", from: 27, to: 30 },
  ],
  // 雙子
  [
    { ruler: "mercury", from: 0, to: 6 },
    { ruler: "jupiter", from: 6, to: 12 },
    { ruler: "venus", from: 12, to: 17 },
    { ruler: "mars", from: 17, to: 24 },
    { ruler: "saturn", from: 24, to: 30 },
  ],
  // 巨蟹
  [
    { ruler: "mars", from: 0, to: 7 },
    { ruler: "venus", from: 7, to: 13 },
    { ruler: "mercury", from: 13, to: 19 },
    { ruler: "jupiter", from: 19, to: 26 },
    { ruler: "saturn", from: 26, to: 30 },
  ],
  // 獅子
  [
    { ruler: "jupiter", from: 0, to: 6 },
    { ruler: "venus", from: 6, to: 11 },
    { ruler: "saturn", from: 11, to: 18 },
    { ruler: "mercury", from: 18, to: 24 },
    { ruler: "mars", from: 24, to: 30 },
  ],
  // 處女
  [
    { ruler: "mercury", from: 0, to: 7 },
    { ruler: "venus", from: 7, to: 17 },
    { ruler: "jupiter", from: 17, to: 21 },
    { ruler: "mars", from: 21, to: 28 },
    { ruler: "saturn", from: 28, to: 30 },
  ],
  // 天秤
  [
    { ruler: "saturn", from: 0, to: 6 },
    { ruler: "mercury", from: 6, to: 14 },
    { ruler: "jupiter", from: 14, to: 21 },
    { ruler: "venus", from: 21, to: 28 },
    { ruler: "mars", from: 28, to: 30 },
  ],
  // 天蠍
  [
    { ruler: "mars", from: 0, to: 7 },
    { ruler: "venus", from: 7, to: 11 },
    { ruler: "mercury", from: 11, to: 19 },
    { ruler: "jupiter", from: 19, to: 24 },
    { ruler: "saturn", from: 24, to: 30 },
  ],
  // 射手
  [
    { ruler: "jupiter", from: 0, to: 12 },
    { ruler: "venus", from: 12, to: 17 },
    { ruler: "mercury", from: 17, to: 21 },
    { ruler: "saturn", from: 21, to: 26 },
    { ruler: "mars", from: 26, to: 30 },
  ],
  // 摩羯
  [
    { ruler: "mercury", from: 0, to: 7 },
    { ruler: "jupiter", from: 7, to: 14 },
    { ruler: "venus", from: 14, to: 22 },
    { ruler: "saturn", from: 22, to: 26 },
    { ruler: "mars", from: 26, to: 30 },
  ],
  // 水瓶
  [
    { ruler: "mercury", from: 0, to: 7 },
    { ruler: "venus", from: 7, to: 13 },
    { ruler: "jupiter", from: 13, to: 20 },
    { ruler: "mars", from: 20, to: 25 },
    { ruler: "saturn", from: 25, to: 30 },
  ],
  // 雙魚
  [
    { ruler: "venus", from: 0, to: 12 },
    { ruler: "jupiter", from: 12, to: 16 },
    { ruler: "mercury", from: 16, to: 19 },
    { ruler: "mars", from: 19, to: 28 },
    { ruler: "saturn", from: 28, to: 30 },
  ],
];

/** 星座內度數 0 到 30（不另外做邊界修正，交給 norm360 處理過的黃經） */
function degreeInSign(longitude: number): number {
  const lon = norm360(longitude);
  return lon - Math.floor(lon / 30) * 30;
}

/** 三分性主星。isDayChart 為 true 取晝主星，false 取夜主星 */
export function triplicityRulerOf(sign: number, isDayChart: boolean): PlanetId {
  const set = TRIPLICITY_RULERS[elementOf(sign)];
  return isDayChart ? set.day : set.night;
}

/** 三分性的共同主星 */
export function participatingRulerOf(sign: number): PlanetId {
  return TRIPLICITY_RULERS[elementOf(sign)].participating;
}

/** 這個黃經落在哪一段界 */
export function termOf(longitude: number): TermBound {
  const sign = rashiOf(longitude);
  const d = degreeInSign(longitude);
  const bounds = EGYPTIAN_TERMS[sign];
  for (const bound of bounds) {
    if (d >= bound.from && d < bound.to) return bound;
  }
  // 浮點誤差讓度數剛好等於 30 時，歸給最後一段
  return bounds[bounds.length - 1];
}

/** 界的主星 */
export function termRulerOf(longitude: number): PlanetId {
  return termOf(longitude).ruler;
}

/** 面（十度一換）的主星。迦勒底順序，牡羊 0°–10° 為火星 */
export function faceRulerOf(longitude: number): PlanetId {
  const index = Math.floor(norm360(longitude) / 10);
  // CHALDEAN_ORDER 由土星起算，火星在索引 2
  return CHALDEAN_ORDER[(index + 2) % 7];
}

/** 一整圈 36 個面的主星，索引 0 = 牡羊 0°–10° */
export function faceRulers(): PlanetId[] {
  return Array.from({ length: 36 }, (_, i) => CHALDEAN_ORDER[(i + 2) % 7]);
}

export interface DignityCell {
  /** 這一欄在這個位置的主星；沒有（例如雙子座沒有旺）時為 null */
  ruler: PlanetId | null;
  /** 主星就是這一列的星體本身 */
  isSelf: boolean;
  /** 計入總分的分數；isSelf 為 false 時是 0 */
  score: number;
}

export interface DignityRow {
  id: PlanetId;
  longitude: number;
  sign: number;
  degree: number;
  /** 七顆古典行星才判定尊貴；天王星之後的三顆只列位置 */
  classical: boolean;
  domicile: DignityCell;
  exaltation: DignityCell;
  /** 當令的三分主星（依晝夜） */
  triplicity: DignityCell;
  /** 三分性的共同主星，只呈現不計分 */
  participating: DignityCell;
  term: DignityCell;
  face: DignityCell;
  detriment: DignityCell;
  fall: DignityCell;
  /** 七欄加總（陷與弱為負） */
  score: number;
  /** 無任何本質尊貴的古典行星（peregrine，外來） */
  peregrine: boolean;
}

export interface DignityInput {
  id: PlanetId;
  longitude: number;
}

function cell(ruler: PlanetId | null, self: PlanetId, kind: DignityKind | null): DignityCell {
  const isSelf = ruler !== null && ruler === self;
  const score = isSelf && kind ? DIGNITY_SCORE[kind] : 0;
  return { ruler, isSelf, score };
}

/** 單顆星的尊貴列。isDayChart 為 null（出生時間不明）時以日生盤計算三分性，並在介面上註明 */
export function dignityRowOf(input: DignityInput, isDayChart: boolean): DignityRow {
  const longitude = norm360(input.longitude);
  const sign = rashiOf(longitude);
  const opposite = (sign + 6) % 12;
  const classical = CLASSICAL.includes(input.id);
  const self = input.id;

  const domicile = cell(SIGN_RULERS[sign], self, classical ? "domicile" : null);
  const exaltation = cell(SIGN_EXALTED[sign], self, classical ? "exaltation" : null);
  const triplicity = cell(triplicityRulerOf(sign, isDayChart), self, classical ? "triplicity" : null);
  const participating = cell(participatingRulerOf(sign), self, null);
  const term = cell(termRulerOf(longitude), self, classical ? "term" : null);
  const face = cell(faceRulerOf(longitude), self, classical ? "face" : null);
  const detriment = cell(SIGN_RULERS[opposite], self, classical ? "detriment" : null);
  const fall = cell(SIGN_EXALTED[opposite], self, classical ? "fall" : null);

  const score =
    domicile.score + exaltation.score + triplicity.score + term.score + face.score + detriment.score + fall.score;
  const peregrine =
    classical &&
    !domicile.isSelf &&
    !exaltation.isSelf &&
    !triplicity.isSelf &&
    !term.isSelf &&
    !face.isSelf &&
    !detriment.isSelf &&
    !fall.isSelf;

  return {
    id: input.id,
    longitude,
    sign,
    degree: degreeInSign(longitude),
    classical,
    domicile,
    exaltation,
    triplicity,
    participating,
    term,
    face,
    detriment,
    fall,
    score,
    peregrine,
  };
}

/** 整張盤的尊貴表。依 PLANETS 的順序排列，只收有傳進來的星體 */
export function dignityRows(inputs: DignityInput[], isDayChart: boolean): DignityRow[] {
  const byId = new Map(inputs.map((p) => [p.id, p]));
  const rows: DignityRow[] = [];
  for (const id of PLANETS) {
    const input = byId.get(id);
    if (input) rows.push(dignityRowOf(input, isDayChart));
  }
  return rows;
}
