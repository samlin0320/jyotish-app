// SPDX-License-Identifier: AGPL-3.0-only
// 次限日返的測試。最強的一條是 0 歲的退化情形：次限太陽等於本命太陽，
// 所以次限日返就是一般的太陽返照，也就是出生時刻本身。出生資料都是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import { DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import { TROPICAL_YEAR_DAYS } from "@/western/kinds/progressed";
import { progressedSolarReturn, progressedSunLongitude } from "./progressedReturn";

let eph: WesternEphemeris;

beforeAll(async () => {
  eph = await createSwissWesternEphemeris();
}, 60_000);

/** 虛構的出生資料 */
const FICTIONAL: BirthInput = {
  localDateTime: "1991-07-18T09:25",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 24.1477,
  longitude: 120.6736,
};

const DAY_MS = 86_400_000;
const natalOf = () => computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
const sunOf = (chart: ReturnType<typeof computeWesternChart>) =>
  chart.points.find((p) => p.id === "sun")!.longitude;

describe("次限太陽", () => {
  it("出生當下的次限太陽就是本命太陽", () => {
    const natal = natalOf();
    expect(progressedSunLongitude(eph, natal, natal.meta.utc)).toBeCloseTo(sunOf(natal), 9);
  });

  it("每過一個回歸年，次限太陽大約前進一度", () => {
    const natal = natalOf();
    const sun = sunOf(natal);
    for (const years of [1, 5, 20]) {
      const target = natal.meta.utc + years * TROPICAL_YEAR_DAYS * DAY_MS;
      const arc = ((progressedSunLongitude(eph, natal, target) - sun) % 360 + 360) % 360;
      // 太陽的日行在 0.953–1.019 度之間，所以 years 年後落在這個區間裡
      expect(arc).toBeGreaterThan(years * 0.95);
      expect(arc).toBeLessThan(years * 1.02);
    }
  });
});

describe("次限日返", () => {
  it("0 歲的次限日返就是出生時刻", () => {
    const natal = natalOf();
    const result = progressedSolarReturn(eph, { natal, targetUtc: natal.meta.utc });
    expect(result.moment.converged).toBe(true);
    expect(result.progressedSunLongitude).toBeCloseTo(result.natalSunLongitude, 9);
    // 次限日返與一般太陽返照在這一刻完全重合，都落在出生時刻
    expect(result.offsetDays).toBeCloseTo(0, 6);
    expect(result.moment.julianDay).toBeCloseTo(natal.meta.julianDay, 6);
  });

  it("次限日返一定晚於同年的一般太陽返照", () => {
    const natal = natalOf();
    for (const years of [1, 10, 30, 55]) {
      const target = natal.meta.utc + years * TROPICAL_YEAR_DAYS * DAY_MS;
      const result = progressedSolarReturn(eph, { natal, targetUtc: target });
      expect(result.moment.converged).toBe(true);
      expect(result.ordinary.converged).toBe(true);
      expect(result.offsetDays).toBeGreaterThan(0);
    }
  });

  // 次限太陽每年前進約 1°，而行運太陽每日約走 1°，所以落後的天數約等於年紀。
  it("落後的天數大約等於年紀", () => {
    const natal = natalOf();
    for (const years of [10, 30, 55]) {
      const target = natal.meta.utc + years * TROPICAL_YEAR_DAYS * DAY_MS;
      const result = progressedSolarReturn(eph, { natal, targetUtc: target });
      expect(result.offsetDays).toBeGreaterThan(years * 0.9);
      expect(result.offsetDays).toBeLessThan(years * 1.1);
    }
  });

  it("返照時刻的太陽確實落在次限太陽的度數上", () => {
    const natal = natalOf();
    const target = natal.meta.utc + 25 * TROPICAL_YEAR_DAYS * DAY_MS;
    const result = progressedSolarReturn(eph, { natal, targetUtc: target });
    const atReturn = eph.body(result.moment.julianDay, "sun").longitude;
    expect(atReturn).toBeCloseTo(result.progressedSunLongitude, 5);
    expect(Math.abs(result.moment.residualArcseconds)).toBeLessThan(1);
  });

  it("取的是包含目標時刻那一年的返照", () => {
    const natal = natalOf();
    for (const years of [3, 18, 44]) {
      const target = natal.meta.utc + years * TROPICAL_YEAR_DAYS * DAY_MS;
      const result = progressedSolarReturn(eph, { natal, targetUtc: target });
      const targetJd = natal.meta.julianDay + (target - natal.meta.utc) / DAY_MS;
      // 當年的一般太陽返照就在目標時刻的前一年之內
      expect(result.ordinary.julianDay).toBeLessThanOrEqual(targetJd + 1);
      expect(result.ordinary.julianDay).toBeGreaterThan(targetJd - TROPICAL_YEAR_DAYS - 1);
      // 次限日返就在它之後，差距等於推運弧換算的天數
      expect(result.moment.julianDay - result.ordinary.julianDay).toBeCloseTo(result.offsetDays, 9);
      expect(result.offsetDays).toBeLessThan(TROPICAL_YEAR_DAYS);
    }
  });

  it("推運日數就是經過的回歸年數", () => {
    const natal = natalOf();
    const target = natal.meta.utc + 12 * TROPICAL_YEAR_DAYS * DAY_MS;
    const result = progressedSolarReturn(eph, { natal, targetUtc: target });
    expect(result.progressionDays).toBeCloseTo(12, 9);
  });
});
