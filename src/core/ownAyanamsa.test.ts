// SPDX-License-Identifier: AGPL-3.0-only
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "./chart";
import type { Ephemeris } from "./ephemeris";
import {
  CUSTOM_AYANAMSA_MAX,
  CUSTOM_AYANAMSA_MIN,
  DEFAULT_CUSTOM_AYANAMSA,
  customAyanamsaValue,
  ownAyanamsa,
  sssAyanamsa,
  validCustomAyanamsa,
} from "./ownAyanamsa";
import { createSwissEphemeris } from "./swissEphemeris";
import type { BirthInput } from "./types";
import { norm360 } from "./zodiac";

const dms = (d: number, m: number, s: number) => d + m / 60 + s / 3600;
const ARCSEC = 1 / 3600;
/** 帶正負號的角度差，-180 到 180 */
const signedDiff = (a: number, b: number) => ((norm360(a - b) + 180) % 360) - 180;

// 虛構的出生資料
const BIRTH: BirthInput = {
  localDateTime: "1988-11-05T07:40",
  timePrecision: "exact",
  tzId: "Asia/Kolkata",
  latitude: 18.52,
  longitude: 73.86,
};

let eph: Ephemeris;
beforeAll(async () => {
  eph = await createSwissEphemeris();
});

describe("SSS 歲差", () => {
  it("在歸納用的兩個時刻吻合到 0.005 角秒以內", () => {
    // 2000-03-01 08:30 UT 與 2026-12-13 12:58 UT
    expect(Math.abs(sssAyanamsa(2451604.5 + 8.5 / 24) - dms(22, 30, 47.314))).toBeLessThan(0.005 * ARCSEC);
    expect(Math.abs(sssAyanamsa(2461387.5 + (12 + 58 / 60) / 24) - dms(22, 54, 53.664))).toBeLessThan(0.005 * ARCSEC);
  });

  it("每個 Surya Siddhanta 年增加 54 角秒", () => {
    const jd = 2440000;
    expect((sssAyanamsa(jd + 365.258756) - sssAyanamsa(jd)) * 3600).toBeCloseTo(54, 6);
    expect(ownAyanamsa("sss", jd)!.ratePerDay * 3600 * 365.258756).toBeCloseTo(54, 6);
  });

  it("上升與每顆星相對 Lahiri 平移同樣的量", () => {
    const lahiri = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true" }, eph);
    const sss = computeChart(BIRTH, { ayanamsa: "sss", node: "true" }, eph);
    expect(sss.meta.ayanamsaApplied).toBeCloseTo(sssAyanamsa(sss.meta.julianDay), 12);
    expect(sss.meta.ayanamsaValue).toBe(sss.meta.ayanamsaApplied);
    const shift = sss.meta.ayanamsaApplied - lahiri.meta.ayanamsaApplied;
    expect(signedDiff(lahiri.lagna!.longitude, sss.lagna!.longitude)).toBeCloseTo(shift, 4);
    for (const g of lahiri.grahas) {
      const other = sss.grahas.find((x) => x.id === g.id)!;
      expect(signedDiff(g.longitude, other.longitude)).toBeCloseTo(shift, 4);
      expect(other.retrograde).toBe(g.retrograde);
    }
    for (const o of lahiri.outer) {
      const other = sss.outer.find((x) => x.id === o.id)!;
      expect(signedDiff(o.longitude, other.longitude)).toBeCloseTo(shift, 4);
    }
  });

  it("回歸黃道時不扣歲差", () => {
    const chart = computeChart(BIRTH, { ayanamsa: "sss", node: "true", zodiac: "tropical" }, eph);
    expect(chart.meta.ayanamsaApplied).toBe(0);
  });
});

