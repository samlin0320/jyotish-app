// SPDX-License-Identifier: AGPL-3.0-only
// 敏感度數的測試。黃經都是手工指定的數字。
import { describe, expect, it } from "vitest";
import {
  DREKKANA_22_PLACE,
  DREKKANA_CLASSES,
  MRITYU_BHAGA_DEGREES,
  NAVAMSA_64_PLACE,
  drekkanaOf,
  isPushkaraNavamsa,
  mrityuBhagaOf,
  nthRashiFrom,
  pushkaraBhagaOf,
  type SensitiveBody,
} from "./sensitiveDegrees";

/** 星座（0 起算）與星座內度數換成黃經 */
const at = (rashi: number, degree: number): number => rashi * 30 + degree;

describe("isPushkaraNavamsa", () => {
  it("火象星座是第 7、9 段（20°–23°20′、26°40′–30°）", () => {
    const degrees = [19.9, 20, 23.3, 23.4, 26.6, 26.7, 29.9];

    const flags = degrees.map((degree) => isPushkaraNavamsa(at(0, degree)));

    expect(flags).toEqual([false, true, true, false, false, true, true]);
  });

  it("土象第 3、5 段，風象第 6、8 段，水象第 1、3 段", () => {
    const earth = [7, 11, 14].map((degree) => isPushkaraNavamsa(at(9, degree)));
    const air = [17, 21, 25].map((degree) => isPushkaraNavamsa(at(10, degree)));
    const water = [1, 4, 9].map((degree) => isPushkaraNavamsa(at(3, degree)));

    expect(earth).toEqual([true, false, true]);
    expect(air).toEqual([true, false, true]);
    expect(water).toEqual([true, false, true]);
  });

  it("同一元素的三個星座結果相同", () => {
    const fireSigns = [0, 4, 8];

    const flags = fireSigns.map((rashi) => isPushkaraNavamsa(at(rashi, 21)));

    expect(flags).toEqual([true, true, true]);
  });
});

describe("pushkaraBhagaOf", () => {
  it("第 n 度的中心在 n−0.5°：火象 20.5°、土象 13.5°、風象 23.5°、水象 6.5°", () => {
    const centers = [0, 1, 2, 3].map((rashi) => pushkaraBhagaOf(at(rashi, 0)).center - rashi * 30);

    expect(centers).toEqual([20.5, 13.5, 23.5, 6.5]);
  });

  it("離中心不到 0.5° 才算落在其上", () => {
    const inside = pushkaraBhagaOf(at(4, 20.7));
    const outside = pushkaraBhagaOf(at(4, 21.2));

    expect(inside.hit).toBe(true);
    expect(inside.distance).toBeCloseTo(0.2, 9);
    expect(outside.hit).toBe(false);
    expect(outside.distance).toBeCloseTo(0.7, 9);
  });

  it("剛好在 0.5° 的邊界上不算落在其上，另外標出來", () => {
    const edge = pushkaraBhagaOf(at(0, 21));

    expect(edge).toMatchObject({ hit: false, boundary: true });
  });
});

describe("mrityuBhagaOf", () => {
  it("表列度數 n 的中心在 n+0.5°", () => {
    const sunInAquarius = mrityuBhagaOf("sun", at(10, 17.2));
    const lagnaInCancer = mrityuBhagaOf("lagna", at(3, 28.98));
    const mandiInTaurus = mrityuBhagaOf("mandi", at(1, 20.21));

    expect(sunInAquarius.center).toBe(303.5);
    expect(lagnaInCancer.center).toBe(112.5);
    expect(mandiInTaurus.center).toBe(54.5);
  });

  it("月亮用 Saravali 一系的度數：射手 18、摩羯 20、雙魚 10", () => {
    const centers = [8, 9, 11].map((rashi) => mrityuBhagaOf("moon", at(rashi, 0)).center - rashi * 30);

    expect(centers).toEqual([18.5, 20.5, 10.5]);
  });

  it("離中心不到 0.5° 算落在其上", () => {
    const inside = mrityuBhagaOf("sun", at(0, 20.3));
    const outside = mrityuBhagaOf("sun", at(0, 19.9));

    expect(inside.hit).toBe(true);
    expect(outside.hit).toBe(false);
  });

  it("十一個星體各有十二個星座的度數，都在 1 到 29 之間", () => {
    const bodies = Object.keys(MRITYU_BHAGA_DEGREES) as SensitiveBody[];

    expect(bodies).toHaveLength(11);
    for (const body of bodies) {
      expect(MRITYU_BHAGA_DEGREES[body]).toHaveLength(12);
      for (const degree of MRITYU_BHAGA_DEGREES[body]) expect(degree >= 1 && degree <= 29).toBe(true);
    }
  });
});

describe("drekkanaOf", () => {
  it("每 10° 一個 Drekkana", () => {
    const parts = [0, 9.99, 10, 20, 29.99].map((degree) => drekkanaOf(at(0, degree)).part);

    expect(parts).toEqual([1, 1, 2, 3, 3]);
  });

  it("回傳那一格的類別與資料來源", () => {
    const observed = drekkanaOf(at(9, 5));
    const empty = drekkanaOf(at(10, 25));
    const classical = drekkanaOf(at(7, 5));

    expect(observed.cell).toEqual({ classes: ["Nigala", "Kroora", "Chatushpada"], basis: "observed" });
    expect(empty.cell).toEqual({ classes: [], basis: "observed" });
    expect(classical.cell).toEqual({ classes: ["Sarpa"], basis: "classical" });
  });

  it("沒有資料的格子回傳 null，不猜", () => {
    const unknown = drekkanaOf(at(1, 5));

    expect(unknown).toEqual({ part: 1, cell: null });
  });

  it("表是 12 個星座各 3 格，其中 9 格沒有資料", () => {
    const cells = DREKKANA_CLASSES.flat();

    expect(DREKKANA_CLASSES.every((sign) => sign.length === 3)).toBe(true);
    expect(cells).toHaveLength(36);
    expect(cells.filter((cell) => cell === null)).toHaveLength(9);
    expect(cells.filter((cell) => cell?.basis === "classical")).toHaveLength(2);
  });
});

describe("第 22 Drekkana 與第 64 Navamsa", () => {
  it("分別是起算的第 8、第 4 個星座，超過雙魚就繞回牡羊", () => {
    const drekkana22 = nthRashiFrom(11, DREKKANA_22_PLACE);
    const navamsa64 = nthRashiFrom(11, NAVAMSA_64_PLACE);
    const sameSign = nthRashiFrom(5, 1);

    expect(drekkana22).toBe(6);
    expect(navamsa64).toBe(2);
    expect(sameSign).toBe(5);
  });
});
