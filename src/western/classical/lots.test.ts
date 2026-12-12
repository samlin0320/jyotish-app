// SPDX-License-Identifier: AGPL-3.0-only
// 阿拉伯點的測試：晝夜公式互換、福點與精神點對上升對稱、自訂公式。
import { describe, expect, it } from "vitest";
import { norm360 } from "@/core/zodiac";
import { fortuneLongitude } from "@/western/chart";
import { LOT_DEFINITIONS, computeCustomLot, computeLots, lotLongitude, type LotId, type LotPositions } from "./lots";

// 虛構的位置，刻意選會跨越 0 度的數字
const POS: LotPositions = {
  asc: 100,
  sun: 350,
  moon: 40,
  mercury: 5,
  venus: 330,
  mars: 200,
  jupiter: 60,
  saturn: 280,
};

function map(isDay: boolean): Record<string, number> {
  const out: Record<string, number> = {};
  for (const lot of computeLots(POS, isDay)) out[lot.id] = lot.longitude;
  return out;
}

describe("阿拉伯點", () => {
  it("七個點都算得出來，順序固定", () => {
    const lots = computeLots(POS, true);
    expect(lots.map((l) => l.id)).toEqual([
      "fortune",
      "spirit",
      "necessity",
      "eros",
      "courage",
      "victory",
      "nemesis",
    ]);
    expect(LOT_DEFINITIONS).toHaveLength(7);
  });

  it("日生盤的數值與手算相同", () => {
    expect(map(true)).toEqual({
      fortune: 150, // 100 + 40 − 350
      spirit: 50, // 100 + 350 − 40
      necessity: 245, // 100 + 150 − 5
      eros: 180, // 100 + 50 − 330
      courage: 50, // 100 + 150 − 200
      victory: 90, // 100 + 50 − 60
      nemesis: 330, // 100 + 150 − 280
    });
  });

  it("夜生盤把加項與減項互換", () => {
    expect(map(false)).toEqual({
      fortune: 50,
      spirit: 150,
      necessity: 55, // 100 + 5 − 50
      eros: 280, // 100 + 330 − 150
      courage: 250, // 100 + 200 − 50
      victory: 10, // 100 + 60 − 150
      nemesis: 330, // 100 + 280 − 50
    });
  });

  it("福點與精神點在晝夜之間互換位置", () => {
    const day = map(true);
    const night = map(false);
    expect(night.fortune).toBeCloseTo(day.spirit, 10);
    expect(night.spirit).toBeCloseTo(day.fortune, 10);
  });

  it("福點與精神點對上升點對稱（鏡像）", () => {
    for (const isDay of [true, false]) {
      const lots = map(isDay);
      expect(norm360(2 * POS.asc - lots.fortune)).toBeCloseTo(lots.spirit, 10);
    }
  });

  it("福點沿用 chart.ts 的 fortuneLongitude", () => {
    for (const isDay of [true, false]) {
      const lots = computeLots(POS, isDay);
      const fortune = lots.find((l) => l.id === "fortune");
      expect(fortune?.longitude).toBe(fortuneLongitude(POS.asc, POS.sun, POS.moon, isDay));
    }
  });

  it("公式記錄的加減項跟著晝夜改變", () => {
    const dayNecessity = computeLots(POS, true).find((l) => l.id === "necessity");
    expect([dayNecessity?.add, dayNecessity?.subtract]).toEqual(["fortune", "mercury"]);
    const nightNecessity = computeLots(POS, false).find((l) => l.id === "necessity");
    expect([nightNecessity?.add, nightNecessity?.subtract]).toEqual(["mercury", "fortune"]);
  });

  it("星座與度數由黃經換算而來", () => {
    const lots = computeLots(POS, true);
    const fortune = lots.find((l) => l.id === "fortune");
    expect(fortune?.sign).toBe(5); // 150° = 處女座
    expect(fortune?.degree).toBeCloseTo(0, 10);
  });

  it("可以帶入宮位換算函式", () => {
    const lots = computeLots(POS, true, (lon) => Math.floor(lon / 30) + 1);
    expect(lots.find((l) => l.id === "fortune")?.house).toBe(6);
  });

  it("A + B − C 會繞回 0 到 360", () => {
    expect(lotLongitude(10, 20, 100)).toBeCloseTo(290, 10);
    expect(lotLongitude(350, 20, 5)).toBeCloseTo(5, 10);
  });
});

describe("自訂阿拉伯點", () => {
  it("可以用福點當項，並依設定在夜生盤互換", () => {
    const lots = computeLots(POS, true);
    const spec = { a: "asc", b: "fortune", c: "saturn", reverseAtNight: true } as const;
    const day = computeCustomLot(spec, POS, true, lots);
    expect(day?.longitude).toBeCloseTo(330, 10); // 100 + 150 − 280
    const nightLots = computeLots(POS, false);
    const night = computeCustomLot(spec, POS, false, nightLots);
    expect(night?.longitude).toBeCloseTo(330, 10); // 100 + 280 − 50
    expect([night?.b, night?.c]).toEqual(["saturn", "fortune"]);
  });

  it("關掉夜生互換時，公式不隨晝夜改變", () => {
    const lots = computeLots(POS, true);
    const spec = { a: "mc", b: "sun", c: "moon", reverseAtNight: false } as const;
    // mc 不在可用的項目清單裡，應該算不出來
    expect(computeCustomLot({ ...spec, a: "mc" as never }, POS, true, lots)).toBe(null);
    const fixed = computeCustomLot({ a: "asc", b: "sun", c: "moon", reverseAtNight: false }, POS, false, lots);
    expect(fixed?.longitude).toBeCloseTo(50, 10);
  });

  it("沒有先算出福點時，用福點當項會回傳 null", () => {
    const lot: LotId = "fortune";
    expect(computeCustomLot({ a: "asc", b: lot, c: "sun", reverseAtNight: false }, POS, true, [])).toBe(null);
  });
});
