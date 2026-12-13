// SPDX-License-Identifier: AGPL-3.0-only
// 推運盤（次限、三限）與日弧盤的測試。出生資料都是虛構的。
// 基準值是可以獨立查證的事實：回歸年與恆星月的日數、球面三角的上升點公式、
// 「旋轉不改變夾角」，不是從其他占星軟體抄來的數字。
import { beforeAll, describe, expect, it } from "vitest";
import { norm360 } from "@/core/zodiac";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import { DEFAULT_ORBS, DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import type { PointId, WesternChart } from "../types";
import {
  EARTH_ROTATION_PER_DAY,
  NAIBOD_RATE,
  SIDEREAL_MONTH_DAYS,
  TROPICAL_YEAR_DAYS,
  computeProgressedChart,
  naibodAngleJulianDay,
  progressedDays,
  progressedSourceJulianDay,
} from "./progressed";
import { computeSolarArcChart, solarArcDegrees } from "./solarArc";

const DAY_MS = 86_400_000;

/** 虛構的出生資料：1972-04-02 03:20，台中 */
const BIRTH: BirthInput = {
  localDateTime: "1972-04-02T03:20",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 24.1477,
  longitude: 120.6736,
};

let west: WesternEphemeris;
let natal: WesternChart;

beforeAll(async () => {
  west = await createSwissWesternEphemeris();
  natal = computeWesternChart(BIRTH, DEFAULT_WESTERN_SETTINGS, west);
});

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** 黃經換成赤經（黃緯 0 的點） */
function rightAscension(longitude: number, obliquity: number): number {
  return norm360(deg(Math.atan2(Math.sin(rad(longitude)) * Math.cos(rad(obliquity)), Math.cos(rad(longitude)))));
}

/** 由赤經天頂與地理緯度算上升點（標準球面三角公式），用來獨立驗算星曆的宮位 */
function ascendantFromRamc(ramc: number, latitude: number, obliquity: number): number {
  const y = Math.cos(rad(ramc));
  const x = -(Math.sin(rad(ramc)) * Math.cos(rad(obliquity)) + Math.tan(rad(latitude)) * Math.sin(rad(obliquity)));
  return norm360(deg(Math.atan2(y, x)));
}

const progressedOptions = (targetUtc: number, progression: "secondary" | "tertiary") => ({
  natal,
  latitude: BIRTH.latitude,
  longitude: BIRTH.longitude,
  targetUtc,
  progression,
  settings: DEFAULT_WESTERN_SETTINGS,
  orbs: DEFAULT_ORBS,
});

describe("progressedDays", () => {
  it("經過一個回歸年，次限盤剛好推一日", () => {
    expect(progressedDays(natal.meta.utc, natal.meta.utc + TROPICAL_YEAR_DAYS * DAY_MS, "secondary")).toBeCloseTo(1, 12);
  });

  it("經過一個恆星月，三限盤剛好推一日", () => {
    expect(progressedDays(natal.meta.utc, natal.meta.utc + SIDEREAL_MONTH_DAYS * DAY_MS, "tertiary")).toBeCloseTo(
      1,
      12,
    );
  });

  it("三限盤推得比次限盤快，倍率就是回歸年除以恆星月", () => {
    const target = natal.meta.utc + 1000 * DAY_MS;
    const secondary = progressedDays(natal.meta.utc, target, "secondary");
    const tertiary = progressedDays(natal.meta.utc, target, "tertiary");
    expect(tertiary / secondary).toBeCloseTo(TROPICAL_YEAR_DAYS / SIDEREAL_MONTH_DAYS, 10);
    expect(tertiary / secondary).toBeGreaterThan(13);
  });

  it("出生之前是負的日數", () => {
    expect(progressedDays(natal.meta.utc, natal.meta.utc - TROPICAL_YEAR_DAYS * DAY_MS, "secondary")).toBeCloseTo(-1, 12);
  });
});

describe("naibodAngleJulianDay", () => {
  it("推運日數為 0 時就是出生的儒略日", () => {
    expect(naibodAngleJulianDay(2_440_000.5, 0)).toBe(2_440_000.5);
  });

  it("赤經天頂每一個推運日前進 Naibod 日率 0.985647 度", () => {
    const obliquity = natal.meta.obliquity;
    const natalRamc = rightAscension(natal.houses!.mc, obliquity);
    for (const days of [1, 10, 26.785, 358.074]) {
      const jd = naibodAngleJulianDay(natal.meta.julianDay, days);
      const mc = west.houses(jd, BIRTH.latitude, BIRTH.longitude, "placidus").mc;
      const moved = norm360(rightAscension(mc, obliquity) - natalRamc);
      expect(moved).toBeCloseTo(norm360(days * NAIBOD_RATE), 2);
    }
  });

  it("Naibod 日率就是一日之中恆星時超前太陽時的角度", () => {
    expect(NAIBOD_RATE).toBeCloseTo(EARTH_ROTATION_PER_DAY - 360, 12);
    // 也等於太陽的平均日行度 360 ÷ 365.2422
    expect(NAIBOD_RATE).toBeCloseTo(360 / TROPICAL_YEAR_DAYS, 5);
  });
});

describe("computeProgressedChart", () => {
  const target = Date.UTC(2010, 5, 1, 0, 0);

  it("星體位置就是推運儒略日那一刻的位置", () => {
    const result = computeProgressedChart(progressedOptions(target, "tertiary"), west);
    const jd = progressedSourceJulianDay(natal.meta.julianDay, result.days);
    expect(result.sourceJulianDay).toBeCloseTo(jd, 10);
    for (const id of ["sun", "moon", "mercury", "mars", "pluto"] as PointId[]) {
      const expected = west.body(jd, id as "sun").longitude;
      expect(result.chart.points.find((p) => p.id === id)!.longitude).toBeCloseTo(norm360(expected), 9);
    }
  });

  it("上升與天頂是出生地緯度下的一組真實軸點（用球面三角獨立驗算）", () => {
    for (const progression of ["secondary", "tertiary"] as const) {
      const result = computeProgressedChart(progressedOptions(target, progression), west);
      const houses = result.chart.houses!;
      const obliquity = west.obliquity(result.angleJulianDay);
      const ramc = rightAscension(houses.mc, obliquity);
      expect(ascendantFromRamc(ramc, BIRTH.latitude, obliquity)).toBeCloseTo(houses.ascendant, 2);
    }
  });

  it("軸點用的是 Naibod 推運，不是推運時刻直接起盤", () => {
    const result = computeProgressedChart(progressedOptions(target, "tertiary"), west);
    const direct = west.houses(result.sourceJulianDay, BIRTH.latitude, BIRTH.longitude, "placidus");
    const gap = Math.abs(norm360(result.chart.houses!.ascendant - direct.ascendant + 180) - 180);
    expect(gap).toBeGreaterThan(1);
    expect(result.angleJulianDay).not.toBeCloseTo(result.sourceJulianDay, 3);
  });

  it("推運日數相同時，次限盤與三限盤算出完全相同的一張盤", () => {
    const days = 12.5;
    const secondary = computeProgressedChart(
      progressedOptions(natal.meta.utc + days * TROPICAL_YEAR_DAYS * DAY_MS, "secondary"),
      west,
    );
    const tertiary = computeProgressedChart(
      progressedOptions(natal.meta.utc + days * SIDEREAL_MONTH_DAYS * DAY_MS, "tertiary"),
      west,
    );
    expect(secondary.days).toBeCloseTo(days, 9);
    expect(tertiary.days).toBeCloseTo(days, 9);
    for (const p of secondary.chart.points) {
      expect(tertiary.chart.points.find((x) => x.id === p.id)!.longitude).toBeCloseTo(p.longitude, 7);
    }
  });

  it("出生那一刻的推運盤就是本命盤", () => {
    const result = computeProgressedChart(progressedOptions(natal.meta.utc, "secondary"), west);
    expect(result.days).toBeCloseTo(0, 12);
    for (const p of natal.points) {
      expect(result.chart.points.find((x) => x.id === p.id)!.longitude).toBeCloseTo(p.longitude, 7);
    }
    expect(result.chart.houses!.ascendant).toBeCloseTo(natal.houses!.ascendant, 7);
  });

  it("下降與天底是上升與天頂的正對面", () => {
    const result = computeProgressedChart(progressedOptions(target, "tertiary"), west);
    const at = (id: PointId) => result.chart.points.find((p) => p.id === id)!.longitude;
    expect(norm360(at("dsc") - at("asc"))).toBeCloseTo(180, 8);
    expect(norm360(at("ic") - at("mc"))).toBeCloseTo(180, 8);
  });
});

describe("computeSolarArcChart", () => {
  const target = Date.UTC(2010, 5, 1, 0, 0);

  it("太陽弧就是次限推運太陽減本命太陽", () => {
    const result = computeSolarArcChart({ natal, targetUtc: target, settings: DEFAULT_WESTERN_SETTINGS, orbs: DEFAULT_ORBS }, west)!;
    const progressed = computeProgressedChart(progressedOptions(target, "secondary"), west);
    const natalSun = natal.points.find((p) => p.id === "sun")!.longitude;
    const progressedSun = progressed.chart.points.find((p) => p.id === "sun")!.longitude;
    expect(result.arc).toBeCloseTo(solarArcDegrees(natalSun, progressedSun), 7);
    // 大約每年一度：38 年約 37 到 39 度
    expect(result.arc).toBeGreaterThan(36);
    expect(result.arc).toBeLessThan(40);
  });

  it("日弧盤的太陽等於次限推運的太陽", () => {
    const result = computeSolarArcChart({ natal, targetUtc: target, settings: DEFAULT_WESTERN_SETTINGS, orbs: DEFAULT_ORBS }, west)!;
    const progressed = computeProgressedChart(progressedOptions(target, "secondary"), west);
    expect(result.chart.points.find((p) => p.id === "sun")!.longitude).toBeCloseTo(
      progressed.chart.points.find((p) => p.id === "sun")!.longitude,
      7,
    );
  });

  it("每一點都平移同一個角度，宮頭沿用本命盤", () => {
    const result = computeSolarArcChart({ natal, targetUtc: target, settings: DEFAULT_WESTERN_SETTINGS, orbs: DEFAULT_ORBS }, west)!;
    for (const p of natal.points) {
      const moved = result.chart.points.find((x) => x.id === p.id)!;
      expect(moved.longitude).toBeCloseTo(norm360(p.longitude + result.arc), 9);
    }
    expect(result.chart.houses!.cusps.map((c) => c.longitude)).toEqual(natal.houses!.cusps.map((c) => c.longitude));
  });

  it("出生那一刻的太陽弧是零", () => {
    const result = computeSolarArcChart(
      { natal, targetUtc: natal.meta.utc, settings: DEFAULT_WESTERN_SETTINGS, orbs: DEFAULT_ORBS },
      west,
    )!;
    expect(result.arc).toBeCloseTo(0, 7);
  });
});
