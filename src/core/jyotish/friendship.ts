// SPDX-License-Identifier: AGPL-3.0-only
// 七曜的敵友關係。
//
// 採用的規則：Brihat Parashara Hora Shastra（BPHS）〈Graha Guna Swarupa〉章的三層關係。
//   1. 自然關係（Naisargika Maitri）：固定不變。BPHS 的推導規則是「從該星 Moolatrikona 星座
//      起算的第 2、4、5、8、9、12 座，以及它的旺位星座，這些星座的主星是友；其餘星座的主星是敵；
//      同一顆星既是友又是敵就算中立」。結果就是 @/core/constants 裡的 NATURAL_FRIENDS、
//      NATURAL_ENEMIES（這個檔案的測試會用上面的規則重新推一次來核對）。
//      這張表不是對稱的：例如月亮視水星為友，水星卻視月亮為敵。
//   2. 暫時關係（Tatkalika Maitri）：看本命盤的星座位置。從某星所在星座起算，
//      落在第 2、3、4、10、11、12 座的星是它的暫時友星，其餘（第 1、5、6、7、8、9 座）是暫時敵星。
//      這一層一定對稱。
//   3. 複合關係（Panchadha Maitri）五級：
//        自然友 ＋ 暫時友 → 至友（Adhimitra）
//        自然中立 ＋ 暫時友 → 友（Mitra）
//        自然敵 ＋ 暫時友，或自然友 ＋ 暫時敵 → 中立（Sama）
//        自然中立 ＋ 暫時敵 → 敵（Shatru）
//        自然敵 ＋ 暫時敵 → 至敵（Adhishatru）
//
// Rahu、Ketu 在 BPHS 沒有公認的自然敵友表，這裡不處理。
import { NATURAL_ENEMIES, NATURAL_FRIENDS, SEVEN } from "../constants";
import type { ChartFacts, GrahaId } from "../types";

export type NaturalRelation = "friend" | "neutral" | "enemy";
export type TemporalRelation = "friend" | "enemy";
export type CompoundRelation = "great_friend" | "friend" | "neutral" | "enemy" | "great_enemy";

/** 暫時友星所在的位置：從該星所在星座起算（含本座為第 1） */
export const TEMPORAL_FRIEND_PLACES: readonly number[] = [2, 3, 4, 10, 11, 12];

/** 七曜所在的星座，0 = Mesha 到 11 = Meena */
export type FriendshipPositions = Record<SevenId, number>;
export type SevenId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";

export const SEVEN_IDS = SEVEN as SevenId[];

/** of 這顆星怎麼看 toward：自然關係 */
export function naturalRelation(of: GrahaId, toward: GrahaId): NaturalRelation {
  if (NATURAL_FRIENDS[of]?.includes(toward)) return "friend";
  if (NATURAL_ENEMIES[of]?.includes(toward)) return "enemy";
  return "neutral";
}

/** toward 所在星座是從 of 所在星座起算的第幾座（1 到 12） */
export function placeFrom(ofRashi: number, towardRashi: number): number {
  return ((((towardRashi - ofRashi) % 12) + 12) % 12) + 1;
}

/** 暫時關係：toward 落在 of 起算的第 2、3、4、10、11、12 座為友，其餘為敵 */
export function temporalRelation(ofRashi: number, towardRashi: number): TemporalRelation {
  return TEMPORAL_FRIEND_PLACES.includes(placeFrom(ofRashi, towardRashi)) ? "friend" : "enemy";
}

/** 自然關係與暫時關係合成五級 */
export function compoundRelation(natural: NaturalRelation, temporal: TemporalRelation): CompoundRelation {
  if (temporal === "friend") {
    return natural === "friend" ? "great_friend" : natural === "neutral" ? "friend" : "neutral";
  }
  return natural === "friend" ? "neutral" : natural === "neutral" ? "enemy" : "great_enemy";
}

export interface FriendshipCell {
  of: SevenId;
  toward: SevenId;
  natural: NaturalRelation;
  /** toward 在 of 起算的第幾座 */
  place: number;
  temporal: TemporalRelation;
  compound: CompoundRelation;
}

export interface FriendshipResult {
  positions: FriendshipPositions;
  /** rows[i][j]：SEVEN_IDS[i] 怎麼看 SEVEN_IDS[j]；對角線（自己看自己）是 null */
  rows: (FriendshipCell | null)[][];
}

/** 不看盤面的自然關係表：rows[i][j] 是 SEVEN_IDS[i] 怎麼看 SEVEN_IDS[j]，對角線是 null */
export function naturalTable(): (NaturalRelation | null)[][] {
  return SEVEN_IDS.map((of) => SEVEN_IDS.map((toward) => (of === toward ? null : naturalRelation(of, toward))));
}

export function computeFriendship(positions: FriendshipPositions): FriendshipResult {
  const rows = SEVEN_IDS.map((of) =>
    SEVEN_IDS.map((toward): FriendshipCell | null => {
      if (of === toward) return null;
      const natural = naturalRelation(of, toward);
      const place = placeFrom(positions[of], positions[toward]);
      const temporal = temporalRelation(positions[of], positions[toward]);
      return { of, toward, natural, place, temporal, compound: compoundRelation(natural, temporal) };
    }),
  );
  return { positions, rows };
}

/** 命盤的敵友關係。只用到七曜的星座位置，所以出生時間不明也算得出來 */
export function friendshipOf(chart: ChartFacts): FriendshipResult {
  const positions = {} as FriendshipPositions;
  for (const id of SEVEN_IDS) {
    const graha = chart.grahas.find((g) => g.id === id);
    if (!graha) throw new Error(`命盤缺少 ${id}`);
    positions[id] = graha.rashi;
  }
  return computeFriendship(positions);
}
