// SPDX-License-Identifier: AGPL-3.0-only
// 泛音盤（harmonic chart）：把本命盤每一個點的黃經乘以一個倍數 N，再取模 360，得到一張衍生盤。
// 純函式，不依賴 React、網路或星曆：輸入一張算好的本命盤，輸出一張衍生盤。
//
// 三種決定倍數的方式都做：
//   - 倍數泛音：從固定清單挑一個整數。
//   - 行星泛音：倍數 = 1 + 該星本命黃經 / 360（由參考站畫面歸納而來，見 PLANET_HARMONIC 註解）。
//   - 年紀泛音：倍數 = 年齡（小數年）+ 1（同樣由畫面歸納；年長基準無法由畫面分辨，故做成選項）。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { findAspects, type AspectInput } from "@/western/aspects";
import { essentialDignityOf } from "@/western/chart";
import { ASPECT_POINTS } from "@/western/constants";
import type { PointId, PointPosition, WesternChart } from "@/western/types";

/** 參考站「倍數泛音」選單裡的可選值，照畫面原樣（不是 1 到 60 的全部整數） */
export const HARMONIC_MULTIPLES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 20, 40, 60];

/** 泛音倍數的合理範圍：小於 1 的倍數會把整個盤壓在一小段弧上，沒有意義 */
export const MIN_HARMONIC = 1;
export const MAX_HARMONIC = 360;

export type HarmonicMode = "multiple" | "planet" | "age";

/**
 * 「年紀泛音」怎麼把兩個時刻的差換算成小數年。
 *
 * - `anniversary`（預設，與參考站一致）：**只看日期，不看時刻**。先數滿幾次生日，
 *   再加上「距上次生日的整日數 ÷ 這一個生日年的日數」。
 * - `exact`：教科書式的精確年齡，用實際經過的時間除以儒略年（365.25 日），會隨時刻改變。
 *
 * `anniversary` 這一條是由參考站畫面歸納來的，推導與驗證見 harmonic.test.ts：
 * 示範盤（2000-03-01 生）在 2026-12-13 顯示 27.7863，距 2026-03-01 的整日數是 287，
 * 287 / 365 + 26 + 1 = 27.786301，四捨五入到小數第四位正好是 27.7863；
 * 其他候選算法（整日/365.25、總時長/365.25、總時長/365.2422、毫秒周年制）都對不上。
 * 樣本外佐證：同一頁在 20:50 與 21:46 兩次觀察都顯示 27.7863，排除了所有會隨時刻改變的算法。
 *
 * 仍無法確認的一點：這個示範的生日年剛好是 365 日，所以分母是「該生日年的實際日數」
 * 還是固定的 365 分辨不出來。這裡採用實際日數（閏年區間會是 366），畫面上也標明這一點。
 */
export type AgeYearBasis = "anniversary" | "exact";

const DAY_MS = 86_400_000;
const JULIAN_YEAR_DAYS = 365.25;

/** 泛音黃經：乘以倍數後折回 0 到 360 */
export function harmonicLongitude(longitude: number, multiple: number): number {
  return norm360(longitude * multiple);
}

/**
 * 「行星泛音」的倍數。
 * **這條規則是由參考站畫面歸納來的，不是公開文獻**：示範盤顯示太陽 1.9474、月亮 1.7935，
 * 反推 (1.9474 − 1) × 360 = 341.06°、(1.7935 − 1) × 360 = 285.66°，
 * 分別等於該盤太陽與月亮的黃經。只有兩個資料點，另一張盤的樣本外驗證見 harmonic.test.ts。
 */
export function planetHarmonic(longitude: number): number {
  return 1 + norm360(longitude) / 360;
}

/** 把一個時刻截到當地日期的 00:00（UTC 毫秒），好讓年齡只由日期決定 */
function startOfDay(utc: number): number {
  const d = new Date(utc);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * 年齡（小數年）。birthUtc、targetUtc 為 UTC 毫秒。
 * 注意：`anniversary` 只用日期，所以呼叫端傳進來的時刻應該已經換算成**當地**時間的毫秒，
 * 不然跨時區時日期會差一天。
 */
export function ageInYears(birthUtc: number, targetUtc: number, basis: AgeYearBasis): number {
  if (basis === "exact") {
    return (targetUtc - birthUtc) / (JULIAN_YEAR_DAYS * DAY_MS);
  }
  const birthDay = startOfDay(birthUtc);
  const targetDay = startOfDay(targetUtc);
  const birth = new Date(birthDay);
  const anniversaryAt = (offset: number) =>
    Date.UTC(birth.getUTCFullYear() + offset, birth.getUTCMonth(), birth.getUTCDate());

  let years = new Date(targetDay).getUTCFullYear() - birth.getUTCFullYear();
  if (anniversaryAt(years) > targetDay) years -= 1;
  const from = anniversaryAt(years);
  const to = anniversaryAt(years + 1);
  return years + Math.round((targetDay - from) / DAY_MS) / Math.round((to - from) / DAY_MS);
}

/** 「年紀泛音」的倍數：年齡 + 1（由參考站標籤「泛音年紀+1」與示範盤數值歸納） */
export function ageHarmonic(birthUtc: number, targetUtc: number, basis: AgeYearBasis): number {
  return ageInYears(birthUtc, targetUtc, basis) + 1;
}

/** 泛音盤裡的一個點：保留本命的 id 與種類，位置換成泛音位置 */
function harmonicPoint(point: PointPosition, multiple: number): PointPosition {
  const longitude = harmonicLongitude(point.longitude, multiple);
  const sign = rashiOf(longitude);
  return {
    id: point.id,
    kind: point.kind,
    longitude,
    // 黃緯不隨泛音倍數變換；泛音盤只是黃經的映射，所以一律記 0，不要讓人誤以為是真實緯度
    latitude: 0,
    speed: point.speed * multiple,
    sign,
    degree: degreeInRashi(longitude),
    // 宮位留空：參考站的泛音盤有宮位，但算法無法確認（見本檔頭與頁面上的說明）
    house: null,
    retrograde: point.retrograde,
    dignity: essentialDignityOf(point.id, sign),
    rulesHouses: [],
  };
}

/**
 * 泛音盤。
 *
 * 規則：盤上**每一個**點（含交點、莉莉絲、福點與四個軸點）的黃經都乘以 N 取模 360，
 * 再以泛音位置重算星座、度數、廟旺陷弱與相位。
 *
 * `houses` 一律為 null。參考站的泛音盤畫面上有 Placidus 宮位，但無法確認它是把本命宮位照搬、
 * 還是由泛音上升重算，兩種做法會給出不同的宮位，所以這裡不畫宮位，也在頁面上說明這一點，
 * 不用猜的算法湊一個數字出來。
 */
export function harmonicChart(natal: WesternChart, multiple: number): WesternChart {
  const points = natal.points.map((p) => harmonicPoint(p, multiple));

  const inputs: AspectInput[] = [];
  for (const id of ASPECT_POINTS) {
    const p = points.find((x) => x.id === id);
    if (p) inputs.push({ id: p.id, longitude: p.longitude, speed: p.speed });
  }
  const isAngle = (id: PointId) => id === "asc" || id === "mc";
  const aspects = findAspects(
    inputs,
    natal.meta.orbs,
    (a, b) => (isAngle(a) || a === "fortune") && (isAngle(b) || b === "fortune"),
  );

  return {
    meta: { ...natal.meta, orbs: { ...natal.meta.orbs } },
    points,
    houses: null,
    aspects,
    day: natal.day,
  };
}