describe("自訂歲差", () => {
  it("平均歲差是輸入的度數，實際扣掉的量再加上當時的章動", () => {
    const custom = computeChart(BIRTH, { ayanamsa: "custom", customAyanamsa: 23.5, node: "true" }, eph);
    const tropical = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true", zodiac: "tropical" }, eph);
    expect(custom.meta.customAyanamsa).toBe(23.5);
    expect(custom.meta.ayanamsaValue).toBeCloseTo(23.5, 6);
    // 黃經章動最大約 18 角秒
    const nutation = custom.meta.ayanamsaApplied - 23.5;
    expect(Math.abs(nutation)).toBeLessThan(20 * ARCSEC);
    expect(Math.abs(nutation)).toBeGreaterThan(0);
    for (const g of tropical.grahas) {
      const other = custom.grahas.find((x) => x.id === g.id)!;
      expect(signedDiff(g.longitude, other.longitude)).toBeCloseTo(custom.meta.ayanamsaApplied, 5);
    }
    expect(signedDiff(tropical.lagna!.longitude, custom.lagna!.longitude)).toBeCloseTo(custom.meta.ayanamsaApplied, 9);
  });

  it("換一個自訂度數，每顆星就平移同樣的量", () => {
    const a = computeChart(BIRTH, { ayanamsa: "custom", customAyanamsa: 20, node: "true" }, eph);
    const b = computeChart(BIRTH, { ayanamsa: "custom", customAyanamsa: 24.25, node: "true" }, eph);
    for (const g of a.grahas) {
      const other = b.grahas.find((x) => x.id === g.id)!;
      expect(signedDiff(g.longitude, other.longitude)).toBeCloseTo(4.25, 5);
    }
  });

  it("沒有輸入或數值不合法時用預設值", () => {
    expect(customAyanamsaValue(undefined)).toBe(DEFAULT_CUSTOM_AYANAMSA);
    expect(customAyanamsaValue(Number.NaN)).toBe(DEFAULT_CUSTOM_AYANAMSA);
    expect(customAyanamsaValue(999)).toBe(DEFAULT_CUSTOM_AYANAMSA);
    expect(customAyanamsaValue(22.25)).toBe(22.25);
    const fallback = computeChart(BIRTH, { ayanamsa: "custom", node: "true" }, eph);
    expect(fallback.meta.ayanamsaValue).toBeCloseTo(DEFAULT_CUSTOM_AYANAMSA, 6);
  });

  it("只接受範圍內的有限數字", () => {
    expect(validCustomAyanamsa(CUSTOM_AYANAMSA_MIN)).toBe(true);
    expect(validCustomAyanamsa(CUSTOM_AYANAMSA_MAX)).toBe(true);
    expect(validCustomAyanamsa(CUSTOM_AYANAMSA_MAX + 0.001)).toBe(false);
    expect(validCustomAyanamsa(CUSTOM_AYANAMSA_MIN - 0.001)).toBe(false);
    expect(validCustomAyanamsa("24")).toBe(false);
    expect(validCustomAyanamsa(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("交給星曆程式庫的歲差回傳 null", () => {
    expect(ownAyanamsa("lahiri", 2451545)).toBeNull();
    expect(ownAyanamsa("custom", 2451545)).toBeNull();
  });
});

describe("自訂歲差用在指定時刻的盤（行運、返照）", () => {
  it("沿用同一個自訂度數，不會退回預設值", async () => {
    const { computeMoment } = await import("./moment");
    const utc = Date.UTC(2031, 4, 9, 3, 15);
    const custom = computeMoment(utc, 18.52, 73.86, { ayanamsa: "custom", customAyanamsa: 22.5, node: "true" }, eph);
    const tropical = computeMoment(utc, 18.52, 73.86, { ayanamsa: "lahiri", node: "true", zodiac: "tropical" }, eph);
    // 輸入值加章動：和 22.5 相差不到 20 角秒，而且不是退回預設的 0
    const applied = signedDiff(tropical.lagna.longitude, custom.lagna.longitude);
    expect(Math.abs(applied - 22.5)).toBeLessThan(20 * ARCSEC);
    for (const g of tropical.grahas) {
      const other = custom.grahas.find((x) => x.id === g.id)!;
      expect(signedDiff(g.longitude, other.longitude)).toBeCloseTo(applied, 5);
    }
  });
});
