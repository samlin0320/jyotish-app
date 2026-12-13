// SPDX-License-Identifier: AGPL-3.0-only
// 星曆程式庫沒有內建、由本程式自己算的歲差：Sri Surya Siddhanta（SSS）。
// 自訂歲差交給星曆程式庫的「使用者自訂」模式，這裡只管它的數值範圍。
import type { AyanamsaId } from "./types";

/**
 * SSS 歲差：每個 Surya Siddhanta 年（365.258756 天）增加 54 角秒的直線，
 * 零點落在西元 499 年 3 月（Kali 3600 年）。
 *
 * 這條直線是由兩個公開可見的數值歸納出來的（2000 年與 2026 年各一個時刻），
 * 兩點都吻合到 0.002 角秒以內。Surya Siddhanta 原本的模型是在 ±27° 之間來回擺動，
 * 直線只在大約西元 499 年到 2299 年之間等同於它；這個範圍以外沒有驗證過。
 */
export const SSS_ZERO_JD = 1903396.6859;
export const SSS_YEAR_DAYS = 365.258756;
export const SSS_ARCSEC_PER_YEAR = 54;
const SSS_DEGREES_PER_DAY = SSS_ARCSEC_PER_YEAR / 3600 / SSS_YEAR_DAYS;

export function sssAyanamsa(julianDayUt: number): number {
  return (julianDayUt - SSS_ZERO_JD) * SSS_DEGREES_PER_DAY;
}

/** 自訂歲差可以輸入的範圍（度） */
export const CUSTOM_AYANAMSA_MIN = -30;
export const CUSTOM_AYANAMSA_MAX = 60;
/** 沒有輸入自訂數值時用的值（度）；0 等於不扣歲差 */
export const DEFAULT_CUSTOM_AYANAMSA = 0;

/** 自訂歲差實際要用的度數：不合法或沒有輸入時用預設值 */
export function customAyanamsaValue(custom: unknown): number {
  return validCustomAyanamsa(custom) ? custom : DEFAULT_CUSTOM_AYANAMSA;
}

export function validCustomAyanamsa(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= CUSTOM_AYANAMSA_MIN && value <= CUSTOM_AYANAMSA_MAX;
}

export interface OwnAyanamsa {
  /** 從回歸黃經扣掉的量（度） */
  value: number;
  /** 每天增加多少度；恆星黃經的速度要扣掉這個量 */
  ratePerDay: number;
}

/** 本程式自己算的歲差；其他（交給星曆程式庫的）回傳 null */
export function ownAyanamsa(id: AyanamsaId, julianDayUt: number): OwnAyanamsa | null {
  if (id === "sss") return { value: sssAyanamsa(julianDayUt), ratePerDay: SSS_DEGREES_PER_DAY };
  return null;
}
