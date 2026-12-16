// SPDX-License-Identifier: AGPL-3.0-only
// Vimsopaka Bala（分盤力量，滿分 20）：看行星在一組分盤裡各落在誰的星座、與那位星座主星的關係。純函式。
//
// 規則：Brihat Parashara Hora Shastra（BPHS）〈Shodasavarga Viveka〉章。
//   - 四組分盤：Shadvarga（6）、Saptavarga（7）、Dasavarga（10）、Shodasavarga（16），各組權重合計 20。
//   - 關係分：自己的星座 20、Adhimitra 18、Mitra 15、Sama 10、Shatru 7、Adhishatru 5。
//   - 得分 = Σ 權重 × 關係分 ÷ 20。
//   - 關係是複合關係（Panchadha Maitri）：自然關係取「行星怎麼看星座主星」，
//     暫時關係取兩者在「那一張分盤」裡的星座位置（同座為敵）。
// Saptavarga 的權重採 P. V. R. Narasimha Rao 教材的表（D1 5、D2 2、D3 3、D7 1、D9 2.5、D12 4.5、D30 2），
// 與參考站相同；另有譯本把後四項讀成 D7 2.5、D9 4.5、D12 2、D30 1。其餘三組各家一致。
// 入旺、Moolatrikona 不另外給分（參考站也是如此：入旺而不是自己星座的，照敵友關係算）。
import { RASHI_LORDS, SEVEN } from "../constants";
import { vargaRashiOf, type VargaNumber } from "../varga";
import { compoundRelation, naturalRelation, temporalRelation, type CompoundRelation } from "./friendship";
import type { SevenId } from "./shadbala";

const SEVEN_IDS = SEVEN as SevenId[];

export const VIMSOPAKA_FULL = 20;

export type VargaGroupId = "shadvarga" | "saptavarga" | "dasavarga" | "shodasavarga";

export interface VargaGroup {
  id: VargaGroupId;
  name: string;
  /** [分盤, 權重]，權重合計 20 */
  weights: readonly (readonly [VargaNumber, number])[];
}

export const VARGA_GROUPS: readonly VargaGroup[] = [
  { id: "shadvarga", name: "Shadvarga", weights: [[1, 6], [2, 2], [3, 4], [9, 5], [12, 2], [30, 1]] },
  { id: "saptavarga", name: "Saptavarga", weights: [[1, 5], [2, 2], [3, 3], [7, 1], [9, 2.5], [12, 4.5], [30, 2]] },
  {
    id: "dasavarga",
    name: "Dasavarga",
    weights: [[1, 3], [2, 1.5], [3, 1.5], [7, 1.5], [9, 1.5], [10, 1.5], [12, 1.5], [16, 1.5], [30, 1.5], [60, 5]],
  },
  {
    id: "shodasavarga",
    name: "Shodasavarga",
    weights: [
      [1, 3.5], [2, 1], [3, 1], [4, 0.5], [7, 0.5], [9, 3], [10, 0.5], [12, 0.5],
      [16, 2], [20, 0.5], [24, 0.5], [27, 0.5], [30, 1], [40, 0.5], [45, 0.5], [60, 4],
    ],
  },
];

/** Shodasavarga 的十六張分盤，其餘三組都是它的子集 */
export const SHODASA_VARGAS: readonly VargaNumber[] = VARGA_GROUPS[3].weights.map(([varga]) => varga);

/** 七曜在各分盤落在哪個星座（0 = 牡羊）；鍵是分盤號 */
export type VargaSigns = Readonly<Partial<Record<VargaNumber, Readonly<Record<SevenId, number>>>>>;

/** 由七曜的黃經排出十六張分盤的星座；rashiIn 可以換成依使用者設定選排法的函式 */
export function vargaSignsOf(
  longitudes: Readonly<Record<SevenId, number>>,
  rashiIn: (longitude: number, varga: VargaNumber) => number = vargaRashiOf,
): VargaSigns {
  return Object.fromEntries(
    SHODASA_VARGAS.map((varga) => [
      varga,
      Object.fromEntries(SEVEN_IDS.map((id) => [id, rashiIn(longitudes[id], varga)])),
    ]),
  ) as VargaSigns;
}

export type VargaRelation = "own" | CompoundRelation;

export const VIMSOPAKA_POINTS: Record<VargaRelation, number> = {
  own: 20,
  great_friend: 18,
  friend: 15,
  neutral: 10,
  enemy: 7,
  great_enemy: 5,
};

export interface VargaStanding {
  varga: VargaNumber;
  rashi: number;
  lord: SevenId;
  relation: VargaRelation;
}

/** id 這顆星在一張分盤裡的處境：落在誰的星座、與星座主星的複合關係 */
export function vargaStanding(id: SevenId, varga: VargaNumber, signs: Readonly<Record<SevenId, number>>): VargaStanding {
  const rashi = signs[id];
  const lord = RASHI_LORDS[rashi] as SevenId;
  const relation: VargaRelation =
    lord === id ? "own" : compoundRelation(naturalRelation(id, lord), temporalRelation(rashi, signs[lord]));
  return { varga, rashi, lord, relation };
}

export interface VimsopakaItem extends VargaStanding {
  weight: number;
  /** 關係分，5 到 20 */
  points: number;
  /** 權重 × 關係分 ÷ 20 */
  score: number;
}

export interface VimsopakaScore {
  id: SevenId;
  /** 0 到 20 */
  total: number;
  /** total ÷ 20，以百分比表示 */
  percent: number;
  items: VimsopakaItem[];
}

export interface VimsopakaGroupResult {
  group: VargaGroup;
  planets: VimsopakaScore[];
}

function signsIn(signs: VargaSigns, varga: VargaNumber): Readonly<Record<SevenId, number>> {
  const row = signs[varga];
  if (!row) throw new Error(`缺少 D${varga} 的星座位置`);
  return row;
}

function scoreOf(id: SevenId, group: VargaGroup, signs: VargaSigns): VimsopakaScore {
  const items = group.weights.map(([varga, weight]): VimsopakaItem => {
    const standing = vargaStanding(id, varga, signsIn(signs, varga));
    const points = VIMSOPAKA_POINTS[standing.relation];
    return { ...standing, weight, points, score: (weight * points) / VIMSOPAKA_FULL };
  });
  const total = items.reduce((sum, item) => sum + item.score, 0);
  return { id, total, percent: (total / VIMSOPAKA_FULL) * 100, items };
}

/** 四組分盤下七曜的 Vimsopaka Bala */
export function computeVimsopaka(signs: VargaSigns): VimsopakaGroupResult[] {
  return VARGA_GROUPS.map((group) => ({ group, planets: SEVEN_IDS.map((id) => scoreOf(id, group, signs)) }));
}
