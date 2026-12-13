// SPDX-License-Identifier: AGPL-3.0-only
// 阿拉伯點的測試：二十八個點的日夜公式、要用到宮頭與海王星的點、福點與精神點的對稱、自訂公式。
// 測試資料全部是虛構的。
import { describe, expect, it } from "vitest";
import { norm360 } from "@/core/zodiac";
import { fortuneLongitude } from "@/western/chart";
import {
  LOT_DEFINITIONS,
  computeCustomLot,
  computeLots,
  lotLongitude,
  type LotId,
  type LotPositions,
} from "./lots";

// 虛構的位置，刻意選會跨越 0 度的數字
const BASE = {
  asc: 100,
  sun: 350,
  moon: 40,
  mercury: 5,
  venus: 330,
  mars: 200,
  jupiter: 60,
  saturn: 280,
};
// 第 2 宮宮頭 130° 在獅子座（主星太陽），第 8 宮宮頭 310° 在水瓶座（主星土星）
const CUSPS = [100, 130, 160, 190, 220, 250, 280, 310, 340, 10, 40, 70];
const POS: LotPositions = { ...BASE, neptune: 315, cusps: CUSPS };

function map(isDay: boolean, positions: LotPositions = POS): Record<string, number> {
  const out: Record<string, number> = {};
  for (const lot of computeLots(positions, isDay)) out[lot.id] = lot.longitude;
  return out;
}

const ORDER: LotId[] = [
  "fortune",
  "spirit",
  "basis",
  "exaltation",
  "eros",
  "necessity",
  "courage",
  "victory",
  "nemesis",
  "substance",
  "assets",
  "marriage",
  "marriageOfMen",
  "marriageOfWomen",
  "divorce",
  "sons",
  "daughters",
  "father",
  "mother",
  "faith",
  "brothers",
  "love",
  "inheritance",
  "sickness",
  "betrayal",
  "play",
  "peril",
  "death",
];

