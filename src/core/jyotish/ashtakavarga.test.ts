// SPDX-License-Identifier: AGPL-3.0-only
// 八分點的測試。盤面資料全部是虛構的星座位置。
import { describe, expect, it } from "vitest";
import {
  BAV_TOTALS,
  BENEFIC_PLACES,
  SAV_TOTAL,
  SOURCES,
  ashtakavargaOf,
  bhinnashtakavarga,
  computeAshtakavarga,
  type AshtakavargaPositions,
} from "./ashtakavarga";
import type { ChartFacts } from "../types";

/** 虛構盤：太陽牡羊、月亮金牛、火星摩羯、水星雙魚、木星巨蟹、金星雙魚、土星天秤、上升獅子 */
const SAMPLE: AshtakavargaPositions = {
  sun: 0,
  moon: 1,
  mars: 9,
  mercury: 11,
  jupiter: 3,
  venus: 11,
  saturn: 6,
  lagna: 4,
};

/** 可重現的亂數（線性同餘），用來產生多組虛構位置 */
function pseudoRandomPositions(seed: number): AshtakavargaPositions {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * 12);
  };
  return Object.fromEntries(SOURCES.map((source) => [source, next()])) as AshtakavargaPositions;
}

describe("Parashara 貢獻表", () => {
  it("每一格的宮位都在 1 到 12 之間、由小到大且不重複", () => {
    for (const target of SOURCES) {
      for (const source of SOURCES) {
        const places = BENEFIC_PLACES[target][source];
        expect(places.length).toBeGreaterThan(0);
        places.forEach((place, i) => {
          expect(place).toBeGreaterThanOrEqual(1);
          expect(place).toBeLessThanOrEqual(12);
          if (i > 0) expect(place).toBeGreaterThan(places[i - 1]);
        });
      }
    }
  });

  it("各對象的總點數：太陽 48、月亮 49、火星 39、水星 54、木星 56、金星 52、土星 39、上升 49", () => {
    const totals = Object.fromEntries(
      SOURCES.map((target) => [target, SOURCES.reduce((sum, source) => sum + BENEFIC_PLACES[target][source].length, 0)]),
    );
    expect(totals).toEqual({ sun: 48, moon: 49, mars: 39, mercury: 54, jupiter: 56, venus: 52, saturn: 39, lagna: 49 });
    expect(totals).toEqual(BAV_TOTALS);
  });

  it("有流派差異的兩格採 BPHS 的寫法", () => {
    expect(BENEFIC_PLACES.moon.jupiter).toEqual([1, 2, 4, 7, 8, 10, 11]);
    expect(BENEFIC_PLACES.venus.mars).toEqual([3, 4, 6, 9, 11, 12]);
  });

  it("七曜的總點數相加是 337", () => {
    const seven = SOURCES.filter((target) => target !== "lagna");
    expect(seven.reduce((sum, target) => sum + BAV_TOTALS[target], 0)).toBe(SAV_TOTAL);
  });
});

