// SPDX-License-Identifier: AGPL-3.0-only
// Vaiseshikamsa／Amsa Bala：行星在一組分盤裡，有幾張落在自己得力的星座，以及這個張數對應的稱號。純函式。
//
// 規則：Brihat Parashara Hora Shastra（BPHS）〈Shodasavarga Viveka〉章的稱號表；
// 成立條件採 P. V. R. Narasimha Rao 教材的算法（與參考站相同）：
//   行星落在自己的星座、入旺的星座或 Moolatrikona 的星座，那一張分盤算一次。只看星座，不看度數；只算七曜。
//   不加入燃燒、行星戰爭、定位星等其他條件。
// 稱號（兩張起算）：
//   Shadvarga：2 Kimsuka、3 Vyanjana、4 Chaamara、5 Chatra、6 Kundala；Saptavarga 多一個 7 Mukuta。
//   Dasavarga：2 Paarijaata、3 Uttama、4 Gopura、5 Simhaasana、6 Paaraavata、7 Devaloka、8 Brahmaloka、
//     9 Sakravaahana、10 Sridhaama。
//   Shodasavarga：2 Bhedaka、3 Kusuma、4 Nagapurusha、5 Kanduka、6 Kerala、7 Kalpavriksha、8 Chandanavana、
//     9 Poornachandra、10 Uchchaisrava、11 Dhanvantari、12 Sooryakaanta、13 Vidruma、14 Sakra-simhaasana、
//     15 Goloka、16 Sri Vallabha。
// 三筆示範盤裡出現過、與參考站核對過的稱號到 Shadvarga／Saptavarga 的 5、Dasavarga 的 5、Shodasavarga 的 6；
// 更高的稱號是依 BPHS 補齊，拼法沿用同一種寫法。
import { EXALTATION, MOOLATRIKONA, RASHI_LORDS, SEVEN } from "../constants";
import type { VargaNumber } from "../varga";
import type { SevenId } from "./shadbala";
import { SHODASA_VARGAS, VARGA_GROUPS, type VargaGroup, type VargaGroupId, type VargaSigns } from "./vimsopaka";

const SEVEN_IDS = SEVEN as SevenId[];

export type AmsaBasis = "own" | "exalted" | "moolatrikona";

const SHAD_TITLES = ["Kimsuka", "Vyanjana", "Chaamara", "Chatra", "Kundala", "Mukuta"];
const DASA_TITLES = [
  "Paarijaata", "Uttama", "Gopura", "Simhaasana", "Paaraavata", "Devaloka", "Brahmaloka", "Sakravaahana", "Sridhaama",
];
const SHODASA_TITLES = [
  "Bhedaka", "Kusuma", "Nagapurusha", "Kanduka", "Kerala", "Kalpavriksha", "Chandanavana", "Poornachandra",
  "Uchchaisrava", "Dhanvantari", "Sooryakaanta", "Vidruma", "Sakra-simhaasana", "Goloka", "Sri Vallabha",
];

/** 各組的稱號，索引 0 對應兩張 */
const TITLES: Record<VargaGroupId, readonly string[]> = {
  shadvarga: SHAD_TITLES.slice(0, 5),
  saptavarga: SHAD_TITLES,
  dasavarga: DASA_TITLES,
  shodasavarga: SHODASA_TITLES,
};

/** count 張成立時的稱號；不到兩張沒有稱號 */
export function amsaTitle(group: VargaGroupId, count: number): string | null {
  return count >= 2 ? (TITLES[group][count - 2] ?? null) : null;
}

/** 行星落在 rashi 這個星座時成立的依據，依序為自己的星座、入旺、Moolatrikona；都不是就回傳空陣列 */
export function amsaBasis(id: SevenId, rashi: number): AmsaBasis[] {
  const basis: AmsaBasis[] = [];
  if (RASHI_LORDS[rashi] === id) basis.push("own");
  if (EXALTATION[id]?.rashi === rashi) basis.push("exalted");
  if (MOOLATRIKONA[id]?.rashi === rashi) basis.push("moolatrikona");
  return basis;
}

export interface AmsaPlacement {
  varga: VargaNumber;
  id: SevenId;
  rashi: number;
  lord: SevenId;
  basis: AmsaBasis[];
  qualified: boolean;
}

/** 十六張分盤 × 七曜的逐項依據，順序是分盤在外、行星在內 */
export function amsaPlacements(signs: VargaSigns): AmsaPlacement[] {
  return SHODASA_VARGAS.flatMap((varga) => {
    const row = signs[varga];
    if (!row) throw new Error(`缺少 D${varga} 的星座位置`);
    return SEVEN_IDS.map((id): AmsaPlacement => {
      const basis = amsaBasis(id, row[id]);
      return { varga, id, rashi: row[id], lord: RASHI_LORDS[row[id]] as SevenId, basis, qualified: basis.length > 0 };
    });
  });
}

export interface AmsaCount {
  id: SevenId;
  count: number;
  /** 這一組有幾張分盤 */
  total: number;
  title: string | null;
  /** 成立的分盤 */
  vargas: VargaNumber[];
}

export interface AmsaGroupResult {
  group: VargaGroup;
  planets: AmsaCount[];
}

/** 四組分盤下，七曜各有幾張分盤成立與對應的稱號 */
export function computeAmsaBala(signs: VargaSigns): AmsaGroupResult[] {
  const placements = amsaPlacements(signs);
  return VARGA_GROUPS.map((group) => {
    const inGroup = new Set<VargaNumber>(group.weights.map(([varga]) => varga));
    const planets = SEVEN_IDS.map((id): AmsaCount => {
      const vargas = placements.filter((p) => p.id === id && p.qualified && inGroup.has(p.varga)).map((p) => p.varga);
      return { id, count: vargas.length, total: inGroup.size, title: amsaTitle(group.id, vargas.length), vargas };
    });
    return { group, planets };
  });
}
