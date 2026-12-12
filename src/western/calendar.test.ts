// SPDX-License-Identifier: AGPL-3.0-only
// 行事曆檔的測試。
import { describe, expect, it } from "vitest";
import { alarmTrigger, buildCalendar, foldLine, icsText, icsUtc } from "./calendar";

const utf8 = (text: string) => new TextEncoder().encode(text).length;

describe("時間與文字的格式", () => {
  it("時間寫成 UTC，秒數歸零", () => {
    expect(icsUtc(Date.UTC(2030, 11, 6, 3, 15, 42))).toBe("20301206T031500Z");
    expect(icsUtc(Date.UTC(2031, 0, 1, 0, 0, 0))).toBe("20310101T000000Z");
  });

  it("反斜線、分號、逗號、換行都要跳脫", () => {
    expect(icsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    expect(icsText("第一行\r\n第二行")).toBe("第一行\\n第二行");
  });

  it("提醒的觸發時間", () => {
    expect(alarmTrigger(0)).toBe("PT0S");
    expect(alarmTrigger(60)).toBe("-PT1H");
    expect(alarmTrigger(90)).toBe("-PT90M");
    expect(alarmTrigger(1440)).toBe("-P1D");
    expect(alarmTrigger(4320)).toBe("-P3D");
  });
});

describe("折行", () => {
  it("短的行不動", () => {
    expect(foldLine("SUMMARY:短")).toBe("SUMMARY:短");
  });

  it("每一行不超過 75 個位元組，接起來和原文一樣，中文字不會被切開", () => {
    const line = `DESCRIPTION:${"流年星金星合相本命火星落四宮".repeat(12)}`;
    const folded = foldLine(line);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(utf8(part)).toBeLessThanOrEqual(75);
    for (const part of parts.slice(1)) expect(part.startsWith(" ")).toBe(true);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join("")).toBe(line);
  });
});

describe("整份行事曆", () => {
  const events = [
    { uid: "a-1@test", utc: Date.UTC(2030, 11, 6, 3, 15), summary: "流年星 金星♀ 獅子 合相 ☌ 本命 火星♂ 落4宮", description: "第一行\n第二行" },
    { uid: "a-2@test", utc: Date.UTC(2030, 11, 14, 9, 0), summary: "第二筆", description: "" },
  ];
  const text = buildCalendar(events, { name: "測試 危險日期", alarmMinutes: 1440, stamp: Date.UTC(2026, 11, 12) });
  const lines = text.split("\r\n");

  it("頭尾與行尾符合格式", () => {
    expect(lines[0]).toBe("BEGIN:VCALENDAR");
    expect(lines).toContain("VERSION:2.0");
    expect(lines).toContain("X-WR-CALNAME:測試 危險日期");
    expect(lines.at(-2)).toBe("END:VCALENDAR");
    expect(lines.at(-1)).toBe("");
    expect(text.replaceAll("\r\n", "")).not.toContain("\n");
  });

  it("每筆事件有識別碼、開始、結束（一小時）、標題、內文與提醒", () => {
    expect(lines.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(2);
    expect(lines.filter((l) => l === "END:VEVENT")).toHaveLength(2);
    expect(lines).toContain("UID:a-1@test");
    expect(lines).toContain("DTSTAMP:20261212T000000Z");
    expect(lines).toContain("DTSTART:20301206T031500Z");
    expect(lines).toContain("DTEND:20301206T041500Z");
    expect(lines).toContain("SUMMARY:流年星 金星♀ 獅子 合相 ☌ 本命 火星♂ 落4宮");
    expect(lines).toContain("DESCRIPTION:第一行\\n第二行");
    expect(lines.filter((l) => l === "TRIGGER:-P1D")).toHaveLength(2);
    expect(lines.filter((l) => l === "ACTION:DISPLAY")).toHaveLength(2);
  });

  it("選不提醒時沒有提醒區塊", () => {
    const quiet = buildCalendar(events, { name: "x", alarmMinutes: null, stamp: 0 });
    expect(quiet).not.toContain("VALARM");
    expect(quiet).toContain("BEGIN:VEVENT");
  });

  it("沒有事件時仍是合法的空行事曆", () => {
    const empty = buildCalendar([], { name: "x", alarmMinutes: 0, stamp: 0 });
    expect(empty.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(empty.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(empty).not.toContain("VEVENT");
  });
});
