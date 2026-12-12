// SPDX-License-Identifier: AGPL-3.0-only
// 宮位純函式的單元測試。
import { describe, expect, it } from "vitest";
import { cuspsAreOrdered, houseOfLongitude, isBeyondPolarLimit, resolveHouseSystem } from "./houses";

// 虛構的宮頭：第一宮從 350° 起，跨越 0° 牡羊，各宮不等寬
const CUSPS = [350, 15, 40, 75, 110, 140, 170, 195, 220, 255, 290, 320];

describe("落宮判定", () => {
  it("宮頭本身屬於這一宮，下一個宮頭屬於下一宮", () => {
    expect(houseOfLongitude(350, CUSPS)).toBe(1);
    expect(houseOfLongitude(14.999, CUSPS)).toBe(1);
    expect(houseOfLongitude(15, CUSPS)).toBe(2);
    expect(houseOfLongitude(319.999, CUSPS)).toBe(11);
    expect(houseOfLongitude(320, CUSPS)).toBe(12);
    expect(houseOfLongitude(349.999, CUSPS)).toBe(12);
  });

  it("跨越 0° 牡羊的宮位", () => {
    expect(houseOfLongitude(359.5, CUSPS)).toBe(1);
    expect(houseOfLongitude(0, CUSPS)).toBe(1);
    expect(houseOfLongitude(5, CUSPS)).toBe(1);
  });

  it("超出 0 到 360 的黃經會先正規化", () => {
    expect(houseOfLongitude(-10, CUSPS)).toBe(1);
    expect(houseOfLongitude(360 + 200, CUSPS)).toBe(8);
  });

  it("每個黃經都恰好落在一個宮位", () => {
    const counts = new Array<number>(13).fill(0);
    for (let lon = 0; lon < 360; lon += 0.5) counts[houseOfLongitude(lon, CUSPS)]++;
    expect(counts[0]).toBe(0);
    expect(counts.slice(1).reduce((a, b) => a + b, 0)).toBe(720);
    expect(counts.slice(1).every((n) => n > 0)).toBe(true);
  });
});

describe("宮頭順序檢查", () => {
  it("依黃道順序繞一圈的宮頭通過檢查", () => {
    expect(cuspsAreOrdered(CUSPS)).toBe(true);
  });

  it("順序顛倒、重複或數量不對的宮頭不通過", () => {
    expect(cuspsAreOrdered([...CUSPS].reverse())).toBe(false);
    expect(cuspsAreOrdered([350, 15, 15, 75, 110, 140, 170, 195, 220, 255, 290, 320])).toBe(false);
    expect(cuspsAreOrdered(CUSPS.slice(0, 11))).toBe(false);
  });
});

describe("高緯度的退路", () => {
  const OBLIQUITY = 23.44;

  it("極圈是 90° 減黃赤交角，南北半球都一樣", () => {
    expect(isBeyondPolarLimit(66.5, OBLIQUITY)).toBe(false);
    expect(isBeyondPolarLimit(66.56, OBLIQUITY)).toBe(true);
    expect(isBeyondPolarLimit(-66.5, OBLIQUITY)).toBe(false);
    expect(isBeyondPolarLimit(-70, OBLIQUITY)).toBe(true);
  });

  it("Placidus 與 Koch 在極圈內退回 Porphyry，其他宮位制不受影響", () => {
    expect(resolveHouseSystem("placidus", 25, OBLIQUITY)).toBe("placidus");
    expect(resolveHouseSystem("placidus", 69.7, OBLIQUITY)).toBe("porphyry");
    expect(resolveHouseSystem("koch", -78, OBLIQUITY)).toBe("porphyry");
    expect(resolveHouseSystem("wholeSign", 69.7, OBLIQUITY)).toBe("wholeSign");
    expect(resolveHouseSystem("equal", 69.7, OBLIQUITY)).toBe("equal");
    expect(resolveHouseSystem("regiomontanus", 69.7, OBLIQUITY)).toBe("regiomontanus");
  });
});
