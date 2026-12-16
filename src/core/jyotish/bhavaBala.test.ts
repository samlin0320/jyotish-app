// SPDX-License-Identifier: AGPL-3.0-only
// Bhava Bala 三項的測試：星座類別與 Digbala 的規則，以及參考站三筆示範盤的數值
// （宮主的 Shadbala 總分直接用參考站列出的值，這裡只驗宮位力量本身的算法）。
import { describe, expect, it } from "vitest";
import { DEMO_1990, DEMO_1997, DEMO_2000 } from "../testing/strengthDemos";
import { bhavaDigBala, bhavaSignClass, computeBhavaBala, isBhavaBenefic } from "./bhavaBala";
import type { SevenId } from "./shadbala";

/** 參考站 2000-03-01 示範盤列出的宮主 Shadbala 總分 */
const TOTALS_2000: Record<SevenId, number> = {
  sun: 410.104955,
  moon: 435.579555,
  mars: 412.546032,
  mercury: 497.519295,
  jupiter: 550.379856,
  venus: 405.74268,
  saturn: 362.238211,
};
const FLAT_TOTALS: Record<SevenId, number> = { sun: 300, moon: 300, mars: 300, mercury: 300, jupiter: 300, venus: 300, saturn: 300 };

describe("bhavaSignClass", () => {
  it("射手前半是 Nara、後半是 Chatushpada；摩羯前半是 Chatushpada、後半是 Jalachara", () => {
    expect(bhavaSignClass(240 + 14.9)).toBe("nara");
    expect(bhavaSignClass(240 + 15)).toBe("chatushpada");
    expect(bhavaSignClass(270 + 14.9)).toBe("chatushpada");
    expect(bhavaSignClass(270 + 15)).toBe("jalachara");
  });

  it("其餘星座整座同一類，天蠍是唯一的 Keeta", () => {
    const classes = [0, 1, 2, 3, 4, 5, 6, 7, 10, 11].map((rashi) => bhavaSignClass(rashi * 30 + 10));

    expect(classes).toEqual(["chatushpada", "chatushpada", "nara", "jalachara", "chatushpada", "nara", "nara", "keeta", "nara", "jalachara"]);
  });
});

describe("bhavaDigBala", () => {
  it("Nara 在第 1 宮 60、第 7 宮 0；Jalachara 在第 4 宮 60；Chatushpada 在第 10 宮 60；Keeta 在第 7 宮 60", () => {
    expect(bhavaDigBala(1, 65)).toBe(60);
    expect(bhavaDigBala(7, 65)).toBe(0);
    expect(bhavaDigBala(4, 100)).toBe(60);
    expect(bhavaDigBala(10, 100)).toBe(0);
    expect(bhavaDigBala(10, 5)).toBe(60);
    expect(bhavaDigBala(4, 5)).toBe(0);
    expect(bhavaDigBala(7, 215)).toBe(60);
    expect(bhavaDigBala(1, 215)).toBe(0);
  });

  it("離最強的宮每隔一宮少 10，往兩邊對稱", () => {
    const values = Array.from({ length: 12 }, (_, i) => bhavaDigBala(i + 1, 65));

    expect(values).toEqual([60, 50, 40, 30, 20, 10, 0, 10, 20, 30, 40, 50]);
  });
});

describe("isBhavaBenefic", () => {
  it("木星、金星是吉星，太陽、火星、土星是凶星", () => {
    const { longitudes } = DEMO_2000;

    expect((["jupiter", "venus"] as SevenId[]).every((id) => isBhavaBenefic(id, longitudes))).toBe(true);
    expect((["sun", "mars", "saturn"] as SevenId[]).some((id) => isBhavaBenefic(id, longitudes))).toBe(false);
  });

  it("水星即使與太陽同座也算吉星", () => {
    // 2000-03-01 示範盤的水星與太陽同在水瓶座
    expect(isBhavaBenefic("mercury", DEMO_2000.longitudes)).toBe(true);
  });

  it("月亮漸盈為吉、漸虧為凶；剛過滿月也算凶", () => {
    const waxing = { ...DEMO_2000.longitudes, sun: 10, moon: 100 };

    expect(isBhavaBenefic("moon", waxing)).toBe(true);
    expect(isBhavaBenefic("moon", DEMO_2000.longitudes)).toBe(false);
    // 1997-09-17 示範盤：日月相距約 183°，參考站算凶星
    expect(isBhavaBenefic("moon", DEMO_1997.longitudes)).toBe(false);
  });
});

