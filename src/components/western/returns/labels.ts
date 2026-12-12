// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤介面用的中文字串（繁體中文、台灣用語）。
import { offsetMinutesAt, utcToLocal } from "@/core/time";
import type { ReturnKind, ReturnWarningCode } from "@/western/returns";

export const RETURN_KIND_ZH: Record<ReturnKind, string> = { solar: "太陽返照", lunar: "月返照" };

export const RETURN_BODY_ZH: Record<ReturnKind, string> = { solar: "太陽", lunar: "月亮" };

/** 盤種的一句話說明 */
export const RETURN_KIND_HINT: Record<ReturnKind, string> = {
  solar: "行運太陽回到本命太陽度數的那一刻起盤，一年一次，週期約 365.24 天。",
  lunar: "行運月亮回到本命月亮度數的那一刻起盤，約每 27.3 天一次。",
};

export const RETURN_WARNING_ZH: Record<ReturnWarningCode, string> = {
  moment_not_converged: "這一次的返照時刻沒有收斂到設定的精度，盤面僅供參考。請改用別的年份或月份再試一次。",
  natal_time_unknown:
    "本命的出生時間不明，本命盤是以當地正午起盤的：本命太陽可能差到 0.5 度、月亮差到 6.6 度，返照時刻跟著只是近似值，而且沒有本命宮位可以比對軸點。",
  return_time_shifted:
    "返照時刻落在日光節約時間結束時重複的那一小時，而這個地點的時差不是整小時，無法指定是前一次還是後一次，盤面可能差一小時。",
};

/** 軸點對應表裡的來源說明 */
export const CROSSING_FROM_ZH: Record<"return" | "natal", string> = { return: "返照", natal: "本命" };

export const ANGLE_SHORT_ZH: Record<"asc" | "mc", string> = { asc: "上升", mc: "天頂" };

const pad = (n: number) => String(n).padStart(2, "0");

/** 返照時刻的顯示：到秒的當地時間，例如 2026-07-14 09:25:31 */
export function formatInstant(utc: number, tzId: string): string {
  const t = utcToLocal(utc, tzId);
  return `${t.year}-${pad(t.month)}-${pad(t.day)} ${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}`;
}

/** 同一個時刻的 UTC 寫法 */
export function formatInstantUtc(utc: number): string {
  return `${formatInstant(utc, "UTC")} UTC`;
}

/**
 * 返照時刻在指定時區的時差（分鐘）。
 * 返照時刻是連續的數值，可能不是整秒；offsetMinutesAt 以「當地時間字串減去時刻」求時差，
 * 餘下的毫秒會讓結果變成帶小數的分鐘（例如 479.98），formatOffset 就會印出 UTC+7:60。
 * 先把時刻取整到秒再算，時差才會是整數。
 */
export function instantOffsetMinutes(utc: number, tzId: string): number {
  return offsetMinutesAt(Math.round(utc / 1000) * 1000, tzId);
}
