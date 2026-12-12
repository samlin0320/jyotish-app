// SPDX-License-Identifier: AGPL-3.0-only
// 整合測試：實際載入 Swiss Ephemeris。兩筆出生資料都是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "./chart";
import type { Ephemeris } from "./ephemeris";
import { computeMoment } from "./moment";
import { compositeChart, davisonChart, midpointLongitude } from "./relationship";
import { createSwissEphemeris } from "./swissEphemeris";
import type { BirthInput } from "./types";
import { angularDistance } from "./zodiac";

let eph: Ephemeris;
const SETTINGS = { ayanamsa: "lahiri", node: "true" } as const;

const A: BirthInput = {
  localDateTime: "1990-06-01T06:10",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 25.0375,
  longitude: 121.5637,
};
const B: BirthInput = {
  localDateTime: "1992-11-23T21:40",
  timePrecision: "exact",
  tzId: "Asia/Tokyo",
  latitude: 35.6762,
  longitude: 139.6503,
};

beforeAll(async () => {
  eph = await createSwissEphemeris();
});

describe("midpointLongitude", () => {
  it("取較短那一段弧的中點", () => {
    expect(midpointLongitude(10, 50)).toBeCloseTo(30, 9);
    expect(midpointLongitude(50, 10)).toBeCloseTo(30, 9);
    // 350° 與 20° 之間較短的弧跨過 0°
    expect(midpointLongitude(350, 20)).toBeCloseTo(5, 9);
    expect(midpointLongitude(20, 350)).toBeCloseTo(5, 9);
    // 相差超過 180° 時，中點在另一側
    expect(midpointLongitude(317, 132)).toBeCloseTo(44.5, 9);
  });
});

describe("compositeChart", () => {
  it("每顆星到兩人位置的距離相等，且不超過 90°", () => {
    const a = computeChart(A, SETTINGS, eph);
    const b = computeChart(B, SETTINGS, eph);
    const c = compositeChart(a, b);
    for (const g of c.grahas) {
      if (g.id === "ketu") continue;
      const ga = a.grahas.find((x) => x.id === g.id)!;
      const gb = b.grahas.find((x) => x.id === g.id)!;
      const da = angularDistance(g.longitude, ga.longitude);
      const db = angularDistance(g.longitude, gb.longitude);
      expect(da).toBeCloseTo(db, 9);
      expect(da).toBeLessThanOrEqual(90);
    }
    expect(angularDistance(c.lagna!.longitude, a.lagna!.longitude)).toBeCloseTo(
      angularDistance(c.lagna!.longitude, b.lagna!.longitude),
      9,
    );
  });

  it("計都在羅睺正對面；同一個人和自己的組合盤就是本命盤", () => {
    const a = computeChart(A, SETTINGS, eph);
    const b = computeChart(B, SETTINGS, eph);
    const c = compositeChart(a, b);
    const rahu = c.grahas.find((g) => g.id === "rahu")!;
    const ketu = c.grahas.find((g) => g.id === "ketu")!;
    expect(angularDistance(rahu.longitude, ketu.longitude)).toBeCloseTo(180, 9);

    const self = compositeChart(a, a);
    for (const g of a.grahas) {
      expect(self.grahas.find((x) => x.id === g.id)!.longitude).toBeCloseTo(g.longitude, 9);
    }
    expect(self.lagna!.longitude).toBeCloseTo(a.lagna!.longitude, 9);
  });

  it("任一方出生時間不明時沒有上升", () => {
    const a = computeChart(A, SETTINGS, eph);
    const b = computeChart({ ...B, timePrecision: "unknown" }, SETTINGS, eph);
    expect(compositeChart(a, b).lagna).toBeNull();
  });
});

describe("davisonChart", () => {
  it("時刻與地點各取中點，結果等於在那一刻、那個地點起的盤", () => {
    const a = computeChart(A, SETTINGS, eph);
    const b = computeChart(B, SETTINGS, eph);
    const d = davisonChart(
      { utc: a.meta.utc, latitude: A.latitude, longitude: A.longitude, timeKnown: true },
      { utc: b.meta.utc, latitude: B.latitude, longitude: B.longitude, timeKnown: true },
      SETTINGS,
      eph,
    );
    expect(d.utc).toBe((a.meta.utc + b.meta.utc) / 2);
    expect(d.latitude).toBeCloseTo((A.latitude + B.latitude) / 2, 9);
    expect(d.longitude).toBeCloseTo((A.longitude + B.longitude) / 2, 9);
    const direct = computeMoment(d.utc!, d.latitude!, d.longitude!, SETTINGS, eph);
    expect(d.lagna!.longitude).toBeCloseTo(direct.lagna.longitude, 9);
    expect(d.grahas.map((g) => g.longitude)).toEqual(direct.grahas.map((g) => g.longitude));
  });

  it("經度跨過 180° 時取較短那一側的中點；時間不明時沒有上升", () => {
    const d = davisonChart(
      { utc: Date.UTC(1990, 0, 1), latitude: 10, longitude: 170, timeKnown: true },
      { utc: Date.UTC(1992, 0, 1), latitude: 20, longitude: -170, timeKnown: false },
      SETTINGS,
      eph,
    );
    expect(Math.abs(d.longitude!)).toBeCloseTo(180, 9);
    expect(d.lagna).toBeNull();
  });
});
