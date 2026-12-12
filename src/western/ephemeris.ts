// SPDX-License-Identifier: AGPL-3.0-only
// 西洋占星用的星曆介面。計算核心只透過這個介面取得天文位置，星曆來源可以替換。
import type { HouseSystemId, PlanetId } from "./types";

/** 星曆能直接算出的星體與虛點 */
export type EphemerisBody = PlanetId | "meanNode" | "trueNode" | "meanLilith";

export interface TropicalState {
  /** 回歸黃經，0 到 360 */
  longitude: number;
  latitude: number;
  /** 每日黃經速度（度） */
  speed: number;
}

export interface HouseState {
  /** 十二個宮頭的回歸黃經，索引 0 = 第一宮 */
  cusps: number[];
  ascendant: number;
  mc: number;
  vertex: number;
}

export interface WesternEphemeris {
  readonly name: string;
  readonly version: string;
  /** 指定儒略日（UT）的回歸黃道位置 */
  body(julianDayUt: number, body: EphemerisBody): TropicalState;
  /** 宮頭與軸點。呼叫端要先確認這個宮位制在該緯度算得出來 */
  houses(julianDayUt: number, latitude: number, longitude: number, system: HouseSystemId): HouseState;
  /** 真黃赤交角（度） */
  obliquity(julianDayUt: number): number;
  /** 從 startJulianDayUt 之後的下一次日出（儒略日 UT）；永晝永夜時回傳 null */
  nextSunrise(startJulianDayUt: number, latitude: number, longitude: number): number | null;
  /** 從 startJulianDayUt 之後的下一次日落；永晝永夜時回傳 null */
  nextSunset(startJulianDayUt: number, latitude: number, longitude: number): number | null;
}
