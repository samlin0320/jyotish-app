// SPDX-License-Identifier: AGPL-3.0-only
// 行星之間與行星所在位置的幾種條件：Pachakadi 關係、Marana Karaka Sthana、燃燒、Graha Yuddha。純函式。
//
// 一、Pachakadi Sambandha：每顆七曜各有四個對象，對象落在從它起算的指定位置時，
//     分別是它的 Pachaka、Bodhaka、Karaka、Vedhaka。這裡的表和參考站畫面列出的 28 項完全相同；
//     PyJHora 的 paachakaadi_sambhandha 除了金星的後兩項之外也相同
//     （PyJHora 寫的是太陽在第 12、土星在第 4；參考站是土星在第 12、太陽在第 4，這裡照參考站）。
//     「成立」只表示對象剛好落在指定的位置。
//
// 二、Marana Karaka Sthana：太陽第 12 宮、月亮第 8、火星第 7、水星第 7、木星第 3、金星第 6、土星第 1、Rahu 第 9
//     （P. V. R. Narasimha Rao 的講法；水星另有第 4 宮的說法，這裡取第 7）。宮位用整宮制。
//
// 三、燃燒（Asta）：門檻沿用 @/core/constants 的 COMBUSTION_ORB，與命盤、Yoga 的判定是同一套；
//     與太陽的角距嚴格小於門檻才算。
//
// 四、Graha Yuddha（行星戰爭）：火星、水星、木星、金星、土星兩兩黃經相距 1° 以內。
//     勝負照 Surya Siddhanta 第 7 章的通行讀法：金星只要參戰就是勝方；其餘以黃緯偏北的一方為勝；
//     黃緯相同或缺少黃緯時不判定。參考站三筆示範盤都沒有交戰的組合，勝負這一段沒有對照資料可核對。
import { COMBUSTION_ORB } from "../constants";
import type { GrahaId } from "../types";
import { angularDistance } from "../zodiac";
import { SEVEN_IDS, placeFrom, type FriendshipPositions, type SevenId } from "./friendship";

export type PachakadiRole = "pachaka" | "bodhaka" | "karaka" | "vedhaka";
export const PACHAKADI_ROLES: readonly PachakadiRole[] = ["pachaka", "bodhaka", "karaka", "vedhaka"];

/** 對象與它該落在的位置（從主星所在星座起算，含本座） */
type PachakadiRule = readonly [graha: SevenId, place: number];

/** 每顆星依序是 Pachaka、Bodhaka、Karaka、Vedhaka */
export const PACHAKADI_TABLE: Record<SevenId, readonly PachakadiRule[]> = {
  sun: [["saturn", 6], ["mars", 7], ["jupiter", 9], ["venus", 11]],
  moon: [["venus", 7], ["mars", 9], ["saturn", 11], ["sun", 3]],
  mars: [["sun", 2], ["moon", 6], ["saturn", 11], ["mercury", 12]],
  mercury: [["moon", 2], ["jupiter", 4], ["venus", 5], ["mars", 3]],
  jupiter: [["saturn", 6], ["mars", 5], ["moon", 7], ["sun", 12]],
  venus: [["moon", 2], ["mercury", 6], ["saturn", 12], ["sun", 4]],
  saturn: [["venus", 3], ["moon", 11], ["jupiter", 6], ["mars", 7]],
};

export interface PachakadiRow {
  of: SevenId;
  role: PachakadiRole;
  graha: SevenId;
  /** 規定的位置（第幾座） */
  place: number;
  /** 規定位置落在哪個星座，0 到 11 */
  rashi: number;
  /** 對象實際在第幾座 */
  actual: number;
  holds: boolean;
}

export function computePachakadi(positions: FriendshipPositions): PachakadiRow[] {
  return SEVEN_IDS.flatMap((of) =>
    PACHAKADI_TABLE[of].map(([graha, place], i): PachakadiRow => {
      const actual = placeFrom(positions[of], positions[graha]);
      return { of, role: PACHAKADI_ROLES[i], graha, place, rashi: (positions[of] + place - 1) % 12, actual, holds: actual === place };
    }),
  );
}

/** 各星的 Marana Karaka 宮位 */
export const MARANA_KARAKA_HOUSES: readonly (readonly [GrahaId, number])[] = [
  ["sun", 12],
  ["moon", 8],
  ["mars", 7],
  ["mercury", 7],
  ["jupiter", 3],
  ["venus", 6],
  ["saturn", 1],
  ["rahu", 9],
];

export interface MaranaKarakaRow {
  id: GrahaId;
  /** 實際所在的宮位 */
  house: number;
  /** Marana Karaka 宮位 */
  sthana: number;
  matches: boolean;
}

/** @param houses 各星所在的整宮制宮位；缺的星略過 */
export function computeMaranaKaraka(houses: Partial<Record<GrahaId, number>>): MaranaKarakaRow[] {
  return MARANA_KARAKA_HOUSES.flatMap(([id, sthana]) => {
    const house = houses[id];
    return house === undefined ? [] : [{ id, house, sthana, matches: house === sthana }];
  });
}

export interface ConditionGraha {
  id: GrahaId;
  longitude: number;
  retrograde: boolean;
  /** 黃緯；沒有就不判定 Graha Yuddha 的勝負 */
  latitude?: number;
}

export interface CombustionRow {
  id: GrahaId;
  /** 與太陽的角距，0 到 180 */
  distance: number;
  /** 這顆星目前適用的門檻（逆行時可能不同） */
  orb: number;
  retrograde: boolean;
  combust: boolean;
}

/** 月亮到土星六顆星與太陽的角距、門檻與是否燃燒 */
export function computeCombustion(grahas: readonly ConditionGraha[]): CombustionRow[] {
  const sun = grahas.find((g) => g.id === "sun");
  if (!sun) throw new Error("命盤缺少 sun");
  return grahas.flatMap((g) => {
    const orbs = COMBUSTION_ORB[g.id];
    if (!orbs) return [];
    const orb = g.retrograde ? orbs.retrograde : orbs.direct;
    const distance = angularDistance(g.longitude, sun.longitude);
    return [{ id: g.id, distance, orb, retrograde: g.retrograde, combust: distance < orb }];
  });
}

/** 會交戰的五顆星 */
export const YUDDHA_GRAHAS: readonly GrahaId[] = ["mars", "mercury", "jupiter", "venus", "saturn"];
export const YUDDHA_ORB = 1;

export interface GrahaYuddha {
  pair: readonly [GrahaId, GrahaId];
  /** 兩星的黃經角距 */
  distance: number;
  /** 勝方；判定不了時為 null */
  winner: GrahaId | null;
}

function yuddhaWinner(a: ConditionGraha, b: ConditionGraha): GrahaId | null {
  if (a.id === "venus" || b.id === "venus") return "venus";
  if (a.latitude === undefined || b.latitude === undefined || a.latitude === b.latitude) return null;
  return a.latitude > b.latitude ? a.id : b.id;
}

/** 五顆星裡黃經相距 1° 以內的每一對 */
export function computeGrahaYuddha(grahas: readonly ConditionGraha[]): GrahaYuddha[] {
  const fighters = YUDDHA_GRAHAS.flatMap((id) => grahas.filter((g) => g.id === id));
  return fighters.flatMap((a, i) =>
    fighters.slice(i + 1).flatMap((b): GrahaYuddha[] => {
      const distance = angularDistance(a.longitude, b.longitude);
      return distance <= YUDDHA_ORB ? [{ pair: [a.id, b.id], distance, winner: yuddhaWinner(a, b) }] : [];
    }),
  );
}
