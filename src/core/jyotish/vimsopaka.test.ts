// SPDX-License-Identifier: AGPL-3.0-only
// Vimsopaka Bala 的測試：權重表、關係的判定，以及參考站三筆示範盤的分數。
import { describe, expect, it } from "vitest";
import { SEVEN } from "../constants";
import { DEMO_1990, DEMO_1997, DEMO_2000, type StrengthDemo } from "../testing/strengthDemos";
import type { VargaNumber } from "../varga";
import type { SevenId } from "./shadbala";
import { computeVimsopaka, SHODASA_VARGAS, VARGA_GROUPS, vargaSignsOf, vargaStanding, VIMSOPAKA_POINTS, type VargaSigns } from "./vimsopaka";

const IDS = SEVEN as SevenId[];
/** 七曜各自的一個自己的星座 */
const OWN_SIGNS: Record<SevenId, number> = { sun: 4, moon: 3, mars: 0, mercury: 2, jupiter: 8, venus: 1, saturn: 9 };

const totalsOf = (demo: StrengthDemo): number[][] =>
  computeVimsopaka(vargaSignsOf(demo.longitudes)).map(({ planets }) => planets.map((p) => p.total));

describe("VARGA_GROUPS", () => {
  it("四組各有 6、7、10、16 張分盤，權重合計都是 20", () => {
    expect(VARGA_GROUPS.map((g) => g.weights.length)).toEqual([6, 7, 10, 16]);
    for (const group of VARGA_GROUPS) expect(group.weights.reduce((sum, [, weight]) => sum + weight, 0)).toBe(20);
  });

  it("前三組用到的分盤都在 Shodasavarga 的十六張裡", () => {
    for (const group of VARGA_GROUPS) {
      for (const [varga] of group.weights) expect(SHODASA_VARGAS).toContain(varga);
    }
  });
});

describe("vargaStanding", () => {
  it("落在自己的星座時是 own，不看敵友", () => {
    const standing = vargaStanding("mars", 9, { ...OWN_SIGNS, mars: 7 });

    expect(standing).toEqual({ varga: 9, rashi: 7, lord: "mars", relation: "own" });
  });

  it("與星座主星同座時暫時關係是敵：自然中立的變成敵", () => {
    // Arrange：太陽在雙子（主星水星），水星也在雙子；太陽看水星是自然中立
    const signs = { ...OWN_SIGNS, sun: 2, mercury: 2 };

    // Act
    const standing = vargaStanding("sun", 3, signs);

    // Assert
    expect(standing.lord).toBe("mercury");
    expect(standing.relation).toBe("enemy");
  });

  it("自然關係取行星怎麼看星座主星：月亮在水星的星座是友，水星在月亮的星座是敵", () => {
    // Arrange：月亮在雙子、水星在巨蟹，互在對方的第 2／12 座（暫時友）
    const signs = { ...OWN_SIGNS, moon: 2, mercury: 3 };

    // Act
    const moon = vargaStanding("moon", 1, signs);
    const mercury = vargaStanding("mercury", 1, signs);

    // Assert：友＋暫時友 = 大友；敵＋暫時友 = 中立
    expect(moon.relation).toBe("great_friend");
    expect(mercury.relation).toBe("neutral");
  });
});

describe("vargaSignsOf", () => {
  it("排出十六張分盤、每張七曜各一個星座", () => {
    const signs = vargaSignsOf(DEMO_2000.longitudes);

    expect(Object.keys(signs).map(Number)).toEqual([...SHODASA_VARGAS]);
    expect(signs[1]).toEqual({ sun: 10, moon: 8, mars: 11, mercury: 10, jupiter: 0, venus: 9, saturn: 0 });
    // 參考站列的 D9：太陽雙魚、月亮天秤、火星摩羯、水星雙魚、木星雙子、金星巨蟹、土星處女
    expect(signs[9]).toEqual({ sun: 11, moon: 6, mars: 9, mercury: 11, jupiter: 2, venus: 3, saturn: 5 });
  });

  it("可以換成別的排法函式", () => {
    const calls: VargaNumber[] = [];

    const signs = vargaSignsOf(DEMO_2000.longitudes, (_longitude, varga) => {
      calls.push(varga);
      return 5;
    });

    expect(calls).toHaveLength(16 * 7);
    expect(signs[60]?.saturn).toBe(5);
  });
});

