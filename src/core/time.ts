// SPDX-License-Identifier: AGPL-3.0-only
// 當地民用時間與 UTC 的換算。時區規則（含歷史上的日光節約時間）來自執行環境內建的 IANA 時區資料。
import { DAY_MS } from "./constants";

export interface LocalDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export type LocalTimeStatus = "ok" | "ambiguous" | "nonexistent";

export interface ZonedResult {
  /** UTC 毫秒時間戳 */
  utc: number;
  /** 該時刻的 UTC 偏移（分鐘，東為正） */
  offsetMinutes: number;
  status: LocalTimeStatus;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tzId: string): Intl.DateTimeFormat {
  let f = formatters.get(tzId);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tzId,
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(tzId, f);
  }
  return f;
}

export function isValidTimeZone(tzId: string): boolean {
  try {
    formatterFor(tzId);
    return true;
  } catch {
    return false;
  }
}

export function parseLocalDateTime(text: string): LocalDateTime {
  const m = /^(-?\d{1,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim());
  if (!m) throw new Error(`無法解析的當地時間：${text}`);
  const value: LocalDateTime = {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: m[6] ? Number(m[6]) : 0,
  };
  if (
    value.month < 1 ||
    value.month > 12 ||
    value.day < 1 ||
    value.day > 31 ||
    value.hour > 23 ||
    value.minute > 59 ||
    value.second > 59
  ) {
    throw new Error(`當地時間超出範圍：${text}`);
  }
  // 檢查日期是否真的存在（例如 2 月 30 日）
  const check = new Date(localAsUtcMs(value));
  if (check.getUTCMonth() + 1 !== value.month || check.getUTCDate() !== value.day) {
    throw new Error(`不存在的日期：${text}`);
  }
  return value;
}

/** 把當地時間的各欄位當成 UTC 來算毫秒數 */
export function localAsUtcMs(t: LocalDateTime): number {
  const d = new Date(Date.UTC(2000, t.month - 1, t.day, t.hour, t.minute, t.second));
  d.setUTCFullYear(t.year);
  return d.getTime();
}

/** 某個 UTC 時刻在指定時區的 UTC 偏移（分鐘） */
export function offsetMinutesAt(utcMs: number, tzId: string): number {
  const parts = formatterFor(tzId).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const era = parts.find((p) => p.type === "era")?.value ?? "AD";
  const year = era.startsWith("B") ? 1 - get("year") : get("year");
  const local = localAsUtcMs({
    year,
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  });
  // 四捨五入到秒，再轉成分鐘（歷史上的地方平時可能不是整分鐘）
  return Math.round((local - utcMs) / 1000) / 60;
}

/**
 * 把當地民用時間換成 UTC。
 * 日光節約時間切換時，當地時間可能出現兩次（ambiguous）或不存在（nonexistent）：
 * - ambiguous：取較早的那一次（仍在日光節約時間內），並回報狀態讓介面提示使用者。
 * - nonexistent：以切換前的偏移換算，並回報狀態。
 */
export function zonedToUtc(local: LocalDateTime, tzId: string): ZonedResult {
  const naive = localAsUtcMs(local);
  const before = offsetMinutesAt(naive - DAY_MS, tzId);
  const after = offsetMinutesAt(naive + DAY_MS, tzId);
  const candidates = Array.from(new Set([before, after]));
  const valid: ZonedResult[] = [];
  for (const offset of candidates) {
    const utc = naive - offset * 60_000;
    if (offsetMinutesAt(utc, tzId) === offset) {
      valid.push({ utc, offsetMinutes: offset, status: "ok" });
    }
  }
  if (valid.length === 1) return valid[0];
  if (valid.length > 1) {
    valid.sort((a, b) => a.utc - b.utc);
    return { ...valid[0], status: "ambiguous" };
  }
  return { utc: naive - before * 60_000, offsetMinutes: before, status: "nonexistent" };
}

/**
 * 那一年的標準時間時差（分鐘）：取一月中與七月中兩個時差裡較小的那一個。
 * 北半球的日光節約時間落在夏季、南半球落在年初年尾，取較小值兩邊都適用。
 * 限制：整年都撥快的年份（例如英國 1941–1945 年的雙重夏令時間）會得到撥快一小時後的時差。
 */
export function standardOffsetMinutes(year: number, tzId: string): number {
  const at = (month: number) => {
    const d = new Date(Date.UTC(2000, month, 15));
    d.setUTCFullYear(year);
    return offsetMinutesAt(d.getTime(), tzId);
  };
  return Math.min(at(0), at(6));
}

export interface BirthZoned extends ZonedResult {
  /** 時區資料顯示當時實施日光節約時間 */
  dst: boolean;
  /** 依設定沒有套用日光節約時間，改用標準時間換算 */
  dstIgnored: boolean;
}

/**
 * 出生時間換成 UTC。ignoreDst 為真而且時區資料顯示當時實施日光節約時間時，
 * 改用那一年的標準時間時差換算（輸入的鐘面時間視為標準時間）。
 * 當時沒有日光節約時間的話，ignoreDst 沒有任何作用。
 */
export function birthZonedToUtc(local: LocalDateTime, tzId: string, ignoreDst = false): BirthZoned {
  const zoned = zonedToUtc(local, tzId);
  const standard = standardOffsetMinutes(local.year, tzId);
  const dst = zoned.offsetMinutes > standard;
  // 日光節約時間開始時被跳過的那一小時，在標準時間裡是存在的；結束時重複的那一小時，
  // 其中較晚的一次就是標準時間。兩種情形在不套用時都能明確換算。
  const edge = zoned.status !== "ok";
  if (!ignoreDst || !(dst || edge)) return { ...zoned, dst, dstIgnored: false };
  return {
    utc: localAsUtcMs(local) - standard * 60_000,
    offsetMinutes: standard,
    status: "ok",
    dst: true,
    dstIgnored: true,
  };
}

export function utcToJulianDay(utcMs: number): number {
  return utcMs / DAY_MS + 2440587.5;
}

export function julianDayToUtc(jd: number): number {
  return (jd - 2440587.5) * DAY_MS;
}

/** UTC 時刻在指定時區的當地欄位 */
export function utcToLocal(utcMs: number, tzId: string): LocalDateTime {
  const shifted = new Date(utcMs + offsetMinutesAt(utcMs, tzId) * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}