describe("八分點計算", () => {
  it("不論位置如何，各星 BAV 總和與 SAV 總和都不變", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const result = computeAshtakavarga(pseudoRandomPositions(seed));
      for (const row of result.bav) {
        expect(row.total).toBe(BAV_TOTALS[row.target]);
        expect(row.points).toHaveLength(12);
        row.points.forEach((p, rashi) => {
          expect(p).toBeGreaterThanOrEqual(0);
          expect(p).toBeLessThanOrEqual(8);
          expect(row.contributors[rashi]).toHaveLength(p);
        });
      }
      expect(result.savTotal).toBe(SAV_TOTAL);
      expect(result.sav.reduce((a, b) => a + b, 0)).toBe(SAV_TOTAL);
    }
  });

  it("SAV 是七曜 BAV 的逐星座總和，不含上升的那一張", () => {
    const result = computeAshtakavarga(SAMPLE);
    for (let rashi = 0; rashi < 12; rashi++) {
      const sum = result.bav.filter((row) => row.target !== "lagna").reduce((s, row) => s + row.points[rashi], 0);
      expect(result.sav[rashi]).toBe(sum);
    }
  });

  it("整張盤轉幾個星座，點數就跟著轉幾個星座", () => {
    const base = computeAshtakavarga(SAMPLE);
    for (const shift of [1, 5, 11]) {
      const moved = Object.fromEntries(SOURCES.map((s) => [s, (SAMPLE[s] + shift) % 12])) as AshtakavargaPositions;
      const result = computeAshtakavarga(moved);
      for (let rashi = 0; rashi < 12; rashi++) {
        expect(result.sav[(rashi + shift) % 12]).toBe(base.sav[rashi]);
        result.bav.forEach((row, i) => expect(row.points[(rashi + shift) % 12]).toBe(base.bav[i].points[rashi]));
      }
    }
  });

  it("虛構盤的太陽 BAV（手算）", () => {
    // 手算過程：把八個參照點各自的吉位換成星座後逐座計數。
    //   太陽（牡羊）1,2,4,7,8,9,10,11 → 牡羊 金牛 巨蟹 天秤 天蠍 射手 摩羯 水瓶
    //   月亮（金牛）3,6,10,11         → 巨蟹 天秤 水瓶 雙魚
    //   火星（摩羯）1,2,4,7,8,9,10,11 → 摩羯 水瓶 牡羊 巨蟹 獅子 處女 天秤 天蠍
    //   水星（雙魚）3,5,6,9,10,11,12  → 金牛 巨蟹 獅子 天蠍 射手 摩羯 水瓶
    //   木星（巨蟹）5,6,9,11          → 天蠍 射手 雙魚 金牛
    //   金星（雙魚）6,7,12            → 獅子 處女 水瓶
    //   土星（天秤）1,2,4,7,8,9,10,11 → 天秤 天蠍 摩羯 牡羊 金牛 雙子 巨蟹 獅子
    //   上升（獅子）3,4,6,10,11,12    → 天秤 天蠍 摩羯 金牛 雙子 巨蟹
    const sun = bhinnashtakavarga("sun", SAMPLE);
    expect(sun.points).toEqual([3, 5, 2, 6, 4, 2, 5, 6, 3, 5, 5, 2]);
    expect(sun.total).toBe(48);
    expect(sun.contributors[0]).toEqual(["sun", "mars", "saturn"]);
    expect(sun.contributors[3]).toEqual(["sun", "moon", "mars", "mercury", "saturn", "lagna"]);
    expect(sun.contributors[11]).toEqual(["moon", "jupiter"]);
  });

  it("虛構盤的火星 BAV（手算）", () => {
    //   太陽（牡羊）3,5,6,10,11     → 雙子 獅子 處女 摩羯 水瓶
    //   月亮（金牛）3,6,11          → 巨蟹 天秤 雙魚
    //   火星（摩羯）1,2,4,7,8,10,11 → 摩羯 水瓶 牡羊 巨蟹 獅子 天秤 天蠍
    //   水星（雙魚）3,5,6,11        → 金牛 巨蟹 獅子 摩羯
    //   木星（巨蟹）6,10,11,12      → 射手 牡羊 金牛 雙子
    //   金星（雙魚）6,8,11,12       → 獅子 天秤 摩羯 水瓶
    //   土星（天秤）1,4,7,8,9,10,11 → 天秤 摩羯 牡羊 金牛 雙子 巨蟹 獅子
    //   上升（獅子）1,3,6,10,11     → 獅子 天秤 摩羯 金牛 雙子
    const mars = bhinnashtakavarga("mars", SAMPLE);
    expect(mars.points).toEqual([3, 4, 4, 4, 6, 1, 5, 1, 1, 6, 3, 1]);
    expect(mars.total).toBe(39);
  });
});

describe("從命盤取位置", () => {
  const grahas = (["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const).map((id) => ({
    id,
    rashi: id === "rahu" ? 2 : id === "ketu" ? 8 : SAMPLE[id],
  }));

  it("有上升時與直接給位置的結果相同，Rahu、Ketu 不影響結果", () => {
    const chart = { lagna: { rashi: SAMPLE.lagna }, grahas } as unknown as ChartFacts;
    expect(ashtakavargaOf(chart)).toEqual(computeAshtakavarga(SAMPLE));
  });

  it("出生時間不明（沒有上升）時不計算", () => {
    const chart = { lagna: null, grahas } as unknown as ChartFacts;
    expect(ashtakavargaOf(chart)).toBeNull();
  });
});