describe("computeVimsopaka", () => {
  it("每張分盤都在自己的星座時，四組都是滿分 20", () => {
    // Arrange
    const signs = Object.fromEntries(SHODASA_VARGAS.map((varga) => [varga, OWN_SIGNS])) as VargaSigns;

    // Act
    const groups = computeVimsopaka(signs);

    // Assert
    for (const { planets } of groups) {
      expect(planets.map((p) => p.id)).toEqual(IDS);
      for (const p of planets) {
        expect(p.total).toBe(20);
        expect(p.percent).toBe(100);
      }
    }
  });

  it("每一項的得分是權重 × 關係分 ÷ 20，合計是各項相加", () => {
    const groups = computeVimsopaka(vargaSignsOf(DEMO_1997.longitudes));

    for (const { group, planets } of groups) {
      for (const p of planets) {
        expect(p.items.map((item) => [item.varga, item.weight])).toEqual(group.weights.map(([varga, weight]) => [varga, weight]));
        for (const item of p.items) {
          expect(item.points).toBe(VIMSOPAKA_POINTS[item.relation]);
          expect(item.score).toBeCloseTo((item.weight * item.points) / 20, 12);
        }
        expect(p.total).toBeCloseTo(p.items.reduce((sum, item) => sum + item.score, 0), 12);
      }
    }
  });

  it("2000-03-01 示範盤：四組的分數與參考站一致", () => {
    // Act
    const totals = totalsOf(DEMO_2000);

    // Assert：依序為日、月、火、水、木、金、土
    const expected = [
      [12.8, 12.95, 15.3, 15.5, 13.85, 14.0, 9.0],
      [13.45, 11.925, 15.725, 16.125, 14.05, 13.45, 8.375],
      [13.5, 14.675, 12.775, 12.85, 11.15, 11.075, 12.0],
      [13.8, 14.175, 12.025, 13.075, 12.1, 10.8, 12.25],
    ];
    totals.forEach((row, g) => row.forEach((value, i) => expect(value).toBeCloseTo(expected[g][i], 9)));
  });

  it("2000-03-01 示範盤太陽的 Shadvarga 各項關係與參考站一致", () => {
    const sun = computeVimsopaka(vargaSignsOf(DEMO_2000.longitudes))[0].planets[0];

    expect(sun.items.map((item) => [item.varga, item.rashi, item.lord, item.relation])).toEqual([
      [1, 10, "saturn", "neutral"],
      [2, 3, "moon", "neutral"],
      [3, 2, "mercury", "enemy"],
      [9, 11, "jupiter", "great_friend"],
      [12, 4, "sun", "own"],
      [30, 8, "jupiter", "great_friend"],
    ]);
  });

  it("另外兩筆示範盤：四組的分數也和參考站一致", () => {
    // Act
    const y1997 = totalsOf(DEMO_1997);
    const y1990 = totalsOf(DEMO_1990);

    // Assert
    const expected1997 = [
      [12.75, 13.05, 8.35, 12.55, 13.6, 17.65, 13.2],
      [12.625, 12.425, 9.5, 12.575, 14.85, 17.25, 12.575],
      [12.6, 13.425, 9.175, 15.075, 16.325, 16.8, 12.775],
      [13.45, 12.25, 9.0, 14.625, 14.85, 16.975, 13.775],
    ];
    const expected1990 = [
      [14.7, 12.65, 16.25, 12.7, 8.25, 14.65, 18.9],
      [13.525, 11.125, 16.0, 12.825, 9.15, 15.775, 18.05],
      [14.925, 11.65, 14.625, 13.2, 12.375, 13.075, 15.45],
      [15.15, 12.8, 15.25, 12.05, 11.875, 12.15, 14.975],
    ];
    y1997.forEach((row, g) => row.forEach((value, i) => expect(value).toBeCloseTo(expected1997[g][i], 9)));
    y1990.forEach((row, g) => row.forEach((value, i) => expect(value).toBeCloseTo(expected1990[g][i], 9)));
  });

  it("缺少某一張分盤的位置時丟出錯誤，不默默當成 0", () => {
    const { 60: _dropped, ...rest } = vargaSignsOf(DEMO_2000.longitudes);

    expect(_dropped).toBeDefined();
    expect(() => computeVimsopaka(rest)).toThrow("D60");
  });
});
