// SPDX-License-Identifier: AGPL-3.0-only
// 凶星凶宮的測試。本命盤都是手工組出來的虛構資料，預期值可以直接從宮頭與黃經心算出來。
import { beforeAll, describe, expect, it } from "vitest";
import type { BirthInput } from "@/core/types";
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { computeWesternChart, essentialDignityOf } from "./chart";
import { DEFAULT_WESTERN_SETTINGS, PLANETS } from "./constants";
import type { WesternEphemeris } from "./ephemeris";
import { houseOfLongitude } from "./houses";
import {
  MALEFIC_HOUSES,
  MALEFIC_PLANETS,
  houseRoles,
  housesRuledBy,
  maleficDebilities,
  maleficPointSet,
  maleficReport,
  ruledSigns,
  signRulers,
} from "./malefic";
import { createSwissWesternEphemeris } from "./swissWestern";
import type { HouseSystemId, PlanetId, PointPosition, WesternChart } from "./types";

/** 預設把十顆星都放在第一到第六宮（整宮制、上升牡羊 0 度時），不會碰到第八宮 */
const AWAY: Record<PlanetId, number> = {
  sun: 5,
  moon: 35,
  mercury: 65,
  venus: 95,
  mars: 125,
  jupiter: 155,
  saturn: 160,
  uranus: 42,
  neptune: 72,
  pluto: 102,
};

/** 手工組一張本命盤；cusps 為 null 代表出生時間不明 */
function handmade(
  cusps: number[] | null,
  placed: Partial<Record<PlanetId, number>> = {},
  used: HouseSystemId = "wholeSign",
): WesternChart {
  const longitudes = { ...AWAY, ...placed };
  const points: PointPosition[] = PLANETS.map((id) => {
    const longitude = norm360(longitudes[id]);
    const sign = rashiOf(longitude);
    return {
      id,
      kind: "planet",
      longitude,
      latitude: 0,
      speed: 1,
      sign,
      degree: degreeInRashi(longitude),
      house: cusps ? houseOfLongitude(longitude, cusps) : null,
      retrograde: false,
      dignity: essentialDignityOf(id, sign),
      rulesHouses: [],
    };
  });
  return {
    meta: {
      engineVersion: "test",
      ephemeris: "handmade",
      ephemerisVersion: "0",
      zodiac: "tropical",
      node: "mean",
      orbs: DEFAULT_WESTERN_SETTINGS.orbs,
      utc: 0,
      julianDay: 2_440_587.5,
      utcOffsetMinutes: 0,
      obliquity: 23.44,
      warnings: [],
    },
    points,
    houses: cusps
      ? {
          requested: used,
          used,
          cusps: cusps.map((longitude, i) => ({
            house: i + 1,
            longitude,
            sign: rashiOf(longitude),
            degree: degreeInRashi(longitude),
          })),
          ascendant: cusps[0],
          mc: cusps[9],
          vertex: 0,
        }
      : null,
    aspects: [],
    day: { sunrise: null, sunset: null, isDayChart: null, dayRuler: null, hourRuler: null },
  };
}

/** 上升牡羊 0 度的整宮制：第 n 宮就是第 n 個星座，第八宮是天蠍 */
const ARIES_RISING = Array.from({ length: 12 }, (_, i) => i * 30);

/**
 * 不等宮：第八宮從 200 度（天秤 20 度）到 245 度（射手 5 度），整個天蠍被包在裡面。
 * 陣列依序是第 1 到第 12 宮頭；其餘宮頭只要依序排一圈即可。
 */
const UNEQUAL = [20, 65, 95, 120, 145, 170, 185, 200, 245, 300, 325, 350];

describe("宮主星", () => {
  it("古典守護星在前，火星、木星、土星的星座另外搭配冥王星、海王星、天王星", () => {
    expect(signRulers(0)).toEqual(["mars", "pluto"]);
    expect(signRulers(2)).toEqual(["mercury"]);
    expect(signRulers(4)).toEqual(["sun"]);
    expect(signRulers(9)).toEqual(["saturn", "uranus"]);
    expect(signRulers(11)).toEqual(["jupiter", "neptune"]);
  });

  it("水星看雙子與處女，金星看金牛與天秤", () => {
    expect(ruledSigns("mercury")).toEqual([2, 5]);
    expect(ruledSigns("venus")).toEqual([1, 6]);
    expect(ruledSigns("pluto")).toEqual([0, 7]);
    expect(ruledSigns("sun")).toEqual([4]);
  });

  it("天生的凶星是火星、土星、天王星、海王星、冥王星", () => {
    expect(MALEFIC_PLANETS).toEqual(["mars", "saturn", "uranus", "neptune", "pluto"]);
    expect(MALEFIC_HOUSES).toEqual([3, 6, 8, 12]);
  });
});

/**
 * 仿照使用者範例盤的型態組出來的虛構盤（上升水瓶）：
 *   整宮制第八宮是處女，宮內沒有星，八宮主是水星；
 *   水星在天蠍，同星座還有太陽與冥王星；
 *   天王星在天秤 7 度：整宮制算第九宮，不等宮制的第八宮（158 到 188.6 度）裡；
 *   金星在天秤 9 度，已經過了第九宮宮頭；火星在巨蟹入弱。
 */
