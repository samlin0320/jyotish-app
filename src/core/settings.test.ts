// SPDX-License-Identifier: AGPL-3.0-only
// 可選設定的整合測試：歲差、Dasha 年天數。出生資料是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "./chart";
import type { Ephemeris } from "./ephemeris";
import { createSwissEphemeris } from "./swissEphemeris";
import { AYANAMSA_IDS, type BirthInput } from "./types";
import { norm360 } from "./zodiac";

let eph: Ephemeris;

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

/** 帶正負號的角度差，-180 到 180 */
const signedDiff = (a: number, b: number) => ((norm360(a - b) + 180) % 360) - 180;

describe("歲差可以選", () => {
  it("每一種歲差都算得出來，數值落在合理範圍", () => {
    for (const ayanamsa of AYANAMSA_IDS) {
      const chart = computeChart(BIRTH, { ayanamsa, node: "true", ...(ayanamsa === "custom" ? { customAyanamsa: 24 } : {}) }, eph);
      expect(chart.meta.ayanamsa).toBe(ayanamsa);
      expect(chart.meta.ayanamsaValue).toBeGreaterThan(18);
      if (ayanamsa === "custom") expect(chart.meta.ayanamsaValue).toBeCloseTo(24, 6);
      // 各家歲差在 1990 年大約落在 19° 到 28.5° 之間
      expect(chart.meta.ayanamsaValue).toBeLessThan(30);
      expect(Math.abs(chart.meta.ayanamsaApplied - chart.meta.ayanamsaValue)).toBeLessThan(0.05);
    }
  });

  it("換歲差時，上升與每顆星平移同樣的量，方向與歲差的差相反", () => {
    const lahiri = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true" }, eph);
    for (const ayanamsa of ["krishnamurti", "raman", "faganBradley", "trueCitra"] as const) {
      const other = computeChart(BIRTH, { ayanamsa, node: "true" }, eph);
      const shift = other.meta.ayanamsaApplied - lahiri.meta.ayanamsaApplied;
      expect(signedDiff(lahiri.lagna!.longitude, other.lagna!.longitude)).toBeCloseTo(shift, 4);
      for (const g of lahiri.grahas) {
        const o = other.grahas.find((x) => x.id === g.id)!;
        expect(signedDiff(g.longitude, o.longitude)).toBeCloseTo(shift, 4);
      }
    }
  });

  it("Krishnamurti 歲差比 Lahiri 小約 5′48″，Raman 小約 1°27′", () => {
    const lahiri = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true" }, eph).meta.ayanamsaValue;
    const kp = computeChart(BIRTH, { ayanamsa: "krishnamurti", node: "true" }, eph).meta.ayanamsaValue;
    const raman = computeChart(BIRTH, { ayanamsa: "raman", node: "true" }, eph).meta.ayanamsaValue;
    expect((lahiri - kp) * 60).toBeCloseTo(5.8, 0);
    expect(lahiri - raman).toBeCloseTo(1.45, 1);
  });
});

describe("Dasha 的年天數可以選", () => {
  it("預設是 365.25 天；改成 360 天時每段大運等比例縮短", () => {
    const base = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true" }, eph);
    const short = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true", dashaYearDays: 360 }, eph);
    expect(base.meta.dashaYearDays).toBe(365.25);
    expect(short.meta.dashaYearDays).toBe(360);
    base.dasha.periods.forEach((p, i) => {
      const q = short.dasha.periods[i];
      expect(q.lord).toBe(p.lord);
      expect((q.end - q.start) / (p.end - p.start)).toBeCloseTo(360 / 365.25, 9);
    });
    // 九段合計 120 年
    const total = short.dasha.periods.reduce((sum, p) => sum + (p.end - p.start), 0);
    expect(total / 86_400_000).toBeCloseTo(120 * 360, 3);
  });
});
