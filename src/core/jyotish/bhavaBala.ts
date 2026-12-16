// SPDX-License-Identifier: AGPL-3.0-only
// Bhava Bala（宮位力量）三項：Bhavadhipati Bala、Bhava Digbala、Bhava Drishti Bala。純函式。
//
// 規則：B. V. Raman《Graha and Bhava Balas》〈Bhava Bala〉章。
//   1. Bhavadhipati Bala：宮位中點所在星座的主星的 Shadbala 總分。
//   2. Bhava Digbala：依宮位中點所在星座的類別，從「無力的宮」起算每隔一宮加 10，最多 60：
//        Nara（雙子、處女、天秤、水瓶、射手前半）在第 1 宮最強，無力的宮是第 7 宮；
//        Jalachara（巨蟹、雙魚、摩羯後半）在第 4 宮最強，無力的宮是第 10 宮；
//        Chatushpada（牡羊、金牛、獅子、射手後半、摩羯前半）在第 10 宮最強，無力的宮是第 4 宮；
//        Keeta（天蠍）在第 7 宮最強，無力的宮是第 1 宮。
//   3. Bhava Drishti Bala：七曜對宮位中點的 Sphuta Drishti（含特殊相位加成，不截斷）；
//      水星、木星取全值，其餘取四分之一；吉星為正、凶星為負，加總。
// 宮位中點採等宮制：第 n 宮中點 = 上升點 + 30° × (n − 1)。
//
// 由參考站的畫面歸納（用 2000-03-01 示範盤歸納，另外兩筆示範盤驗證）：水星在這一項一律算吉星，
// 即使與凶星同座；相位值不以 60 為上限。月亮漸盈為吉、漸虧為凶是沿用本專案 Shadbala 的判定——三筆示範盤的月亮
// 都在黑分（漸虧），參考站都算凶星，所以「漸盈為吉」這一半沒有對照資料。
import { RASHI_LORDS, SEVEN } from "../constants";
import { degreeInRashi, norm360, rashiOf } from "../zodiac";
import { sphutaDrishti } from "./drishtiStrength";
import type { SevenId } from "./shadbala";

const SEVEN_IDS = SEVEN as SevenId[];
const HOUSES = 12;
const DIG_STEP = 10;
const QUARTER_WEIGHT = 0.25;

export type BhavaSignClass = "nara" | "jalachara" | "chatushpada" | "keeta";

/** 各類星座「無力的宮」：從這一宮起算，每隔一宮多 10，到對宮（最強的宮）為 60 */
const POWERLESS_HOUSE: Record<BhavaSignClass, number> = { nara: 7, jalachara: 10, chatushpada: 4, keeta: 1 };

const SIGN_CLASS: readonly (BhavaSignClass | "split")[] = [
  "chatushpada", // 牡羊
  "chatushpada", // 金牛
  "nara", // 雙子
  "jalachara", // 巨蟹
  "chatushpada", // 獅子
  "nara", // 處女
  "nara", // 天秤
  "keeta", // 天蠍
  "split", // 射手：前半 Nara、後半 Chatushpada
  "split", // 摩羯：前半 Chatushpada、後半 Jalachara
  "nara", // 水瓶
  "jalachara", // 雙魚
];

/** 一個黃經所在星座的類別；射手、摩羯以 15° 分成前後兩半 */
export function bhavaSignClass(longitude: number): BhavaSignClass {
  const rashi = rashiOf(longitude);
  const kind = SIGN_CLASS[rashi];
  if (kind !== "split") return kind;
  const firstHalf = degreeInRashi(longitude) < 15;
  if (rashi === 8) return firstHalf ? "nara" : "chatushpada";
  return firstHalf ? "chatushpada" : "jalachara";
}

/** Bhava Digbala：house 是第幾宮（1 到 12），midpoint 是該宮中點的黃經 */
export function bhavaDigBala(house: number, midpoint: number): number {
  const away = (((house - POWERLESS_HOUSE[bhavaSignClass(midpoint)]) % HOUSES) + HOUSES) % HOUSES;
  return (away > HOUSES / 2 ? HOUSES - away : away) * DIG_STEP;
}

export interface BhavaAspect {
  id: SevenId;
  /** 宮位中點的黃經 − 行星黃經，0 到 360 */
  angle: number;
  /** Sphuta Drishti，含特殊相位加成 */
  strength: number;
  /** 水星、木星 1，其餘 0.25 */
  weight: number;
  /** 吉星 1、凶星 −1 */
  sign: 1 | -1;
  /** strength × weight × sign */
  value: number;
}

export interface BhavaBala {
  house: number;
  midpoint: number;
  rashi: number;
  lord: SevenId;
  adhipati: number;
  dig: number;
  drishti: number;
  aspects: BhavaAspect[];
  /** 三項合計（Shashtiamsa） */
  total: number;
  rupa: number;
}

export interface BhavaBalaInput {
  /** 上升點的恆星黃經 */
  ascendant: number;
  /** 七曜的恆星黃經 */
  longitudes: Readonly<Record<SevenId, number>>;
  /** 七曜的 Shadbala 總分（Shashtiamsa） */
  shadbalaTotals: Readonly<Record<SevenId, number>>;
}

/** 這一項裡的吉星：木星、金星、水星，以及漸盈的月亮 */
export function isBhavaBenefic(id: SevenId, longitudes: Readonly<Record<SevenId, number>>): boolean {
  if (id === "jupiter" || id === "venus" || id === "mercury") return true;
  if (id === "moon") return norm360(longitudes.moon - longitudes.sun) < 180;
  return false;
}

function aspectsOn(midpoint: number, longitudes: Readonly<Record<SevenId, number>>): BhavaAspect[] {
  return SEVEN_IDS.map((id) => {
    const angle = norm360(midpoint - longitudes[id]);
    const strength = sphutaDrishti(id, angle);
    const weight = id === "mercury" || id === "jupiter" ? 1 : QUARTER_WEIGHT;
    const sign = isBhavaBenefic(id, longitudes) ? 1 : -1;
    return { id, angle, strength, weight, sign, value: strength * weight * sign };
  });
}

/** 十二宮的三項宮位力量 */
export function computeBhavaBala(input: BhavaBalaInput): BhavaBala[] {
  return Array.from({ length: HOUSES }, (_, index) => {
    const house = index + 1;
    const midpoint = norm360(input.ascendant + 30 * index);
    const rashi = rashiOf(midpoint);
    const lord = RASHI_LORDS[rashi] as SevenId;
    const aspects = aspectsOn(midpoint, input.longitudes);
    const adhipati = input.shadbalaTotals[lord];
    const dig = bhavaDigBala(house, midpoint);
    const drishti = aspects.reduce((sum, a) => sum + a.value, 0);
    const total = adhipati + dig + drishti;
    return { house, midpoint, rashi, lord, adhipati, dig, drishti, aspects, total, rupa: total / 60 };
  });
}
