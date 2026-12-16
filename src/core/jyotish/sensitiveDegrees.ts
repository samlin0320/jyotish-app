// SPDX-License-Identifier: AGPL-3.0-only
// 敏感度數：Pushkara Navamsa、Pushkara Bhaga、Mrityu Bhaga、Drekkana 類別，
// 以及第 22 Drekkana、第 64 Navamsa 的星座。純函式。
//
// 一、Pushkara Navamsa（通行的經典表）：依星座的元素，星座內的九個 3°20′ 段裡有兩段是 Pushkara。
//     火象第 7、9 段；土象第 3、5 段；風象第 6、8 段；水象第 1、3 段。
//
// 二、Pushkara Bhaga（C. S. Patel 整理的表）：火象星座第 21 度、土象第 14 度、風象第 24 度、水象第 7 度。
//     「第 n 度」是序數，指 n−1° 到 n°，中心在 n−0.5°。離中心不到 0.5° 算落在其上。
//
// 三、Mrityu Bhaga：每個星體在每個星座各有一個度數。表列的數字 n 指 n° 到 n+1°，中心在 n+0.5°；
//     離中心不到 0.5° 算落在其上（這個取法與參考站一致，三筆示範盤的 33 個中心值都核對過）。
//     度數表是公開流傳的通行表（PyJHora 的 mrityu_bhaga_base_longitudes 與它相同）。
//     月亮另有一張通行的表（Saravali 一系：8、25、22、22、21、1、4、23、18、20、20、10），參考站預設用它，
//     這裡也用它；其中射手、摩羯、雙魚三格經示範盤核對，其餘九格照公開流傳的數字，未經畫面核對。
//
// 四、Drekkana 類別（Ayudha、Sarpa、Pakshi、Chatushpada、Nigala……）：各家的表出入很大，
//     這裡的 36 格以參考站三筆示範盤看得到的 25 格為準（由畫面歸納；其中 7 格在兩筆以上的示範盤出現，結果相同）。
//     沒看到的 11 格裡，獅子第 1（Pakshi）與天蠍第 1（Sarpa）照公開流傳的 B. V. Raman 表補入
//     （PyJHora 的 drekkana_table_bvraman 收錄；來源標成 "classical"，未經畫面核對）；
//     其餘 9 格各家說法不一，沒有可靠的對照資料，留空（null），不猜。
//
// 五、第 22 Drekkana 是 D3 星座起算的第 8 個星座；第 64 Navamsa 是 D9 星座起算的第 4 個星座
//     （往後數 21 個 Drekkana、63 個 Navamsa 的結果）。
import type { GrahaId } from "../types";
import { degreeInRashi, norm360, rashiOf } from "../zodiac";

export type SensitiveBody = GrahaId | "lagna" | "mandi";

const RASHI_SPAN = 30;
const NAVAMSA_PARTS = 9;
const BHAGA_ORB = 0.5;
const BOUNDARY_TOLERANCE = 1e-9;

/** 元素：0 = 火、1 = 土、2 = 風、3 = 水 */
const elementOf = (rashi: number): number => rashi % 4;

/** 各元素的 Pushkara Navamsa 是星座內的第幾段（1 到 9） */
export const PUSHKARA_NAVAMSA_PARTS: readonly (readonly number[])[] = [
  [7, 9],
  [3, 5],
  [6, 8],
  [1, 3],
];

/** 各元素的 Pushkara Bhaga 是星座內的第幾度（序數） */
export const PUSHKARA_BHAGA_DEGREES: readonly number[] = [21, 14, 24, 7];

export function isPushkaraNavamsa(longitude: number): boolean {
  const lon = norm360(longitude);
  const part = Math.min(NAVAMSA_PARTS, Math.floor((degreeInRashi(lon) * NAVAMSA_PARTS) / RASHI_SPAN) + 1);
  return PUSHKARA_NAVAMSA_PARTS[elementOf(rashiOf(lon))].includes(part);
}

export interface BhagaCheck {
  /** 所在星座那個度數的中心（黃經） */
  center: number;
  /** 與中心的距離（度） */
  distance: number;
  /** 距離不到 0.5° */
  hit: boolean;
  /** 剛好落在 0.5° 的邊界上（不算落在其上） */
  boundary: boolean;
}

function bhagaCheck(longitude: number, center: number): BhagaCheck {
  const distance = Math.abs(norm360(longitude) - center);
  const boundary = Math.abs(distance - BHAGA_ORB) < BOUNDARY_TOLERANCE;
  return { center, distance, hit: distance < BHAGA_ORB && !boundary, boundary };
}

