// SPDX-License-Identifier: AGPL-3.0-only
// Vaiseshikamsa／Amsa Bala 的測試：成立條件、稱號表，以及參考站三筆示範盤的張數。
import { describe, expect, it } from "vitest";
import { DEMO_1990, DEMO_1997, DEMO_2000, type StrengthDemo } from "../testing/strengthDemos";
import type { SevenId } from "./shadbala";
import { amsaBasis, amsaPlacements, amsaTitle, computeAmsaBala } from "./vaiseshikamsa";
import { vargaSignsOf } from "./vimsopaka";

/** [張數, 稱號, 成立的分盤]，依 Shadvarga、Saptavarga、Dasavarga、Shodasavarga */
const summaryOf = (demo: StrengthDemo, id: SevenId): [number, string | null, number[]][] =>
  computeAmsaBala(vargaSignsOf(demo.longitudes)).map(({ planets }) => {
    const p = planets.find((x) => x.id === id)!;
    return [p.count, p.title, p.vargas];
  });

describe("amsaBasis", () => {
  it("依序列出自己的星座、入旺、Moolatrikona；只看星座", () => {
    expect(amsaBasis("mercury", 5)).toEqual(["own", "exalted", "moolatrikona"]);
    expect(amsaBasis("moon", 1)).toEqual(["exalted", "moolatrikona"]);
    expect(amsaBasis("sun", 4)).toEqual(["own", "moolatrikona"]);
    expect(amsaBasis("saturn", 6)).toEqual(["exalted"]);
    expect(amsaBasis("mars", 7)).toEqual(["own"]);
  });

  it("友星的星座、入弱的星座都不算", () => {
    expect(amsaBasis("sun", 10)).toEqual([]);
    expect(amsaBasis("sun", 6)).toEqual([]);
    expect(amsaBasis("jupiter", 0)).toEqual([]);
  });
});

describe("amsaTitle", () => {
  it("不到兩張沒有稱號", () => {
    for (const group of ["shadvarga", "saptavarga", "dasavarga", "shodasavarga"] as const) {
      expect(amsaTitle(group, 0)).toBeNull();
      expect(amsaTitle(group, 1)).toBeNull();
    }
  });

  it("Shadvarga 到 Kundala 為止，Saptavarga 多一個 Mukuta", () => {
    expect([2, 3, 4, 5, 6].map((n) => amsaTitle("shadvarga", n))).toEqual(["Kimsuka", "Vyanjana", "Chaamara", "Chatra", "Kundala"]);
    expect(amsaTitle("shadvarga", 7)).toBeNull();
    expect(amsaTitle("saptavarga", 7)).toBe("Mukuta");
  });

  it("Dasavarga 與 Shodasavarga 各自到滿張為止", () => {
    expect([2, 3, 4, 5].map((n) => amsaTitle("dasavarga", n))).toEqual(["Paarijaata", "Uttama", "Gopura", "Simhaasana"]);
    expect(amsaTitle("dasavarga", 10)).toBe("Sridhaama");
    expect(amsaTitle("dasavarga", 11)).toBeNull();
    expect([2, 3, 4, 5, 6].map((n) => amsaTitle("shodasavarga", n))).toEqual(["Bhedaka", "Kusuma", "Nagapurusha", "Kanduka", "Kerala"]);
    expect(amsaTitle("shodasavarga", 16)).toBe("Sri Vallabha");
  });
});

describe("amsaPlacements", () => {
  it("十六張分盤 × 七曜共 112 筆，分盤在外、行星在內", () => {
    const placements = amsaPlacements(vargaSignsOf(DEMO_2000.longitudes));

    expect(placements).toHaveLength(112);
    expect(placements.slice(0, 8).map((p) => [p.varga, p.id])).toEqual([
      [1, "sun"], [1, "moon"], [1, "mars"], [1, "mercury"], [1, "jupiter"], [1, "venus"], [1, "saturn"], [2, "sun"],
    ]);
    expect(placements.every((p) => p.qualified === p.basis.length > 0)).toBe(true);
  });

  it("2000-03-01 示範盤：D12 水星在處女三項都成立、D7 月亮在金牛是入旺與 Moolatrikona，與參考站一致", () => {
    const placements = amsaPlacements(vargaSignsOf(DEMO_2000.longitudes));
    const at = (varga: number, id: SevenId) => placements.find((p) => p.varga === varga && p.id === id)!;

    expect(at(12, "mercury")).toMatchObject({ rashi: 5, lord: "mercury", basis: ["own", "exalted", "moolatrikona"], qualified: true });
    expect(at(7, "moon")).toMatchObject({ rashi: 1, lord: "venus", basis: ["exalted", "moolatrikona"], qualified: true });
    expect(at(1, "sun")).toMatchObject({ rashi: 10, lord: "saturn", basis: [], qualified: false });
  });
});

describe("computeAmsaBala", () => {
  it("2000-03-01 示範盤火星：四組的張數、稱號與成立的分盤和參考站一致", () => {
    expect(summaryOf(DEMO_2000, "mars")).toEqual([
      [4, "Chaamara", [3, 9, 12, 30]],
      [5, "Chatra", [3, 7, 9, 12, 30]],
      [5, "Simhaasana", [3, 7, 9, 12, 30]],
      [6, "Kerala", [3, 7, 9, 12, 24, 30]],
    ]);
  });

  it("2000-03-01 示範盤金星：前兩組一張都沒有，後兩組只有 D16", () => {
    expect(summaryOf(DEMO_2000, "venus")).toEqual([
      [0, null, []],
      [0, null, []],
      [1, null, [16]],
      [1, null, [16]],
    ]);
  });

  it("1997-09-17 示範盤土星與木星和參考站一致", () => {
    expect(summaryOf(DEMO_1997, "saturn")).toEqual([
      [2, "Kimsuka", [9, 30]],
      [3, "Vyanjana", [7, 9, 30]],
      [4, "Gopura", [7, 9, 16, 30]],
      [6, "Kerala", [7, 9, 16, 24, 30, 45]],
    ]);
    expect(summaryOf(DEMO_1997, "jupiter")[3]).toEqual([5, "Kanduka", [4, 10, 27, 30, 60]]);
  });

  it("1990-04-20 示範盤太陽與土星和參考站一致", () => {
    expect(summaryOf(DEMO_1990, "sun")).toEqual([
      [3, "Vyanjana", [1, 2, 3]],
      [3, "Vyanjana", [1, 2, 3]],
      [3, "Uttama", [1, 2, 3]],
      [4, "Nagapurusha", [1, 2, 3, 4]],
    ]);
    expect(summaryOf(DEMO_1990, "saturn")[3]).toEqual([5, "Kanduka", [1, 3, 4, 9, 12]]);
  });

  it("每一組的總張數就是那一組的分盤數", () => {
    const groups = computeAmsaBala(vargaSignsOf(DEMO_1990.longitudes));

    expect(groups.map(({ planets }) => planets[0].total)).toEqual([6, 7, 10, 16]);
  });
});
