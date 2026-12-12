// SPDX-License-Identifier: AGPL-3.0-only
import type { GrahaId } from "./types";

export const ENGINE_VERSION = "0.1.0";

export const GRAHAS: GrahaId[] = [
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
];

/** 七曜（不含 Rahu、Ketu） */
export const SEVEN: GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

/** 各星座的主星，索引 0 = Mesha */
export const RASHI_LORDS: GrahaId[] = [
  "mars",
  "venus",
  "mercury",
  "moon",
  "sun",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "saturn",
  "jupiter",
];

export const NAKSHATRA_SPAN = 360 / 27;
export const PADA_SPAN = NAKSHATRA_SPAN / 4;

/** Vimshottari 的順序，同時也是 27 宿宿主的循環順序 */
export const VIMSHOTTARI_ORDER: GrahaId[] = [
  "ketu",
  "venus",
  "sun",
  "moon",
  "mars",
  "rahu",
  "jupiter",
  "saturn",
  "mercury",
];

export const VIMSHOTTARI_YEARS: Record<GrahaId, number> = {
  ketu: 7,
  venus: 20,
  sun: 6,
  moon: 10,
  mars: 7,
  rahu: 18,
  jupiter: 16,
  saturn: 19,
  mercury: 17,
};

export const VIMSHOTTARI_TOTAL = 120;
export const DASHA_YEAR_DAYS = 365.25;
export const DAY_MS = 86_400_000;

/** 旺位星座與最旺度數 */
export const EXALTATION: Partial<Record<GrahaId, { rashi: number; degree: number }>> = {
  sun: { rashi: 0, degree: 10 },
  moon: { rashi: 1, degree: 3 },
  mars: { rashi: 9, degree: 28 },
  mercury: { rashi: 5, degree: 15 },
  jupiter: { rashi: 3, degree: 5 },
  venus: { rashi: 11, degree: 27 },
  saturn: { rashi: 6, degree: 20 },
};

/** Moolatrikona 的星座與度數範圍（含起點，不含終點） */
export const MOOLATRIKONA: Partial<Record<GrahaId, { rashi: number; from: number; to: number }>> = {
  sun: { rashi: 4, from: 0, to: 20 },
  moon: { rashi: 1, from: 3, to: 30 },
  mars: { rashi: 0, from: 0, to: 12 },
  mercury: { rashi: 5, from: 15, to: 20 },
  jupiter: { rashi: 8, from: 0, to: 10 },
  venus: { rashi: 6, from: 0, to: 15 },
  saturn: { rashi: 10, from: 0, to: 20 },
};

/** 自然友敵（Naisargika Maitri）。未列出者為中性 */
export const NATURAL_FRIENDS: Partial<Record<GrahaId, GrahaId[]>> = {
  sun: ["moon", "mars", "jupiter"],
  moon: ["sun", "mercury"],
  mars: ["sun", "moon", "jupiter"],
  mercury: ["sun", "venus"],
  jupiter: ["sun", "moon", "mars"],
  venus: ["mercury", "saturn"],
  saturn: ["mercury", "venus"],
};

export const NATURAL_ENEMIES: Partial<Record<GrahaId, GrahaId[]>> = {
  sun: ["venus", "saturn"],
  moon: [],
  mars: ["mercury"],
  mercury: ["moon"],
  jupiter: ["mercury", "venus"],
  venus: ["sun", "moon"],
  saturn: ["sun", "moon", "mars"],
};

/** 燃燒（Asta）的容許度：與太陽的黃經差小於此值視為燃燒 */
export const COMBUSTION_ORB: Partial<Record<GrahaId, { direct: number; retrograde: number }>> = {
  moon: { direct: 12, retrograde: 12 },
  mars: { direct: 17, retrograde: 17 },
  mercury: { direct: 14, retrograde: 12 },
  jupiter: { direct: 11, retrograde: 11 },
  venus: { direct: 10, retrograde: 8 },
  saturn: { direct: 15, retrograde: 15 },
};

/**
 * Graha Drishti：從所在宮位起算（含本宮）的第幾宮。
 * 這一版只處理七曜；Rahu、Ketu 的 Drishti 各派說法不同，暫不計入。
 */
export const DRISHTI_HOUSES: Partial<Record<GrahaId, number[]>> = {
  sun: [7],
  moon: [7],
  mercury: [7],
  venus: [7],
  mars: [4, 7, 8],
  jupiter: [5, 7, 9],
  saturn: [3, 7, 10],
};

export const KENDRA = [1, 4, 7, 10];
export const TRIKONA = [1, 5, 9];
export const DUSTHANA = [6, 8, 12];
