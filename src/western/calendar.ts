// SPDX-License-Identifier: AGPL-3.0-only
// 把一串日期事件寫成行事曆檔（iCalendar，RFC 5545），手機與電腦的行事曆都能匯入。
// 純函式：只負責產生文字，下載由畫面那一層處理。

export interface CalendarEvent {
  /** 同一筆事件每次匯出都要一樣，重複匯入時行事曆才會更新而不是多出一筆 */
  uid: string;
  /** 開始時刻（UTC 毫秒） */
  utc: number;
  summary: string;
  description: string;
}

export interface CalendarOptions {
  /** 行事曆名稱 */
  name: string;
  /** 提前幾分鐘提醒；0 是準時，null 是不提醒 */
  alarmMinutes: number | null;
  /** 檔案產生的時刻（UTC 毫秒） */
  stamp: number;
  /** 每筆事件佔多久（分鐘），預設 60 */
  durationMinutes?: number;
}

const MINUTE_MS = 60_000;
const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** UTC 毫秒 → 20301206T031500Z */
export function icsUtc(utc: number): string {
  const d = new Date(Math.floor(utc / MINUTE_MS) * MINUTE_MS);
  return (
    `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
  );
}

/** 文字欄位的跳脫：反斜線、分號、逗號、換行 */
export function icsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function utf8Length(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}

/**
 * 一行最多 75 個位元組（UTF-8），超過要折行，下一行以一個空白開頭。
 * 以字元為單位切，不會把一個中文字切成兩半。
 */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = utf8Length(ch.codePointAt(0)!);
    // 接續行開頭的空白也算一個位元組
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** 提前的分鐘數 → 提醒的觸發時間 */
export function alarmTrigger(minutes: number): string {
  if (minutes <= 0) return "PT0S";
  if (minutes % 1440 === 0) return `-P${minutes / 1440}D`;
  if (minutes % 60 === 0) return `-PT${minutes / 60}H`;
  return `-PT${minutes}M`;
}

export function buildCalendar(events: CalendarEvent[], options: CalendarOptions): string {
  const duration = options.durationMinutes ?? 60;
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//jyotish-app//transit dates//ZH-TW",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(options.name)}`,
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${icsText(e.uid)}`,
      `DTSTAMP:${icsUtc(options.stamp)}`,
      `DTSTART:${icsUtc(e.utc)}`,
      `DTEND:${icsUtc(e.utc + duration * MINUTE_MS)}`,
      `SUMMARY:${icsText(e.summary)}`,
      `DESCRIPTION:${icsText(e.description)}`,
      "TRANSP:TRANSPARENT",
    );
    if (options.alarmMinutes !== null) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${icsText(e.summary)}`,
        `TRIGGER:${alarmTrigger(options.alarmMinutes)}`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
