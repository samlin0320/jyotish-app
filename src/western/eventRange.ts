// SPDX-License-Identifier: AGPL-3.0-only
// 事件清單的自訂期間：使用者指定開始與結束的日期（出生時區的當地日期）。純函式。
import { parseLocalDateTime, utcToLocal, zonedToUtc } from "@/core/time";

/** 當地日期，格式 YYYY-MM-DD；結束日當天也算在內 */
export interface DateRange {
  from: string;
  to: string;
}

/** 自訂期間最長幾年。再長搜尋會很久，清單也大到沒辦法看 */
export const MAX_RANGE_YEARS = 10;

const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");

export type RangeProblem = "format" | "order" | "tooLong";

export type ResolvedRange = { ok: true; from: number; to: number } | { ok: false; problem: RangeProblem };

function startOfDay(date: string, tzId: string): number {
  return zonedToUtc(parseLocalDateTime(`${date}T00:00`), tzId).utc;
}

/** 當地日期 → 搜尋用的 UTC 區間：開始日 00:00 到結束日隔天 00:00 */
export function resolveDateRange(range: DateRange, tzId: string): ResolvedRange {
  if (!DATE_RE.test(range.from) || !DATE_RE.test(range.to)) return { ok: false, problem: "format" };
  let from: number;
  let to: number;
  try {
    from = startOfDay(range.from, tzId);
    // 結束日加一天：先取當天正午再加 24 小時，避開日光節約時間換日的一小時誤差
    const noon = zonedToUtc(parseLocalDateTime(`${range.to}T12:00`), tzId).utc;
    to = startOfDay(localDate(noon + DAY_MS, tzId), tzId);
  } catch {
    return { ok: false, problem: "format" };
  }
  if (!(to > from) || range.to < range.from) return { ok: false, problem: "order" };
  if (to - from > (MAX_RANGE_YEARS * 365.25 + 1) * DAY_MS) return { ok: false, problem: "tooLong" };
  return { ok: true, from, to };
}

/** UTC 毫秒 → 指定時區的當地日期 YYYY-MM-DD */
export function localDate(utc: number, tzId: string): string {
  const t = utcToLocal(utc, tzId);
  return `${String(t.year).padStart(4, "0")}-${pad(t.month)}-${pad(t.day)}`;
}

/** 整年的期間：從 year 年 1 月 1 日起，共 years 年 */
export function yearsRange(year: number, years = 1): DateRange {
  return { from: `${year}-01-01`, to: `${year + years - 1}-12-31` };
}

/** UTC 區間（結束不含）→ 畫面上顯示的起訖日期 */
export function rangeToDates(from: number, to: number, tzId: string): DateRange {
  return { from: localDate(from, tzId), to: localDate(Math.max(from, to - 1), tzId) };
}
