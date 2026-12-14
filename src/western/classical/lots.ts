// SPDX-License-Identifier: AGPL-3.0-only
// 阿拉伯點（希臘化時期稱為 lots、克洛伊）：二十八個點，加上讓使用者自訂「A + B − C」的算法。
//
// 流派與出處
// ----------
// - 福點、精神點、基礎點、愛神點、必需點、勇氣點、勝利點、復仇點：希臘化傳統，
//   Paulus Alexandrinus《Introductory Matters》第 23 章與 Vettius Valens《Anthology》。
// - 擢升點：Paulus 與 Al-Biruni 的「曜升點」——日生盤從太陽量到它的曜升度（牡羊 19°），
//   夜生盤從月亮量到它的曜升度（金牛 3°，即絕對黃經 33°），再從上升投射出去。
// - 物質點、資產點、婚姻點、男／女婚姻點、離婚點、兒子點、女兒點、父親點、母親點、信仰點、
//   手足點、愛情點、繼承點、疾病點、遊戲點、危難點、死亡點：Al-Biruni《The Book of Instruction
//   in the Elements of the Art of Astrology》第 476 節起的阿拉伯點表。
// - 背叛點：找不到公開出處，是由畫面數值反推出來的（見下）。
//
// 哪些是反推的
// ------------
// 本專案的公式是先照上述出處實作，再用參考站公開示範盤的三張盤核對（見
// side-session-notes 的 western-data-tabs-handover.md）。三張盤分別是示範本命盤（日生）、
// 同一張盤的次限盤（日生）與當下的天象盤（夜生），全部只讀畫面、沒有登入也沒有輸入任何個人資料。
// - 「背叛點 = 上升 + 海王星 − 太陽」完全是反推的：沒有古典出處，海王星也不是古典星。
//   三張盤都對得上（差 0.8′、1.0′、1.0′），但它只是能重現對方的結果，不代表有傳統根據。
// - 物質點與危難點要用到宮頭守護星，是由畫面數值反推出哪一顆星之後，再回頭對上 Al-Biruni 的敘述。
// - 哪些點在夜生盤互換加減項，是由夜生的天象盤逐點核對出來的，不是照某一本書抄的。
// - 擢升點在示範本命盤（日生）與天象盤（夜生）都對得上，但對方的次限盤算出來的數字
//   對不上任何「上升 + B − C」的公式，原因不明，照實記錄、不硬湊。
//
// 福點本身直接呼叫 src/western/chart.ts 的 fortuneLongitude()，和本命盤那一頁用的是同一段程式與同一套晝夜判斷。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { fortuneLongitude } from "@/western/chart";
import { SIGN_RULERS } from "@/western/constants";

export type LotId =
  | "fortune"
  | "spirit"
  | "basis"
  | "exaltation"
  | "eros"
  | "necessity"
  | "courage"
  | "victory"
  | "nemesis"
  | "substance"
  | "assets"
  | "marriage"
  | "marriageOfMen"
  | "marriageOfWomen"
  | "divorce"
  | "sons"
  | "daughters"
  | "father"
  | "mother"
  | "faith"
  | "brothers"
  | "love"
  | "inheritance"
  | "sickness"
  | "betrayal"
  | "play"
  | "peril"
  | "death";

/** 自訂公式裡可以當項的東西：上升、七顆古典行星，以及先算出來的福點與精神點 */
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

/**
 * 內建公式用得到、但自訂公式不開放的項：
 * - cusp2／cusp7／cusp8：第 2、7、8 宮的宮頭
 * - lordOfCusp2／lordOfCusp8：那個宮頭所在星座的古典守護星
 * - sunExaltation／moonExaltation：太陽（牡羊 19°）與月亮（金牛 3°）的曜升度，固定值
 * - neptune：只有背叛點用得到
 */
export type BuiltinTermId =
  | LotTermId
  | "neptune"
  | "cusp2"
  | "cusp7"
  | "cusp8"
  | "lordOfCusp2"
  | "lordOfCusp8"
  | "sunExaltation"
  | "moonExaltation";

/** 太陽的曜升度：牡羊 19° */
export const SUN_EXALTATION_LONGITUDE = 19;
/** 月亮的曜升度：金牛 3° */
export const MOON_EXALTATION_LONGITUDE = 33;

export interface LotDefinition {
  id: LotId;
  /** 日生盤的公式為「上升 + add − subtract」 */
  add: BuiltinTermId;
  subtract: BuiltinTermId;
  /** 夜生盤是否把加項與減項互換 */
  reverseAtNight: boolean;
  /** 需要宮頭才算得出來 */
  needsCusps?: boolean;
}

/**
 * 二十八個阿拉伯點，順序照參考站的畫面。
 * reverseAtNight 是逐點用夜生的天象盤核對出來的，不是一律互換。
 */
