// SPDX-License-Identifier: AGPL-3.0-only
// 西洋占星計算核心的資料型別。這一層不依賴 React 或瀏覽器 API，可以在瀏覽器與 Node 執行。
import type { NodeType } from "@/core/types";

export type PlanetId =
  | "sun"
  | "moon"
  | "mercury"
  | "venus"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune"
  | "pluto";

/** 盤上會出現的所有點：行星、交點、莉莉絲、福點與四個軸點 */
export type PointId = PlanetId | "northNode" | "southNode" | "lilith" | "fortune" | "asc" | "mc" | "dsc" | "ic";

export type PointKind = "planet" | "node" | "point" | "angle";

export type HouseSystemId =
  | "placidus"
  | "koch"
  | "regiomontanus"
  | "campanus"
  | "porphyry"
  | "alcabitius"
  | "equal"
  | "wholeSign";

export type AspectId = "conjunction" | "opposition" | "trine" | "square" | "sextile";

export type AspectPhase = "applying" | "separating" | "exact";

export type Orbs = Record<AspectId, number>;

export interface WesternSettings {
  /** 這一版只提供回歸黃道 */
  zodiac: "tropical";
  houseSystem: HouseSystemId;
  node: NodeType;
  /** 各相位的容許度（度） */
  orbs: Orbs;
}

export type EssentialDignity = "domicile" | "exaltation" | "detriment" | "fall" | null;

export interface PointPosition {
  id: PointId;
  kind: PointKind;
  /** 回歸黃經，0 到 360 */
  longitude: number;
  /** 黃緯；軸點與福點為 0 */
  latitude: number;
  /** 每日黃經速度（度） */
  speed: number;
  /** 星座，0 = 牡羊 到 11 = 雙魚 */
  sign: number;
  /** 星座內度數，0 到 30 */
  degree: number;
  /** 所在宮位，1 到 12；出生時間不明時為 null */
  house: number | null;
  /** 只對行星判定；交點與虛點一律為 false */
  retrograde: boolean;
  /** 廟旺陷弱；只對七顆古典行星判定 */
  dignity: EssentialDignity;
  /** 這顆星以古典守護關係主宰的宮位；出生時間不明或非古典行星時為空陣列 */
  rulesHouses: number[];
}

export interface HouseCusp {
  /** 1 到 12 */
  house: number;
  longitude: number;
  sign: number;
  degree: number;
}

export interface HouseFacts {
  /** 使用者要求的宮位制 */
  requested: HouseSystemId;
  /** 實際採用的宮位制；高緯度算不出來時會與 requested 不同 */
  used: HouseSystemId;
  cusps: HouseCusp[];
  ascendant: number;
  mc: number;
  vertex: number;
}

export interface Aspect {
  a: PointId;
  b: PointId;
  type: AspectId;
  /** 相位的標準角度：0、60、90、120、180 */
  angle: number;
  /** 兩點實際的角距，0 到 180 */
  separation: number;
  /** 與標準角度的差距（絕對值，度） */
  orb: number;
  phase: AspectPhase;
}

export type WesternWarningCode =
  | "time_unknown"
  | "time_approximate"
  | "local_time_ambiguous"
  | "local_time_nonexistent"
  | "dst_ignored"
  | "house_system_fallback"
  | "sunrise_unavailable";

export interface DayFacts {
  /** 當地當天的日出、日落（UTC 毫秒）；永晝永夜時為 null */
  sunrise: number | null;
  sunset: number | null;
  /** 太陽是否在地平線上（日生盤）；出生時間不明時為 null */
  isDayChart: boolean | null;
  /** 行星日的主星（以日出為一日之始）；算不出日出時為 null */
  dayRuler: PlanetId | null;
  /** 行星時的主星（不等長時制）；算不出來時為 null */
  hourRuler: PlanetId | null;
}

export interface WesternMeta {
  engineVersion: string;
  ephemeris: string;
  ephemerisVersion: string;
  zodiac: "tropical";
  node: NodeType;
  orbs: Orbs;
  /** 出生時刻的 UTC 毫秒時間戳 */
  utc: number;
  julianDay: number;
  utcOffsetMinutes: number;
  /** 真黃赤交角（度） */
  obliquity: number;
  warnings: WesternWarningCode[];
}

export interface WesternChart {
  meta: WesternMeta;
  /** 依顯示順序排列：行星、交點、莉莉絲、福點、軸點 */
  points: PointPosition[];
  /** 出生時間不明時為 null */
  houses: HouseFacts | null;
  aspects: Aspect[];
  day: DayFacts;
}
