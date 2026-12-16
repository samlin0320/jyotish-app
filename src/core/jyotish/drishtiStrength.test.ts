// SPDX-License-Identifier: AGPL-3.0-only
// Sphuta Drishti 的測試：分段公式的端點、特殊相位加成，以及參考站示範盤的數值。
import { describe, expect, it } from "vitest";
import { SEVEN } from "../constants";
import { DEMO_1990, DEMO_1997, DEMO_2000 } from "../testing/strengthDemos";
import { baseDrishti, drishtiPairs, sphutaDrishti } from "./drishtiStrength";
import { drishtiPinda, type SevenId } from "./shadbala";

const IDS = SEVEN as SevenId[];

describe("baseDrishti", () => {
  it("各分段的端點依序是 0、0、15、45、30、0、60、0", () => {
    // Arrange
    const angles = [0, 30, 60, 90, 120, 150, 180, 300];

    // Act
    const values = angles.map(baseDrishti);

    // Assert
    expect(values).toEqual([0, 0, 15, 45, 30, 0, 60, 0]);
  });

  it("300° 以後與 30° 以前都是 0，負的角距先換成 0 到 360", () => {
    expect(baseDrishti(359.9)).toBe(0);
    expect(baseDrishti(29.9)).toBe(0);
    expect(baseDrishti(-120)).toBe(baseDrishti(240));
  });
});

describe("sphutaDrishti", () => {
  it("沒有特殊相位的星只有一般相位值", () => {
    for (const id of ["sun", "moon", "mercury", "venus"] as SevenId[]) {
      for (const angle of [45, 75, 100, 130, 170, 250, 280]) expect(sphutaDrishti(id, angle)).toBe(baseDrishti(angle));
    }
  });

  it("火星在 90–120、210–240 加 15，區間含起點、不含終點", () => {
    expect(sphutaDrishti("mars", 100)).toBe(baseDrishti(100) + 15);
    expect(sphutaDrishti("mars", 210)).toBe(baseDrishti(210) + 15);
    expect(sphutaDrishti("mars", 120)).toBe(baseDrishti(120));
    expect(sphutaDrishti("mars", 240)).toBe(baseDrishti(240));
  });

  it("木星在 120–150、240–270 加 30", () => {
    expect(sphutaDrishti("jupiter", 130)).toBe(20 + 30);
    expect(sphutaDrishti("jupiter", 250)).toBe(25 + 30);
    expect(sphutaDrishti("jupiter", 200)).toBe(50);
  });

  it("土星在 60–90、270–300 加 45，加成後超過 60 也不截斷", () => {
    expect(sphutaDrishti("saturn", 80)).toBe(35 + 45);
    expect(sphutaDrishti("saturn", 280)).toBe(10 + 45);
    expect(sphutaDrishti("saturn", 80)).toBeGreaterThan(60);
  });

  it("以 60 為上限之後，與 Shadbala 的 Drik Bala 用的 drishtiPinda 完全相同", () => {
    for (const id of IDS) {
      for (let angle = 0; angle < 360; angle += 0.5) expect(Math.min(60, sphutaDrishti(id, angle))).toBeCloseTo(drishtiPinda(id, angle), 12);
    }
  });
});

describe("drishtiPairs", () => {
  it("每顆星依序看其餘六顆，共 42 筆，角距是被看的星減看的星", () => {
    // Act
    const pairs = drishtiPairs(DEMO_2000.longitudes);

    // Assert
    expect(pairs).toHaveLength(42);
    expect(pairs.slice(0, 6).map((p) => [p.from, p.to])).toEqual(IDS.slice(1).map((to) => ["sun", to]));
    expect(pairs.every((p) => p.from !== p.to)).toBe(true);
    const sunMoon = pairs[0];
    expect(sunMoon.angle).toBeCloseTo(261.8037 - 317.2078 + 360, 9);
  });

  it("2000-03-01 示範盤：角距與相位值和參考站一致", () => {
    // Arrange：參考站列的 [看的星, 被看的星, 角距, 強度]
    const expected: [SevenId, SevenId, number, number][] = [
      ["sun", "saturn", 61.372529, 16.372529],
      ["moon", "mars", 88.204336, 43.204336],
      ["mars", "moon", 271.795664, 14.102168],
      ["jupiter", "moon", 252.919925, 53.540038],
      ["saturn", "sun", 298.627471, 45.686265],
      ["saturn", "venus", 272.576055, 58.711972],
    ];

    // Act
    const pairs = drishtiPairs(DEMO_2000.longitudes);

    // Assert
    for (const [from, to, angle, strength] of expected) {
      const pair = pairs.find((p) => p.from === from && p.to === to)!;
      expect(pair.angle).toBeCloseTo(angle, 3);
      expect(pair.strength).toBeCloseTo(strength, 3);
    }
  });

  it("另外兩筆示範盤的木星、土星特殊相位也和參考站一致", () => {
    const of = (demo: typeof DEMO_1997, from: SevenId, to: SevenId) => drishtiPairs(demo.longitudes).find((p) => p.from === from && p.to === to)!.strength;

    expect(of(DEMO_1997, "jupiter", "venus")).toBeCloseTo(48.555951, 3);
    expect(of(DEMO_1997, "jupiter", "saturn")).toBeCloseTo(20.824973, 3);
    expect(of(DEMO_1990, "saturn", "sun")).toBeCloseTo(42.739679, 3);
    expect(of(DEMO_1990, "saturn", "jupiter")).toBeCloseTo(20.083795, 3);
  });
});
