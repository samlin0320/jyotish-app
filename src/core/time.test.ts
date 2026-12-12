// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import {
  birthZonedToUtc,
  parseLocalDateTime,
  standardOffsetMinutes,
  utcToJulianDay,
  utcToLocal,
  zonedToUtc,
} from "./time";

const iso = (ms: number) => new Date(ms).toISOString();

describe("當地時間換算 UTC", () => {
  it("臺北，一般情況", () => {
    const r = zonedToUtc(parseLocalDateTime("1990-05-15T08:30"), "Asia/Taipei");
    expect(iso(r.utc)).toBe("1990-05-15T00:30:00.000Z");
    expect(r.offsetMinutes).toBe(480);
    expect(r.status).toBe("ok");
  });

  it("臺北，歷史上的日光節約時間（1975 年夏季為 UTC+9）", () => {
    const summer = zonedToUtc(parseLocalDateTime("1975-07-01T12:00"), "Asia/Taipei");
    expect(summer.offsetMinutes).toBe(540);
    expect(iso(summer.utc)).toBe("1975-07-01T03:00:00.000Z");
    const winter = zonedToUtc(parseLocalDateTime("1975-12-01T12:00"), "Asia/Taipei");
    expect(winter.offsetMinutes).toBe(480);
  });

  it("不存在的當地時間（紐約 2021 年春季撥快）", () => {
    const r = zonedToUtc(parseLocalDateTime("2021-03-14T02:30"), "America/New_York");
    expect(r.status).toBe("nonexistent");
  });

  it("出現兩次的當地時間（紐約 2021 年秋季撥回），取較早的一次", () => {
    const r = zonedToUtc(parseLocalDateTime("2021-11-07T01:30"), "America/New_York");
    expect(r.status).toBe("ambiguous");
    expect(r.offsetMinutes).toBe(-240);
    expect(iso(r.utc)).toBe("2021-11-07T05:30:00.000Z");
  });

  it("半小時時區與來回換算", () => {
    const r = zonedToUtc(parseLocalDateTime("2000-01-01T05:30"), "Asia/Kolkata");
    expect(iso(r.utc)).toBe("2000-01-01T00:00:00.000Z");
    expect(utcToLocal(r.utc, "Asia/Kolkata")).toMatchObject({ year: 2000, month: 1, day: 1, hour: 5, minute: 30 });
  });

  it("儒略日", () => {
    expect(utcToJulianDay(Date.UTC(2000, 0, 1, 12))).toBe(2451545);
  });

  it("拒絕不合法的輸入", () => {
    expect(() => parseLocalDateTime("1990-02-30T08:00")).toThrow();
    expect(() => parseLocalDateTime("1990-13-01T08:00")).toThrow();
    expect(() => parseLocalDateTime("not a date")).toThrow();
  });
});

describe("出生時間：不套用日光節約時間", () => {
  const at = (text: string, tzId: string, ignoreDst: boolean) =>
    birthZonedToUtc(parseLocalDateTime(text), tzId, ignoreDst);

  it("標準時間時差：北半球取冬季、南半球取年中", () => {
    expect(standardOffsetMinutes(1975, "Asia/Taipei")).toBe(480);
    expect(standardOffsetMinutes(2021, "America/New_York")).toBe(-300);
    expect(standardOffsetMinutes(2021, "Australia/Sydney")).toBe(600);
    expect(standardOffsetMinutes(2000, "Asia/Kolkata")).toBe(330);
  });

  it("自動套用時回報當時是否實施日光節約時間，結果與 zonedToUtc 相同", () => {
    const summer = at("1975-07-01T12:00", "Asia/Taipei", false);
    expect(summer).toMatchObject({ offsetMinutes: 540, status: "ok", dst: true, dstIgnored: false });
    expect(iso(summer.utc)).toBe("1975-07-01T03:00:00.000Z");
    const winter = at("1975-12-01T12:00", "Asia/Taipei", false);
    expect(winter).toMatchObject({ offsetMinutes: 480, dst: false, dstIgnored: false });
  });

  it("臺北 1975 年夏季：不套用時以 UTC+8 換算，時刻晚一小時", () => {
    const r = at("1975-07-01T12:00", "Asia/Taipei", true);
    expect(r).toMatchObject({ offsetMinutes: 480, status: "ok", dst: true, dstIgnored: true });
    expect(iso(r.utc)).toBe("1975-07-01T04:00:00.000Z");
  });

  it("當時沒有日光節約時間，勾選沒有作用", () => {
    const winter = at("1975-12-01T12:00", "Asia/Taipei", true);
    expect(winter).toMatchObject({ offsetMinutes: 480, dst: false, dstIgnored: false });
    expect(iso(winter.utc)).toBe("1975-12-01T04:00:00.000Z");
    const never = at("1990-05-15T08:30", "Asia/Taipei", true);
    expect(never.dstIgnored).toBe(false);
    expect(iso(never.utc)).toBe("1990-05-15T00:30:00.000Z");
  });

  it("南半球：一月是日光節約時間", () => {
    const auto = at("2021-01-15T12:00", "Australia/Sydney", false);
    expect(auto).toMatchObject({ offsetMinutes: 660, dst: true });
    const off = at("2021-01-15T12:00", "Australia/Sydney", true);
    expect(off).toMatchObject({ offsetMinutes: 600, dstIgnored: true });
    expect(iso(off.utc)).toBe("2021-01-15T02:00:00.000Z");
  });

  it("被跳過或重複的那一小時，在標準時間裡可以明確換算", () => {
    const skipped = at("2021-03-14T02:30", "America/New_York", true);
    expect(skipped).toMatchObject({ offsetMinutes: -300, status: "ok", dstIgnored: true });
    expect(iso(skipped.utc)).toBe("2021-03-14T07:30:00.000Z");
    const repeated = at("2021-11-07T01:30", "America/New_York", true);
    expect(repeated).toMatchObject({ offsetMinutes: -300, status: "ok", dstIgnored: true });
    expect(iso(repeated.utc)).toBe("2021-11-07T06:30:00.000Z");
  });
});
