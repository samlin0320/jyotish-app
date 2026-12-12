// SPDX-License-Identifier: AGPL-3.0-only
// 整合測試：實際載入 Swiss Ephemeris。出生資料是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "./chart";
import type { Ephemeris } from "./ephemeris";
import { computeMoment, findReturn, type MomentSettings } from "./moment";
import { createSwissEphemeris } from "./swissEphemeris";
import type { BirthInput } from "./types";
import { angularDistance } from "./zodiac";

let eph: Ephemeris;
const SETTINGS: MomentSettings = { ayanamsa: "lahiri", node: "true" };
const DAY = 86_400_000;

const BIRTH: BirthInput = {
  localDateTime: "1990-06-01T06:10",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 25.0375,
  longitude: 121.5637,
};

beforeAll(async () => {
  eph = await createSwissEphemeris();
});

describe("computeMoment", () => {
  it("用出生時刻與出生地算出來的上升與九曜，和本命盤相同", () => {
    const chart = computeChart(BIRTH, SETTINGS, eph);
    const moment = computeMoment(chart.meta.utc, BIRTH.latitude, BIRTH.longitude, SETTINGS, eph);
    expect(moment.lagna.longitude).toBeCloseTo(chart.lagna!.longitude, 9);
    for (const g of chart.grahas) {
      const m = moment.grahas.find((x) => x.id === g.id)!;
      expect(m.longitude).toBeCloseTo(g.longitude, 9);
      expect(m.rashi).toBe(g.rashi);
      expect(m.retrograde).toBe(g.retrograde);
    }
  });
});

describe("findReturn", () => {
  it("日返：太陽回到本命黃經，是指定時刻之前最近的一次", () => {
    const chart = computeChart(BIRTH, SETTINGS, eph);
    const sun = chart.grahas.find((g) => g.id === "sun")!.longitude;
    for (const before of [Date.UTC(2026, 11, 11), Date.UTC(2027, 4, 20), Date.UTC(2027, 6, 1), Date.UTC(2005, 0, 1)]) {
      const t = findReturn("sun", sun, before, SETTINGS, eph);
      expect(t).toBeLessThanOrEqual(before + 1000);
      expect(before - t).toBeLessThan(366.5 * DAY);
      const at = computeMoment(t, BIRTH.latitude, BIRTH.longitude, SETTINGS, eph);
      expect(angularDistance(at.grahas.find((g) => g.id === "sun")!.longitude, sun)).toBeLessThan(1e-5);
      // 日返落在每年生日前後兩天內
      const d = new Date(t);
      const birthday = Date.UTC(d.getUTCFullYear(), 5, 1);
      expect(Math.abs(t - birthday)).toBeLessThan(2.5 * DAY);
    }
  });

  it("月返：月亮回到本命黃經，是指定時刻之前最近的一次", () => {
    const chart = computeChart(BIRTH, SETTINGS, eph);
    const moon = chart.grahas.find((g) => g.id === "moon")!.longitude;
    for (let i = 0; i < 12; i++) {
      const before = Date.UTC(2026, 0, 3) + i * 9.7 * DAY;
      const t = findReturn("moon", moon, before, SETTINGS, eph);
      expect(t).toBeLessThanOrEqual(before + 1000);
      expect(before - t).toBeLessThan(28.6 * DAY);
      const at = computeMoment(t, BIRTH.latitude, BIRTH.longitude, SETTINGS, eph);
      expect(angularDistance(at.grahas.find((g) => g.id === "moon")!.longitude, moon)).toBeLessThan(1e-5);
    }
  });

  it("以回歸時刻本身當作指定時刻，回傳同一次", () => {
    const chart = computeChart(BIRTH, SETTINGS, eph);
    const sun = chart.grahas.find((g) => g.id === "sun")!.longitude;
    const first = findReturn("sun", sun, Date.UTC(2026, 11, 11), SETTINGS, eph);
    expect(Math.abs(findReturn("sun", sun, first, SETTINGS, eph) - first)).toBeLessThan(2000);
    // 出生時刻本身就是第零次日返
    expect(Math.abs(findReturn("sun", sun, chart.meta.utc, SETTINGS, eph) - chart.meta.utc)).toBeLessThan(2000);
  });
});