export function pushkaraBhagaOf(longitude: number): BhagaCheck {
  const rashi = rashiOf(longitude);
  return bhagaCheck(longitude, rashi * RASHI_SPAN + PUSHKARA_BHAGA_DEGREES[elementOf(rashi)] - BHAGA_ORB);
}

/** Mrityu Bhaga 度數表：每個星體十二個星座（牡羊到雙魚）的度數 */
export const MRITYU_BHAGA_DEGREES: Record<SensitiveBody, readonly number[]> = {
  sun: [20, 9, 12, 6, 8, 24, 16, 17, 22, 2, 3, 23],
  moon: [8, 25, 22, 22, 21, 1, 4, 23, 18, 20, 20, 10],
  mars: [19, 28, 25, 23, 29, 28, 14, 21, 2, 15, 11, 6],
  mercury: [15, 14, 13, 12, 8, 18, 20, 10, 21, 22, 7, 5],
  jupiter: [19, 29, 12, 27, 6, 4, 13, 10, 17, 11, 15, 28],
  venus: [28, 15, 11, 17, 10, 13, 4, 6, 27, 12, 29, 19],
  saturn: [10, 4, 7, 9, 12, 16, 3, 18, 28, 14, 13, 15],
  rahu: [14, 13, 12, 11, 24, 23, 22, 21, 10, 20, 18, 8],
  ketu: [8, 18, 20, 10, 21, 22, 23, 24, 11, 12, 13, 14],
  mandi: [23, 24, 11, 12, 13, 14, 8, 18, 20, 10, 21, 22],
  lagna: [1, 9, 22, 22, 25, 2, 4, 23, 18, 20, 24, 10],
};

export function mrityuBhagaOf(body: SensitiveBody, longitude: number): BhagaCheck {
  const rashi = rashiOf(longitude);
  return bhagaCheck(longitude, rashi * RASHI_SPAN + MRITYU_BHAGA_DEGREES[body][rashi] + BHAGA_ORB);
}

export type DrekkanaClass =
  | "Ayudha"
  | "Sarpa"
  | "Pakshi"
  | "Chatushpada"
  | "Nigala"
  | "Agni"
  | "Mriga"
  | "Kroora"
  | "Subha"
  | "Misra";

export interface DrekkanaCell {
  classes: readonly DrekkanaClass[];
  /** observed：參考站示範盤看得到；classical：照經典名單補入，未經畫面核對 */
  basis: "observed" | "classical";
}

const seen = (...classes: DrekkanaClass[]): DrekkanaCell => ({ classes, basis: "observed" });
const classical = (...classes: DrekkanaClass[]): DrekkanaCell => ({ classes, basis: "classical" });

/** 十二個星座各三個 Drekkana 的類別；null 是沒有資料的格子 */
export const DREKKANA_CLASSES: readonly (readonly (DrekkanaCell | null)[])[] = [
  [seen("Ayudha", "Kroora"), seen("Mriga", "Subha"), seen("Ayudha", "Misra")],
  [null, seen("Mriga"), seen()],
  [null, seen("Pakshi"), null],
  [seen("Chatushpada"), seen("Sarpa"), seen("Sarpa")],
  [classical("Pakshi"), seen("Ayudha"), seen("Ayudha", "Kroora")],
  [seen("Agni"), null, null],
  [seen(), seen("Pakshi"), seen("Ayudha", "Chatushpada")],
  [classical("Sarpa"), seen("Sarpa", "Kroora"), null],
  [null, null, seen("Ayudha")],
  [seen("Nigala", "Kroora", "Chatushpada"), seen(), seen("Ayudha")],
  [seen("Pakshi", "Kroora"), seen("Agni"), seen()],
  [seen(), null, seen("Sarpa")],
];

const DREKKANA_SPAN = 10;

export interface DrekkanaInfo {
  /** 星座內第幾個 Drekkana，1 到 3 */
  part: number;
  /** 類別；沒有資料時為 null */
  cell: DrekkanaCell | null;
}

export function drekkanaOf(longitude: number): DrekkanaInfo {
  const lon = norm360(longitude);
  const part = Math.min(3, Math.floor(degreeInRashi(lon) / DREKKANA_SPAN) + 1);
  return { part, cell: DREKKANA_CLASSES[rashiOf(lon)][part - 1] };
}

/** 第 22 Drekkana：D3 星座起算的第幾個星座 */
export const DREKKANA_22_PLACE = 8;
/** 第 64 Navamsa：D9 星座起算的第幾個星座 */
export const NAVAMSA_64_PLACE = 4;

/** 從 rashi 起算（含本座）的第 place 個星座 */
export function nthRashiFrom(rashi: number, place: number): number {
  return (((rashi + place - 1) % 12) + 12) % 12;
}
