// SPDX-License-Identifier: AGPL-3.0-only
// 以「從某一宿起算的序數」定義的三種星宿關係。純函式；星宿一律用 0 到 26 的索引（0 = Ashwini）。
// 數法都是含頭尾、27 宿循環：參照的那一宿本身算第 1。
//
// 出處：P. V. R. Narasimha Rao《Vedic Astrology: An Integrated Approach》第 26 章。
//   Nava Tara：27 宿從參照宿起每九宿一輪，同一輪裡的第 1 到第 9 宿依序是
//     Janma、Sampat、Vipat、Kshema、Pratyak、Sadhana、Naidhana、Mitra、Parama Mitra；
//     所以每一類各有三宿（第 n、n + 9、n + 18 宿）。
//   特殊宿：從參照宿起算的第 1（Janma）、10（Karma）、18（Samudayika）、16（Sanghatika）、4（Jati）、
//     7（Naidhana）、12（Desa）、13（Abhisheka）、19（Adhana）、22（Vainasika）、25（Manasa）宿。
//     （有的文獻用含 Abhijit 的 28 宿，Jati、Desa、Abhisheka 的序數因而不同；這裡是 27 宿的版本。）
//   星宿相位：七曜從所在的宿起算，各自照到固定序數的宿——
//     太陽、月亮第 14、15；火星第 1、3、7、8、15；水星、金星第 1、15；木星第 10、15、19；土星第 3、5、15、19。
//     Rahu、Ketu 沒有。這和 Sarvatobhadra Chakra 的 Vedha、Latta 以及行星相位是不同的東西。
// 參照宿：傳統以月亮所在的宿為準；上升所在的宿用同一套數法，當作輔助。
import { GRAHAS, SEVEN } from "../constants";
import type { GrahaId } from "../types";

export const NAKSHATRA_COUNT = 27;

export const TARA_NAMES = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhana", "Naidhana", "Mitra", "Parama Mitra"] as const;
export type TaraName = (typeof TARA_NAMES)[number];

const wrap = (index: number) => ((index % NAKSHATRA_COUNT) + NAKSHATRA_COUNT) % NAKSHATRA_COUNT;

/** 從 reference 起算（含本宿），nakshatra 是第幾宿，1 到 27 */
export function countFromNakshatra(reference: number, nakshatra: number): number {
  return wrap(nakshatra - reference) + 1;
}

/** 從 reference 起算的第 count 宿（count 從 1 起） */
export function nthNakshatraFrom(reference: number, count: number): number {
  return wrap(reference + count - 1);
}

/** 起算序數（1 到 27）屬於哪一類 Tara */
export function taraOfCount(count: number): TaraName {
  return TARA_NAMES[(count - 1) % 9];
}

export interface TaraGroup {
  tara: TaraName;
  /** 這一類的三宿，依起算的先後排列 */
  nakshatras: number[];
}

/** 從參照宿起算的九類 Tara 各含哪三宿 */
export function taraGroups(reference: number): TaraGroup[] {
  return TARA_NAMES.map((tara, i) => ({
    tara,
    nakshatras: [0, 9, 18].map((cycle) => nthNakshatraFrom(reference, i + 1 + cycle)),
  }));
}

export interface TaraPlacement {
  /** 從參照宿起算的序數，1 到 27 */
  count: number;
  tara: TaraName;
}

/** 某一宿從參照宿起算是第幾宿、屬於哪一類 */
export function taraPlacement(reference: number, nakshatra: number): TaraPlacement {
  const count = countFromNakshatra(reference, nakshatra);
  return { count, tara: taraOfCount(count) };
}

/** 特殊宿的名稱與起算序數，依出處列的順序 */
export const SPECIAL_NAKSHATRAS: readonly { name: string; count: number }[] = [
  { name: "Janma", count: 1 },
  { name: "Karma", count: 10 },
  { name: "Samudayika", count: 18 },
  { name: "Sanghatika", count: 16 },
  { name: "Jati", count: 4 },
  { name: "Naidhana", count: 7 },
  { name: "Desa", count: 12 },
  { name: "Abhisheka", count: 13 },
  { name: "Adhana", count: 19 },
  { name: "Vainasika", count: 22 },
  { name: "Manasa", count: 25 },
];

export interface SpecialNakshatra {
  name: string;
  count: number;
  /** 落在哪一宿 */
  nakshatra: number;
}

/** 從參照宿起算的各個特殊宿 */
export function specialNakshatras(reference: number): SpecialNakshatra[] {
  return SPECIAL_NAKSHATRAS.map(({ name, count }) => ({ name, count, nakshatra: nthNakshatraFrom(reference, count) }));
}

/** 七曜的星宿相位：從所在的宿起算的序數 */
export const NAKSHATRA_DRISHTI: Readonly<Partial<Record<GrahaId, readonly number[]>>> = {
  sun: [14, 15],
  moon: [14, 15],
  mars: [1, 3, 7, 8, 15],
  mercury: [1, 15],
  jupiter: [10, 15, 19],
  venus: [1, 15],
  saturn: [3, 5, 15, 19],
};

/** 被照到的對象：上升或九曜之一 */
export type NakshatraBody = "lagna" | GrahaId;

/** 列出被照到的對象時的固定順序：上升在前，九曜依慣用順序 */
const NAKSHATRA_BODIES: readonly NakshatraBody[] = ["lagna", ...GRAHAS];

export interface NakshatraDrishtiRow {
  graha: GrahaId;
  /** 所在的宿 */
  nakshatra: number;
  /** 起算序數 */
  counts: readonly number[];
  /** 照到的宿，順序和 counts 相同 */
  targets: number[];
  /** 落在那些宿裡的對象（序數含 1 的星也會照到自己所在的宿，所以可能包含它自己） */
  aspected: NakshatraBody[];
}

/**
 * 七曜的星宿相位。
 * @param nakshatras 各對象所在的宿；沒有上升（出生時間不明）時不要放 lagna
 */
export function computeNakshatraDrishti(nakshatras: Readonly<Partial<Record<NakshatraBody, number>>>): NakshatraDrishtiRow[] {
  const bodies = NAKSHATRA_BODIES.filter((body) => nakshatras[body] !== undefined);
  const rows: NakshatraDrishtiRow[] = [];
  for (const graha of SEVEN) {
    const nakshatra = nakshatras[graha];
    const counts = NAKSHATRA_DRISHTI[graha];
    if (nakshatra === undefined || !counts) continue;
    const targets = counts.map((count) => nthNakshatraFrom(nakshatra, count));
    const aspected = bodies.filter((body) => targets.includes(nakshatras[body] as number));
    rows.push({ graha, nakshatra, counts, targets, aspected });
  }
  return rows;
}