describe("阿拉伯點", () => {
  it("二十八個點都算得出來，順序固定", () => {
    expect(LOT_DEFINITIONS).toHaveLength(28);
    expect(computeLots(POS, true).map((l) => l.id)).toEqual(ORDER);
  });

  it("日生盤的數值與手算相同", () => {
    expect(map(true)).toEqual({
      fortune: 150, // 100 + 40 − 350
      spirit: 50, // 100 + 350 − 40
      basis: 0, // 100 + 50 − 150
      exaltation: 129, // 100 + 19 − 350
      eros: 20, // 100 + 330 − 50
      necessity: 245, // 100 + 150 − 5
      courage: 50, // 100 + 150 − 200
      victory: 110, // 100 + 60 − 50
      nemesis: 330, // 100 + 150 − 280
      substance: 240, // 100 + 130 − 350（第 2 宮宮頭 − 它的主星太陽）
      assets: 220, // 100 + 40 − 280
      marriage: 50, // 100 + 280 − 330
      marriageOfMen: 150, // 100 + 330 − 280
      marriageOfWomen: 50, // 100 + 280 − 330
      divorce: 150, // 100 + 330 − 280
      sons: 120, // 100 + 60 − 40
      daughters: 30, // 100 + 330 − 40
      father: 30, // 100 + 280 − 350
      mother: 170, // 100 + 40 − 330
      faith: 65, // 100 + 5 − 40
      brothers: 240, // 100 + 60 − 280
      love: 80, // 100 + 330 − 350
      inheritance: 220, // 100 + 40 − 280
      sickness: 20, // 100 + 200 − 280
      betrayal: 65, // 100 + 315 − 350
      play: 230, // 100 + 330 − 200
      peril: 100, // 100 + 280 − 280（第 8 宮主星土星 − 土星）
      death: 10, // 100 + 310 − 40
    });
  });

  it("夜生盤只有部分的點互換加減項", () => {
    expect(map(false)).toEqual({
      fortune: 50,
      spirit: 150,
      basis: 200, // 不互換：100 + 150 − 50
      exaltation: 93, // 夜生盤改用月亮與金牛 3°：100 + 33 − 40
      eros: 280, // 互換：100 + 150 − 330
      necessity: 55, // 互換
      courage: 250, // 互換
      victory: 190, // 互換
      nemesis: 330, // 互換
      substance: 240, // 不互換
      assets: 220, // 不互換
      marriage: 50, // 不互換
      marriageOfMen: 50, // 互換
      marriageOfWomen: 150, // 互換
      divorce: 150, // 不互換
      sons: 120, // 不互換
      daughters: 30, // 不互換
      father: 170, // 互換
      mother: 30, // 互換
      faith: 65, // 不互換
      brothers: 240, // 不互換
      love: 80, // 不互換
      inheritance: 220, // 不互換
      sickness: 20, // 不互換
      betrayal: 65, // 不互換
      play: 230, // 不互換
      peril: 100, // 不互換
      death: 10, // 不互換
    });
  });

  it("沒有標 reverseAtNight、也沒用到福點或精神點的點，晝夜數值相同", () => {
    const day = map(true);
    const night = map(false);
    const derived = new Set(["fortune", "spirit"]);
    for (const def of LOT_DEFINITIONS) {
      // 擢升點的晝夜是換發光體；基礎點本身不互換，但它由福點與精神點推出來，所以還是會變
      if (def.reverseAtNight || def.id === "exaltation") continue;
      if (derived.has(def.add) || derived.has(def.subtract)) continue;
      expect(night[def.id], def.id).toBeCloseTo(day[def.id], 10);
    }
  });

  it("基礎點不互換加減項，但會跟著福點與精神點換邊", () => {
    const day = computeLots(POS, true).find((l) => l.id === "basis");
    const night = computeLots(POS, false).find((l) => l.id === "basis");
    expect([day?.add, day?.subtract]).toEqual(["spirit", "fortune"]);
    expect([night?.add, night?.subtract]).toEqual(["spirit", "fortune"]);
    expect(day?.longitude).toBeCloseTo(0, 10);
    expect(night?.longitude).toBeCloseTo(200, 10);
  });

  it("福點與精神點在晝夜之間互換位置，且對上升點對稱", () => {
    const day = map(true);
    const night = map(false);
    expect(night.fortune).toBeCloseTo(day.spirit, 10);
    expect(night.spirit).toBeCloseTo(day.fortune, 10);
    for (const lots of [day, night]) {
      expect(norm360(2 * POS.asc - lots.fortune)).toBeCloseTo(lots.spirit, 10);
    }
  });

  it("福點沿用 chart.ts 的 fortuneLongitude", () => {
    for (const isDay of [true, false]) {
      const fortune = computeLots(POS, isDay).find((l) => l.id === "fortune");
      expect(fortune?.longitude).toBe(fortuneLongitude(POS.asc, POS.sun, POS.moon, isDay));
    }
  });

  it("沒有宮頭時，要用到宮頭的點不列出來", () => {
    const noCusps: LotPositions = { ...BASE, neptune: 315 };
    const ids = computeLots(noCusps, true).map((l) => l.id);
    for (const id of ["substance", "marriage", "divorce", "peril", "death"] as LotId[]) {
      expect(ids).not.toContain(id);
    }
    expect(ids).toContain("fortune");
    expect(ids).toHaveLength(23);
  });

  it("沒有海王星時，背叛點不列出來", () => {
    const ids = computeLots({ ...BASE, cusps: CUSPS }, true).map((l) => l.id);
    expect(ids).not.toContain("betrayal");
    expect(ids).toHaveLength(27);
  });

  it("公式記錄的加減項跟著晝夜改變", () => {
    const dayNecessity = computeLots(POS, true).find((l) => l.id === "necessity");
    expect([dayNecessity?.add, dayNecessity?.subtract]).toEqual(["fortune", "mercury"]);
    const nightNecessity = computeLots(POS, false).find((l) => l.id === "necessity");
    expect([nightNecessity?.add, nightNecessity?.subtract]).toEqual(["mercury", "fortune"]);
    // 不互換的點，晝夜記錄同一組
    const dayFaith = computeLots(POS, true).find((l) => l.id === "faith");
    const nightFaith = computeLots(POS, false).find((l) => l.id === "faith");
    expect([dayFaith?.add, dayFaith?.subtract]).toEqual(["mercury", "moon"]);
    expect([nightFaith?.add, nightFaith?.subtract]).toEqual(["mercury", "moon"]);
  });

  it("擢升點記錄的是當下用的發光體與曜升度", () => {
    const day = computeLots(POS, true).find((l) => l.id === "exaltation");
    expect([day?.add, day?.subtract]).toEqual(["sunExaltation", "sun"]);
    const night = computeLots(POS, false).find((l) => l.id === "exaltation");
    expect([night?.add, night?.subtract]).toEqual(["moonExaltation", "moon"]);
  });

  it("星座與度數由黃經換算而來", () => {
    const fortune = computeLots(POS, true).find((l) => l.id === "fortune");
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
    // mc 不在可用的項目清單裡，應該算不出來
    expect(
      computeCustomLot({ a: "mc" as never, b: "sun", c: "moon", reverseAtNight: false }, POS, true, lots),
    ).toBe(null);
    const fixed = computeCustomLot({ a: "asc", b: "sun", c: "moon", reverseAtNight: false }, POS, false, lots);
    expect(fixed?.longitude).toBeCloseTo(50, 10);
  });

  it("沒有先算出福點時，用福點當項會回傳 null", () => {
    const lot: LotId = "fortune";
    expect(computeCustomLot({ a: "asc", b: lot, c: "sun", reverseAtNight: false }, POS, true, [])).toBe(null);
  });
});