describe("computeBhavaBala", () => {
  it("十二宮的中點從上升點起每 30° 一宮，宮主是中點所在星座的主星", () => {
    const bhavas = computeBhavaBala({ ascendant: DEMO_2000.ascendant, longitudes: DEMO_2000.longitudes, shadbalaTotals: TOTALS_2000 });

    expect(bhavas.map((b) => b.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(bhavas[0].midpoint).toBeCloseTo(118.9756, 9);
    expect(bhavas[9].midpoint).toBeCloseTo(28.9756, 9);
    expect(bhavas.map((b) => b.lord)).toEqual(["moon", "sun", "mercury", "venus", "mars", "jupiter", "saturn", "saturn", "jupiter", "mars", "venus", "mercury"]);
  });

  it("合計是三項相加，Rupa 是合計除以 60；水星、木星權重 1，其餘 0.25", () => {
    const bhavas = computeBhavaBala({ ascendant: DEMO_2000.ascendant, longitudes: DEMO_2000.longitudes, shadbalaTotals: FLAT_TOTALS });

    for (const b of bhavas) {
      expect(b.adhipati).toBe(300);
      expect(b.total).toBeCloseTo(300 + b.dig + b.drishti, 9);
      expect(b.rupa).toBeCloseTo(b.total / 60, 12);
      expect(b.drishti).toBeCloseTo(b.aspects.reduce((sum, a) => sum + a.strength * a.weight * a.sign, 0), 9);
      expect(b.aspects.map((a) => a.weight)).toEqual([0.25, 0.25, 0.25, 1, 1, 0.25, 0.25]);
    }
  });

  it("2000-03-01 示範盤：Digbala、Drishti Bala、合計與參考站一致", () => {
    // Act
    const bhavas = computeBhavaBala({ ascendant: DEMO_2000.ascendant, longitudes: DEMO_2000.longitudes, shadbalaTotals: TOTALS_2000 });

    // Assert
    expect(bhavas.map((b) => b.dig)).toEqual([30, 20, 40, 30, 40, 20, 30, 10, 10, 60, 50, 50]);
    const drishti = [39.928903, 75.063593, 54.397579, 43.518404, 25.745809, 41.124418, -9.643032, -4.565588, -0.520085, 22.951853, 34.335223, 7.662921];
    bhavas.forEach((b, i) => expect(b.drishti).toBeCloseTo(drishti[i], 2));
    expect(bhavas[0].total).toBeCloseTo(505.508459, 2);
    expect(bhavas[0].rupa).toBeCloseTo(8.425141, 3);
    expect(bhavas[5].total).toBeCloseTo(611.504275, 2);
  });

  it("2000-03-01 示範盤第 12 宮：土星的特殊相位超過 60，照實計入不截斷", () => {
    const saturn = computeBhavaBala({ ascendant: DEMO_2000.ascendant, longitudes: DEMO_2000.longitudes, shadbalaTotals: TOTALS_2000 })[11].aspects[6];

    expect(saturn.id).toBe("saturn");
    expect(saturn.angle).toBeCloseTo(70.395293, 3);
    expect(saturn.strength).toBeCloseTo(70.395293, 3);
    expect(saturn.sign).toBe(-1);
    expect(saturn.value).toBeCloseTo(-17.598823, 3);
  });

  it("另外兩筆示範盤：Digbala 與 Drishti Bala 也和參考站一致", () => {
    // Act
    const y1997 = computeBhavaBala({ ascendant: DEMO_1997.ascendant, longitudes: DEMO_1997.longitudes, shadbalaTotals: FLAT_TOTALS });
    const y1990 = computeBhavaBala({ ascendant: DEMO_1990.ascendant, longitudes: DEMO_1990.longitudes, shadbalaTotals: FLAT_TOTALS });

    // Assert：1997 第 1 宮（天秤）、1990 第 1、10、11 宮
    expect([y1997[0].lord, y1997[0].dig]).toEqual(["venus", 60]);
    expect(y1997[0].drishti).toBeCloseTo(38.206851, 2);
    expect([y1990[0].lord, y1990[0].dig]).toEqual(["venus", 30]);
    expect(y1990[0].drishti).toBeCloseTo(-12.244921, 2);
    expect([y1990[9].lord, y1990[9].dig]).toEqual(["saturn", 30]);
    expect(y1990[9].drishti).toBeCloseTo(49.925642, 2);
    expect([y1990[10].lord, y1990[10].dig]).toEqual(["jupiter", 10]);
    expect(y1990[10].drishti).toBeCloseTo(-18.611433, 2);
  });

  it("不會變動傳入的資料", () => {
    const input = { ascendant: DEMO_1990.ascendant, longitudes: { ...DEMO_1990.longitudes }, shadbalaTotals: { ...FLAT_TOTALS } };
    const before = structuredClone(input);

    computeBhavaBala(input);

    expect(input).toEqual(before);
  });
});