export const LOT_DEFINITIONS: readonly LotDefinition[] = [
  { id: "fortune", add: "moon", subtract: "sun", reverseAtNight: true },
  { id: "spirit", add: "sun", subtract: "moon", reverseAtNight: true },
  { id: "basis", add: "spirit", subtract: "fortune", reverseAtNight: false },
  { id: "exaltation", add: "sunExaltation", subtract: "sun", reverseAtNight: false },
  { id: "eros", add: "venus", subtract: "spirit", reverseAtNight: true },
  { id: "necessity", add: "fortune", subtract: "mercury", reverseAtNight: true },
  { id: "courage", add: "fortune", subtract: "mars", reverseAtNight: true },
  { id: "victory", add: "jupiter", subtract: "spirit", reverseAtNight: true },
  { id: "nemesis", add: "fortune", subtract: "saturn", reverseAtNight: true },
  { id: "substance", add: "cusp2", subtract: "lordOfCusp2", reverseAtNight: false, needsCusps: true },
  { id: "assets", add: "moon", subtract: "saturn", reverseAtNight: false },
  { id: "marriage", add: "cusp7", subtract: "venus", reverseAtNight: false, needsCusps: true },
  { id: "marriageOfMen", add: "venus", subtract: "saturn", reverseAtNight: true },
  { id: "marriageOfWomen", add: "saturn", subtract: "venus", reverseAtNight: true },
  { id: "divorce", add: "venus", subtract: "cusp7", reverseAtNight: false, needsCusps: true },
  { id: "sons", add: "jupiter", subtract: "moon", reverseAtNight: false },
  { id: "daughters", add: "venus", subtract: "moon", reverseAtNight: false },
  { id: "father", add: "saturn", subtract: "sun", reverseAtNight: true },
  { id: "mother", add: "moon", subtract: "venus", reverseAtNight: true },
  { id: "faith", add: "mercury", subtract: "moon", reverseAtNight: false },
  { id: "brothers", add: "jupiter", subtract: "saturn", reverseAtNight: false },
  { id: "love", add: "venus", subtract: "sun", reverseAtNight: false },
  { id: "inheritance", add: "moon", subtract: "saturn", reverseAtNight: false },
  { id: "sickness", add: "mars", subtract: "saturn", reverseAtNight: false },
  { id: "betrayal", add: "neptune", subtract: "sun", reverseAtNight: false },
  { id: "play", add: "venus", subtract: "mars", reverseAtNight: false },
  { id: "peril", add: "lordOfCusp8", subtract: "saturn", reverseAtNight: false, needsCusps: true },
  { id: "death", add: "cusp8", subtract: "moon", reverseAtNight: false, needsCusps: true },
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
  /** 背叛點要用到；沒有時背叛點就不列出來 */
  neptune?: number;
  /** 十二個宮頭的黃經，索引 0 = 第 1 宮；沒有時要用到宮頭的點就不列出來 */
  cusps?: readonly number[];
}

export interface LotResult {
  id: LotId;
  longitude: number;
  sign: number;
  degree: number;
  /** 實際採用的公式：上升 + add − subtract（已經套用晝夜） */
  add: BuiltinTermId;
  subtract: BuiltinTermId;
  /** 這個點所在的宮位；沒有宮頭資料時為 null */
  house: number | null;
}

/** 「A + B − C」的通用算法 */
export function lotLongitude(a: number, b: number, c: number): number {
  return norm360(a + b - c);
}

/** 某個星座的古典守護星所在的黃經 */
function rulerLongitude(cuspLongitude: number, positions: LotPositions): number | null {
  const ruler = SIGN_RULERS[rashiOf(cuspLongitude)];
  const value = positions[ruler as keyof LotPositions];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 取出公式裡某一項的黃經；fortune 與 spirit 要先算好才查得到 */
export function lotTermLongitude(
  term: BuiltinTermId,
  positions: LotPositions,
  resolved: Partial<Record<LotId, number>> = {},
): number | null {
  if (term === "fortune" || term === "spirit") {
    const value = resolved[term];
    return value === undefined ? null : value;
  }
  if (term === "sunExaltation") return SUN_EXALTATION_LONGITUDE;
  if (term === "moonExaltation") return MOON_EXALTATION_LONGITUDE;
  const cusps = positions.cusps;
  if (term === "cusp2" || term === "cusp7" || term === "cusp8") {
    const index = term === "cusp2" ? 1 : term === "cusp7" ? 6 : 7;
    const value = cusps?.[index];
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  }
  if (term === "lordOfCusp2" || term === "lordOfCusp8") {
    const value = cusps?.[term === "lordOfCusp2" ? 1 : 7];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return rulerLongitude(value, positions);
  }
  // 自訂公式可能來自瀏覽器裡存的舊設定，認不出來的項目一律回傳 null
  const value = positions[term as keyof LotPositions];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * 二十八個阿拉伯點。isDayChart 為 true 用日生盤公式，false 用夜生盤公式。
 * 算不出來的點（缺宮頭、缺海王星）直接略過不列。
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
    // 夜生盤只有標了 reverseAtNight 的點才互換加減項
    const swap = def.reverseAtNight && !isDayChart;
    const add = swap ? def.subtract : def.add;
    const subtract = swap ? def.add : def.subtract;
    let longitude: number;
    if (def.id === "fortune") {
      // 和本命盤同一段程式：日生盤為上升 + 月 − 日，夜生盤相反
      longitude = fortuneLongitude(positions.asc, positions.sun, positions.moon, isDayChart);
    } else if (def.id === "exaltation") {
      // 曜升點的晝夜不是互換，而是換一顆發光體與它自己的曜升度
      const body = isDayChart ? positions.sun : positions.moon;
      const degree = isDayChart ? SUN_EXALTATION_LONGITUDE : MOON_EXALTATION_LONGITUDE;
      longitude = lotLongitude(positions.asc, degree, body);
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
      add: def.id === "exaltation" && !isDayChart ? "moonExaltation" : add,
      subtract: def.id === "exaltation" && !isDayChart ? "moon" : subtract,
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
