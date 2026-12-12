// SPDX-License-Identifier: AGPL-3.0-only
// 西洋占星的常數表：星體順序、相位、守護與廟旺關係。
import type { AspectId, HouseSystemId, Orbs, PlanetId, PointId, WesternSettings } from "./types";

export const WESTERN_ENGINE_VERSION = "0.1.0";

export const PLANETS: PlanetId[] = [
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
];

/** 七顆古典行星 */
export const CLASSICAL: PlanetId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];

/** 相位表（階梯狀）列出的點，順序固定 */
export const GRID_POINTS: PointId[] = [...PLANETS, "northNode", "asc", "mc"];

/** 會計算相位的點。南交點、下降與天底只是對面的鏡像，不重複計算 */
export const ASPECT_POINTS: PointId[] = [...PLANETS, "northNode", "lilith", "fortune", "asc", "mc"];

export const ASPECTS: { id: AspectId; angle: number }[] = [
  { id: "conjunction", angle: 0 },
  { id: "opposition", angle: 180 },
  { id: "trine", angle: 120 },
  { id: "square", angle: 90 },
  { id: "sextile", angle: 60 },
];

/** 預設容許度：合相 7°，其餘主要相位 6° */
export const DEFAULT_ORBS: Orbs = { conjunction: 7, opposition: 6, trine: 6, square: 6, sextile: 6 };

export const MAX_ORB = 12;

export const DEFAULT_WESTERN_SETTINGS: WesternSettings = {
  zodiac: "tropical",
  houseSystem: "placidus",
  node: "mean",
  orbs: DEFAULT_ORBS,
};

export const HOUSE_SYSTEMS: HouseSystemId[] = [
  "placidus",
  "koch",
  "regiomontanus",
  "campanus",
  "porphyry",
  "alcabitius",
  "equal",
  "wholeSign",
];

/** 在極圈內算不出來的宮位制 */
export const POLAR_LIMITED: HouseSystemId[] = ["placidus", "koch"];

/** 各星座的古典守護星，索引 0 = 牡羊 */
export const SIGN_RULERS: PlanetId[] = [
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

/** 現代守護星：只有天蠍、水瓶、雙魚另有一顆 */
export const MODERN_CO_RULERS: Partial<Record<number, PlanetId>> = { 7: "pluto", 10: "uranus", 11: "neptune" };

/** 各星座的擢升星（旺），沒有的星座為 null */
export const SIGN_EXALTED: (PlanetId | null)[] = [
  "sun",
  "moon",
  null,
  "jupiter",
  null,
  "mercury",
  "saturn",
  null,
  null,
  "mars",
  null,
  "venus",
];

/** 星座的元素：0 火、1 土、2 風、3 水 */
export function elementOf(sign: number): 0 | 1 | 2 | 3 {
  return (sign % 4) as 0 | 1 | 2 | 3;
}

/** 行星日的主星，索引 0 = 星期日 */
export const WEEKDAY_RULERS: PlanetId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

/** 迦勒底順序（由慢到快），行星時依這個順序輪替 */
export const CHALDEAN_ORDER: PlanetId[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];
