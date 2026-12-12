// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { bhavaHouseOf, bhavaHouses, bhavaLayout, houseOfLongitude, padaMidpoint } from "./bhava";

// 虛構的上升點：巨蟹 28°30′（黃經 118.5°）
const LAGNA = 118.5;

describe("bhavaHouses", () => {
  it("第一宮以上升點為中點，前後各 15°", () => {
    const houses = bhavaHouses(LAGNA);
    expect(houses).toHaveLength(12);
    expect(houses[0]).toEqual({ house: 1, rashi: 3, cusp: 118.5, start: 103.5, middle: 118.5, end: 133.5 });
    expect(houses[1].middle).toBeCloseTo(148.5, 9);
  });

  it("每一宮的終點是下一宮的起點，繞過 360° 也一樣", () => {
    const houses = bhavaHouses(LAGNA);
    for (let i = 0; i < 12; i++) {
      expect(houses[i].end).toBeCloseTo(houses[(i + 1) % 12].start, 9);
    }
    // 第九宮中點 358.5°，終點繞回 13.5°
    expect(houses[8].middle).toBeCloseTo(358.5, 9);
    expect(houses[8].end).toBeCloseTo(13.5, 9);
    expect(houses[8].rashi).toBe(11);
  });
});

describe("bhavaHouseOf", () => {
  it("上升點本身在第一宮", () => {
    expect(bhavaHouseOf(LAGNA, LAGNA)).toBe(1);
  });

  it("同星座但在上升點前 15° 以外的星，落到第十二宮", () => {
    // 巨蟹 9°（99°）與上升同星座，整宮制是第一宮，這裡是第十二宮
    expect(bhavaHouseOf(99, LAGNA)).toBe(12);
    expect(bhavaHouseOf(104, LAGNA)).toBe(1);
  });

  it("繞過 0° 的那一宮", () => {
    // 牡羊 8°（8°）在第九宮（343.5° 到 13.5°），牡羊 18° 在第十宮
    expect(bhavaHouseOf(8, LAGNA)).toBe(9);
    expect(bhavaHouseOf(18, LAGNA)).toBe(10);
  });

  it("分界上的度數算進後一宮", () => {
    expect(bhavaHouseOf(133.5, LAGNA)).toBe(2);
    expect(bhavaHouseOf(103.5, LAGNA)).toBe(1);
  });

  it("每個黃經都落在對應那一宮的起點與終點之間", () => {
    const houses = bhavaHouses(LAGNA);
    for (let lon = 0.25; lon < 360; lon += 7.5) {
      const h = houses[bhavaHouseOf(lon, LAGNA) - 1];
      const fromStart = (lon - h.start + 360) % 360;
      expect(fromStart).toBeGreaterThanOrEqual(0);
      expect(fromStart).toBeLessThan(30);
    }
  });
});

