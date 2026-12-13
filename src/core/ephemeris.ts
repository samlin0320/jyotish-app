// SPDX-License-Identifier: AGPL-3.0-only
// 星曆介面。計算核心只透過這個介面取得天文位置，星曆來源可以替換。
import type { AyanamsaId, GrahaId, NodeType, OuterPlanetId, PositionMode, QuadrantHouseSystem, ZodiacMode } from "./types";

export interface SkyOptions {
  positions?: PositionMode;
  zodiac?: ZodiacMode;
  /** 歲差選「自訂」時扣掉的度數 */
  customAyanamsa?: number;
}

export interface BodyState {
  /** 恆星黃經（已扣除歲差），0 到 360 */
  longitude: number;
  latitude: number;
  /** 每日黃經速度（度） */
  speed: number;
}

export interface SkyState {
  bodies: Record<GrahaId, BodyState>;
  /** 平均歲差值（度），用於顯示 */
  ayanamsaMean: number;
  /** 實際從回歸黃經扣除的量（含章動），用於換算上升點 */
  ayanamsaApplied: number;
}

export interface Ephemeris {
  readonly name: string;
  readonly version: string;
  /** 指定儒略日（UT）的九曜位置 */
  sky(julianDayUt: number, ayanamsa: AyanamsaId, node: NodeType, options?: SkyOptions): SkyState;
  /** 天王星、海王星、冥王星的位置（和 sky 用同一套黃道與位置設定） */
  outerPlanets(julianDayUt: number, ayanamsa: AyanamsaId, options?: SkyOptions): Record<OuterPlanetId, BodyState>;
  /** 指定分宮制第 1 到第 12 宮的宮頭（回歸黃經）；算不出來時回傳 null */
  houseCuspsTropical(
    julianDayUt: number,
    latitude: number,
    longitude: number,
    system: QuadrantHouseSystem,
  ): number[] | null;
  /** 上升點的回歸黃經 */
  ascendantTropical(julianDayUt: number, latitude: number, longitude: number): number;
  /** 從 startJulianDayUt 之後的下一次日出（儒略日 UT）；永晝永夜時回傳 null */
  nextSunrise(startJulianDayUt: number, latitude: number, longitude: number): number | null;
  /** 從 startJulianDayUt 之後的下一次日落；永晝永夜時回傳 null */
  nextSunset(startJulianDayUt: number, latitude: number, longitude: number): number | null;
}