const SAMPLE_WHOLE = Array.from({ length: 12 }, (_, i) => (300 + i * 30) % 360);
const SAMPLE_UNEQUAL = [309, 338, 8.6, 40.7, 72.9, 102.6, 129, 158, 188.6, 220.7, 252.9, 282.6];
const SAMPLE: Partial<Record<PlanetId, number>> = {
  sun: 216,
  moon: 50,
  mercury: 235,
  venus: 189,
  mars: 113,
  jupiter: 66,
  saturn: 257,
  uranus: 187,
  neptune: 285,
  pluto: 227,
};

describe("範例型態的盤", () => {
  const report = maleficReport(
    handmade(SAMPLE_WHOLE, SAMPLE),
    handmade(SAMPLE_UNEQUAL, SAMPLE, "placidus"),
  );

  it("凶星剛好是太陽、水星、火星、天王星、冥王星", () => {
    expect(report.planets.map((p) => p.id)).toEqual(["sun", "mercury", "mars", "uranus", "pluto"]);
  });

  it("每一顆的理由", () => {
    const reasons = Object.fromEntries(report.planets.map((p) => [p.id, p.reasons]));
    expect(reasons.mercury).toEqual([{ kind: "eighthRuler", sign: 5 }]);
    expect(reasons.uranus).toEqual([{ kind: "inEighth", system: "placidus" }]);
    expect(reasons.sun).toEqual([{ kind: "besideRuler", ruler: "mercury", sign: 7 }]);
    expect(reasons.pluto).toEqual([{ kind: "besideRuler", ruler: "mercury", sign: 7 }]);
    expect(reasons.mars).toEqual([{ kind: "fall", sign: 3 }]);
  });

  it("報告裡列出每條規則的依據", () => {
    expect(report.eighthSign).toBe(5);
    expect(report.eighthRulers).toEqual([
      { planet: "mercury", sign: 7, naturalMalefic: false, beside: ["sun", "pluto"] },
    ]);
    expect(report.occupantSystem).toBe("placidus");
    expect(report.occupantCuspSign).toBe(5);
    expect(report.occupants).toEqual(["uranus"]);
    expect(report.debilities).toEqual([{ planet: "mars", sign: 3, state: "fall" }]);
    expect(maleficPointSet(report)).toEqual(new Set(["sun", "mercury", "mars", "uranus", "pluto"]));
  });

  it("命主星與凶宮主星用宮頭的星座找", () => {
    const roles = houseRoles(handmade(SAMPLE_UNEQUAL, SAMPLE, "placidus"))!;
    expect(roles.cuspSigns).toEqual([10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(roles.chartRulers).toEqual(["saturn", "uranus"]);
    expect(roles.rulers[7]).toEqual(["mercury"]);
    expect(roles.maleficHouseRulers).toEqual(["moon", "mercury", "mars", "saturn", "uranus", "pluto"]);
    expect(housesRuledBy(roles, "mercury")).toEqual([5, 8]);
    expect(housesRuledBy(roles, "mars")).toEqual([3, 10]);
    expect(housesRuledBy(roles, "saturn")).toEqual([1, 12]);
    expect(housesRuledBy(roles, "asc")).toEqual([]);
    expect(housesRuledBy(null, "mars")).toEqual([]);
  });
});

describe("規則 1：八宮主（整宮制）", () => {
  it("第八宮是天蠍時，火星與冥王星都是八宮主，本身也是凶星", () => {
    const report = maleficReport(handmade(ARIES_RISING), handmade(ARIES_RISING, {}, "placidus"));
    expect(report.eighthSign).toBe(7);
    expect(report.eighthRulers.map((r) => [r.planet, r.naturalMalefic])).toEqual([
      ["mars", true],
      ["pluto", true],
    ]);
  });

  it("八宮裡有星時，八宮主照樣算", () => {
    const placed = { moon: 215 };
    const report = maleficReport(handmade(ARIES_RISING, placed), handmade(ARIES_RISING, placed, "placidus"));
    const ids = report.planets.map((p) => p.id);
    expect(ids).toContain("mars");
    expect(ids).toContain("moon");
  });

  it("八宮主看整宮制，不看不等宮制的宮頭", () => {
    // 不等宮制第八宮宮頭在天秤 20 度，整宮制的第八宮是天蠍
    const report = maleficReport(handmade(ARIES_RISING), handmade(UNEQUAL, {}, "placidus"));
    expect(report.eighthSign).toBe(7);
    expect(report.occupantCuspSign).toBe(6);
    expect(report.eighthRulers.map((r) => r.planet)).toEqual(["mars", "pluto"]);
  });
});

describe("規則 1-1：落在第八宮的星看不等宮制", () => {
  it("只在整宮制第八宮、不在不等宮制第八宮的星不算", () => {
    // 木星在天秤 25 度：不等宮制第八宮（200 到 245 度）裡，整宮制是第七宮
    // 月亮在射手 10 度（250 度）：兩邊都不在第八宮
    const placed = { jupiter: 205, moon: 250 };
    const report = maleficReport(handmade(ARIES_RISING, placed), handmade(UNEQUAL, placed, "placidus"));
    expect(report.occupants).toEqual(["jupiter"]);
    expect(report.planets.find((p) => p.id === "jupiter")!.reasons).toEqual([
      { kind: "inEighth", system: "placidus" },
    ]);
    expect(report.planets.some((p) => p.id === "moon")).toBe(false);
  });

  it("Placidus 算不出來而退回別的宮位制時，記下實際用的那一種", () => {
    const placed = { jupiter: 205 };
    const report = maleficReport(handmade(ARIES_RISING, placed), handmade(UNEQUAL, placed, "porphyry"));
    expect(report.occupantSystem).toBe("porphyry");
    expect(report.planets.find((p) => p.id === "jupiter")!.reasons).toEqual([
      { kind: "inEighth", system: "porphyry" },
    ]);
  });
});

describe("規則 2：和八宮主同星座的星", () => {
  it("不是天生凶星的也算，八宮主自己不重複算", () => {
    // 八宮主火星在獅子 5 度，金星在獅子 20 度；冥王星在巨蟹，旁邊沒有別的星
    const placed = { mars: 125, venus: 140, pluto: 102 };
    const report = maleficReport(handmade(ARIES_RISING, placed), handmade(ARIES_RISING, placed, "placidus"));
    expect(report.eighthRulers).toEqual([
      { planet: "mars", sign: 4, naturalMalefic: true, beside: ["venus"] },
      { planet: "pluto", sign: 3, naturalMalefic: true, beside: [] },
    ]);
    expect(report.planets.find((p) => p.id === "venus")!.reasons).toEqual([
      { kind: "besideRuler", ruler: "mars", sign: 4 },
    ]);
  });
});

describe("規則 3：火星、土星的落陷與入弱", () => {
  const state = (planet: PlanetId, longitude: number) =>
    maleficDebilities(handmade(ARIES_RISING, { [planet]: longitude })).find((d) => d.planet === planet)?.state;

  it("火星：天秤、金牛落陷，巨蟹入弱", () => {
    expect(state("mars", 185)).toBe("detriment");
    expect(state("mars", 35)).toBe("detriment");
    expect(state("mars", 95)).toBe("fall");
    expect(state("mars", 5)).toBeUndefined();
    expect(state("mars", 275)).toBeUndefined();
  });

  it("土星：巨蟹、獅子落陷，牡羊入弱", () => {
    expect(state("saturn", 95)).toBe("detriment");
    expect(state("saturn", 125)).toBe("detriment");
    expect(state("saturn", 5)).toBe("fall");
    expect(state("saturn", 275)).toBeUndefined();
    expect(state("saturn", 185)).toBeUndefined();
  });

  it("只看火星與土星", () => {
    // 金星在處女入弱，不在這條規則裡
    expect(maleficDebilities(handmade(ARIES_RISING, { venus: 155 }))).toEqual([]);
  });
});

describe("出生時間不明", () => {
  it("沒有宮位時只剩規則 3", () => {
    const none = handmade(null, { mars: 185 });
    const report = maleficReport(none, none);
    expect(report.eighthSign).toBeNull();
    expect(report.eighthRulers).toEqual([]);
    expect(report.occupantSystem).toBeNull();
    expect(report.occupants).toEqual([]);
    expect(report.planets).toEqual([{ id: "mars", reasons: [{ kind: "detriment", sign: 6 }] }]);
    expect(houseRoles(none)).toBeNull();
  });
});

describe("用真的星曆算一張虛構的盤", () => {
  let eph: WesternEphemeris;
  /** 虛構的出生資料：1980-06-15 09:30，台北 */
  const BIRTH: BirthInput = {
    localDateTime: "1980-06-15T09:30",
    timePrecision: "exact",
    tzId: "Asia/Taipei",
    latitude: 25.0375,
    longitude: 121.5637,
  };

  beforeAll(async () => {
    eph = await createSwissWesternEphemeris();
  });

  it("八宮主、八宮內的星、旁星都對得上盤面", () => {
    const whole = computeWesternChart(BIRTH, { ...DEFAULT_WESTERN_SETTINGS, houseSystem: "wholeSign" }, eph);
    const placidus = computeWesternChart(BIRTH, { ...DEFAULT_WESTERN_SETTINGS, houseSystem: "placidus" }, eph);
    const report = maleficReport(whole, placidus);
    const signOf = (id: PlanetId) => whole.points.find((p) => p.id === id)!.sign;
    expect(report.eighthSign).toBe((rashiOf(whole.houses!.ascendant) + 7) % 12);
    expect(report.eighthRulers.map((r) => r.planet)).toEqual(signRulers(report.eighthSign!));
    expect(report.occupantSystem).toBe("placidus");
    for (const id of report.occupants) expect(placidus.points.find((p) => p.id === id)!.house).toBe(8);
    for (const r of report.eighthRulers) {
      expect(r.sign).toBe(signOf(r.planet));
      for (const id of r.beside) expect(signOf(id)).toBe(r.sign);
    }
  });
});
