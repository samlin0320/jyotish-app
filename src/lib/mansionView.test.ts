// SPDX-License-Identifier: AGPL-3.0-only
// 測試用的是虛構的出生資料。
import { describe, expect, it } from "vitest";
import { MANSION_METHODS, SOLAR_TIME_MODES } from "@/core/jyotish/mansion";
import {
  MANSION_METHOD_LABEL,
  MANSION_METHOD_NOTE,
  SOLAR_TIME_LABEL,
  clockText,
  dayMansionName,
  lunarDateText,
  mansionBirthOf,
  mansionName,
  weekdayPlanetName,
} from "./mansionView";

describe("顯示文字", () => {
  it("農曆月日", () => {
    expect(lunarDateText({ month: 1, day: 26, leap: false })).toBe("農曆正月廿六");
    expect(lunarDateText({ month: 4, day: 1, leap: true })).toBe("農曆閏四月初一");
    expect(lunarDateText({ month: 8, day: 10, leap: false })).toBe("農曆八月初十");
    expect(lunarDateText({ month: 11, day: 15, leap: false })).toBe("農曆十一月十五");
    expect(lunarDateText({ month: 12, day: 20, leap: false })).toBe("農曆十二月二十");
    expect(lunarDateText({ month: 12, day: 30, leap: false })).toBe("農曆十二月三十");
  });

  it("時刻與名稱", () => {
    expect(clockText(0)).toBe("00:00");
    expect(clockText(16 * 60 + 24)).toBe("16:24");
    expect(mansionName(0)).toBe("婁宿");
    expect(dayMansionName(8)).toBe("牛宿");
    expect(weekdayPlanetName(3)).toBe("水曜");
  });

  it("每種算法與時間制都有名稱", () => {
    for (const m of MANSION_METHODS) {
      expect(MANSION_METHOD_LABEL[m]).toBeTruthy();
      expect(MANSION_METHOD_NOTE[m]).toBeTruthy();
    }
    for (const m of SOLAR_TIME_MODES) expect(SOLAR_TIME_LABEL[m]).toBeTruthy();
  });
});

describe("mansionBirthOf", () => {
  const birth = { localDateTime: "2001-05-10T14:00", timePrecision: "exact" as const, tzId: "Asia/Taipei", latitude: 25, longitude: 121.5 };

  it("當地時間換成儒略日與時差", () => {
    const b = mansionBirthOf(birth);
    expect(b.utcOffsetMinutes).toBe(480);
    // 2001-05-10 06:00 UTC
    expect(b.julianDay).toBeCloseTo(2452039.75, 6);
    expect(b.latitude).toBe(25);
    expect(b.longitude).toBe(121.5);
  });

  it("出生時間不明：以當地正午計算", () => {
    const b = mansionBirthOf({ ...birth, localDateTime: "2001-05-10T00:00", timePrecision: "unknown" });
    expect(b.julianDay).toBeCloseTo(2452039.75 - 2 / 24, 6);
  });
});
