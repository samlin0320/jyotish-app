// SPDX-License-Identifier: AGPL-3.0-only
// 分盤與龍首盤的測試。出生資料都是虛構的。
// 基準值是可以獨立查證的事實：等分的幾何定義、旋轉保持夾角不變，
// 不是從其他占星軟體抄來的數字。
import { beforeAll, describe, expect, it } from "vitest";
import { norm360, rashiOf } from "@/core/zodiac";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import { DEFAULT_ORBS, DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import type { PointId, WesternChart } from "../types";
import {
  MAX_DIVISION_PARTS,
  MIN_DIVISION_PARTS,
  computeDivisionChart,
  divisionLongitude,
  sanitizeDivisionParts,
} from "./division";
import { computeDraconicChart, draconicLongitude, northNodeLongitude } from "./draconic";

/** 虛構的出生資料：1988-11-07 14:05，高雄 */
const BIRTH: BirthInput = {
  localDateTime: "1988-11-07T14:05",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 22.6273,
  longitude: 120.3014,
};

let west: WesternEphemeris;
let natal: WesternChart;

beforeAll(async () => {
  west = await createSwissWesternEphemeris();
  natal = computeWesternChart(BIRTH, DEFAULT_WESTERN_SETTINGS, west);
});

const longitudeOf = (chart: WesternChart, id: PointId): number => chart.points.find((p) => p.id === id)!.longitude;

describe("divisionLongitude", () => {
  it("N 等於 1 時不改變任何黃經", () => {
    for (const l of [0, 12.5, 89.999, 180, 271.3, 359.99]) {
      expect(divisionLongitude(l, 1)).toBeCloseTo(norm360(l), 10);
    }
  });

  it("星座起點落在原來的星座起點", () => {
    for (let sign = 0; sign < 12; sign++) {
      expect(divisionLongitude(sign * 30, 12)).toBeCloseTo(sign * 30, 10);
      expect(divisionLongitude(sign * 30, 13)).toBeCloseTo(sign * 30, 10);
    }
  });

  it("每 30/N 度就換一個星座，而且依序往下數", () => {
    // 12 分盤：每 2.5 度換一格。牡羊 0°、2.5°、5° 分別落在牡羊、金牛、雙子
    expect(rashiOf(divisionLongitude(0, 12))).toBe(0);
    expect(rashiOf(divisionLongitude(2.5, 12))).toBe(1);
    expect(rashiOf(divisionLongitude(5, 12))).toBe(2);
    // 13 分盤：每 30/13 ≈ 2.3077 度換一格
    const step = 30 / 13;
    expect(rashiOf(divisionLongitude(step * 0.5, 13))).toBe(0);
    expect(rashiOf(divisionLongitude(step * 1.5, 13))).toBe(1);
    expect(rashiOf(divisionLongitude(step * 2.5, 13))).toBe(2);
  });

  it("和印度分盤的『第幾格就往後數幾個星座』寫法等價", () => {
    for (const parts of [12, 13]) {
      for (let i = 0; i < 400; i++) {
        const l = (i * 359.37) % 360;
        const sign = Math.floor(l / 30);
        const inSign = l - sign * 30;
        const part = Math.floor((inSign * parts) / 30);
        const expectedSign = (sign + part) % 12;
        const remainder = inSign - (part * 30) / parts;
        const expected = expectedSign * 30 + remainder * parts;
        expect(divisionLongitude(l, parts)).toBeCloseTo(norm360(expected), 8);
      }
    }
  });

  it("星座內的度數放大 N 倍", () => {
    const a = divisionLongitude(10 + 1, 12);
    const b = divisionLongitude(10 + 1.1, 12);
    expect(norm360(b - a)).toBeCloseTo(1.2, 8); // 0.1 度 × 12
  });
});

describe("sanitizeDivisionParts", () => {
  it("壞值回 12，超出範圍會夾住", () => {
    expect(sanitizeDivisionParts(undefined)).toBe(12);
    expect(sanitizeDivisionParts("abc")).toBe(12);
    expect(sanitizeDivisionParts(Number.NaN)).toBe(12);
    expect(sanitizeDivisionParts(0)).toBe(MIN_DIVISION_PARTS);
    expect(sanitizeDivisionParts(999)).toBe(MAX_DIVISION_PARTS);
    expect(sanitizeDivisionParts("13")).toBe(13);
    expect(sanitizeDivisionParts(12.4)).toBe(12);
  });
});

describe("computeDivisionChart", () => {
  it("每一點都等於自己的 N 等分黃經", () => {
    const chart = computeDivisionChart(natal, 12, DEFAULT_ORBS);
    for (const p of natal.points) {
      const moved = chart.points.find((x) => x.id === p.id)!;
      expect(moved.longitude).toBeCloseTo(divisionLongitude(p.longitude, 12), 9);
    }
  });

  it("宮頭沿用本命盤，分盤的上升只是盤上的一個點", () => {
    const chart = computeDivisionChart(natal, 13, DEFAULT_ORBS);
    expect(chart.houses!.cusps.map((c) => c.longitude)).toEqual(natal.houses!.cusps.map((c) => c.longitude));
    expect(chart.houses!.ascendant).toBeCloseTo(natal.houses!.ascendant, 10);
    // 分盤的上升不一定落在第一宮
    const asc = chart.points.find((p) => p.id === "asc")!;
    expect(asc.longitude).toBeCloseTo(divisionLongitude(natal.houses!.ascendant, 13), 9);
  });

  it("N 等於 1 時整張盤和本命盤相同", () => {
    const chart = computeDivisionChart(natal, 1, DEFAULT_ORBS);
    for (const p of natal.points) {
      expect(chart.points.find((x) => x.id === p.id)!.longitude).toBeCloseTo(p.longitude, 9);
    }
  });

  it("速度乘以 N，逆行標記不變", () => {
    const chart = computeDivisionChart(natal, 12, DEFAULT_ORBS);
    for (const p of natal.points) {
      const moved = chart.points.find((x) => x.id === p.id)!;
      expect(moved.speed).toBeCloseTo(p.speed * 12, 9);
      expect(moved.retrograde).toBe(p.retrograde);
    }
  });
});

describe("computeDraconicChart", () => {
  it("北交點落在牡羊 0°", () => {
    const chart = computeDraconicChart(natal, DEFAULT_ORBS)!;
    expect(longitudeOf(chart, "northNode")).toBeCloseTo(0, 9);
    expect(longitudeOf(chart, "southNode")).toBeCloseTo(180, 9);
  });

  it("任何兩點之間的夾角都和本命盤相同（整張盤只是轉了一個角度）", () => {
    const chart = computeDraconicChart(natal, DEFAULT_ORBS)!;
    const ids: PointId[] = ["sun", "moon", "mars", "saturn", "asc", "mc", "fortune"];
    for (const a of ids) {
      for (const b of ids) {
        expect(norm360(longitudeOf(chart, a) - longitudeOf(chart, b))).toBeCloseTo(
          norm360(longitudeOf(natal, a) - longitudeOf(natal, b)),
          8,
        );
      }
    }
  });

  it("宮頭跟著一起轉，所以落宮與本命盤完全相同", () => {
    const chart = computeDraconicChart(natal, DEFAULT_ORBS)!;
    for (const p of natal.points) {
      expect(chart.points.find((x) => x.id === p.id)!.house).toBe(p.house);
    }
    expect(chart.houses!.ascendant).toBeCloseTo(
      draconicLongitude(natal.houses!.ascendant, northNodeLongitude(natal)!),
      9,
    );
  });

  it("相位和本命盤一樣多（旋轉不改變任何夾角）", () => {
    const chart = computeDraconicChart(natal, DEFAULT_ORBS)!;
    expect(chart.aspects.length).toBe(natal.aspects.length);
    for (const a of natal.aspects) {
      const same = chart.aspects.find((x) => x.a === a.a && x.b === a.b && x.type === a.type);
      expect(same).toBeDefined();
      expect(same!.orb).toBeCloseTo(a.orb, 8);
    }
  });
});