describe("bhavaLayout", () => {
  it("第一宮以參考點為起點時，宮頭等於起點，星座看中點", () => {
    const houses = bhavaLayout({ lagna: LAGNA, anchor: "start" });
    expect(houses[0]).toEqual({ house: 1, rashi: 4, cusp: 118.5, start: 118.5, middle: 133.5, end: 148.5 });
    expect(houseOfLongitude(houses, 118.5)).toBe(1);
    expect(houseOfLongitude(houses, 118.4)).toBe(12);
  });

  it("一個星座一宮：宮頭是星座起點，中點帶上升的星座內度數", () => {
    const houses = bhavaLayout({ lagna: LAGNA, system: "rasi" });
    expect(houses[0]).toEqual({ house: 1, rashi: 3, cusp: 90, start: 90, middle: 118.5, end: 120 });
    expect(houses[11].end).toBe(90);
    expect(houseOfLongitude(houses, 91)).toBe(1);
    expect(houseOfLongitude(houses, 120)).toBe(2);
  });

  it("pada 等宮：先把上升換成所在 pada 的中點", () => {
    // 118.5° 落在第 36 個 pada（116°40′ 到 120°），中點 118°20′
    expect(padaMidpoint(LAGNA)).toBeCloseTo(118 + 20 / 60, 9);
    expect(bhavaLayout({ lagna: LAGNA, system: "pada" })[0].middle).toBeCloseTo(118 + 20 / 60, 9);
  });

  it("參考點不是上升：宮頭落在每個星座的同一度，第一宮是包住上升的那一宮", () => {
    // 參考點在射手 20°（260°）→ 宮頭在各星座 20°；110° 前後 15° 包住上升 118.5°
    const byMiddle = bhavaLayout({ lagna: LAGNA, reference: 260 });
    expect(byMiddle[0].middle).toBeCloseTo(110, 9);
    // 參考點在巨蟹 2°（92°）→ 92° 那一宮到 107° 為止，不含上升，所以第一宮是 122° 那一宮
    const next = bhavaLayout({ lagna: LAGNA, reference: 92 });
    expect(next[0].middle).toBeCloseTo(122, 9);
    // 度數倒著算：30° − 2° = 28° → 118°
    const reversed = bhavaLayout({ lagna: LAGNA, reference: 92, reverseDegree: true });
    expect(reversed[0].middle).toBeCloseTo(118, 9);
    // 以起點計時，第一宮是「起點 <= 上升 < 起點 + 30°」的那一宮
    expect(bhavaLayout({ lagna: LAGNA, reference: 260, anchor: "start" })[0].start).toBeCloseTo(110, 9);
  });

  it("象限制：宮頭照給定的值，起訖是相鄰宮頭的中點；宮寬不等也能判斷落宮", () => {
    const cusps = [118.5, 145, 175, 207, 239, 270, 298.5, 325, 355, 27, 59, 90];
    const houses = bhavaLayout({ lagna: LAGNA, system: "placidus", quadrantCusps: cusps });
    expect(houses.map((h) => h.cusp)).toEqual(cusps);
    expect(houses[0].start).toBeCloseTo(104.25, 9);
    expect(houses[0].end).toBeCloseTo(131.75, 9);
    for (let i = 0; i < 12; i++) expect(houses[i].end).toBeCloseTo(houses[(i + 1) % 12].start, 9);
    expect(houseOfLongitude(houses, 131)).toBe(1);
    expect(houseOfLongitude(houses, 132)).toBe(2);
    expect(houseOfLongitude(houses, 10)).toBe(9);
    const byStart = bhavaLayout({ lagna: LAGNA, system: "placidus", anchor: "start", quadrantCusps: cusps });
    expect(byStart[0]).toMatchObject({ start: 118.5, end: 145, middle: 131.75 });
  });

  it("象限制沒有宮頭資料，或參考點不是上升時，改用等宮", () => {
    expect(bhavaLayout({ lagna: LAGNA, system: "koch" })).toEqual(bhavaHouses(LAGNA));
    const cusps = [118.5, 145, 175, 207, 239, 270, 298.5, 325, 355, 27, 59, 90];
    const houses = bhavaLayout({ lagna: LAGNA, system: "placidus", quadrantCusps: cusps, reference: 260 });
    expect(houses[1].middle - houses[0].middle).toBeCloseTo(30, 9);
  });

  it("每個黃經都恰好落在一宮", () => {
    const cusps = [118.5, 145, 175, 207, 239, 270, 298.5, 325, 355, 27, 59, 90];
    for (const houses of [bhavaLayout({ lagna: LAGNA }), bhavaLayout({ lagna: LAGNA, system: "campanus", quadrantCusps: cusps })]) {
      for (let l = 0; l < 360; l += 0.5) {
        const k = houseOfLongitude(houses, l);
        expect(k).toBeGreaterThanOrEqual(1);
        expect(k).toBeLessThanOrEqual(12);
      }
    }
  });
});
