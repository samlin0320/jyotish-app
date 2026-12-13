// SPDX-License-Identifier: AGPL-3.0-only
// 泛音盤的測試。
// 結構與算術用虛構的出生資料；「行星泛音」「年紀泛音」兩條規則是由參考站畫面歸納來的，
// 所以另外做樣本外驗證：規則由兩個資料點推出，再用沒有參與推導的資料點檢查。
import { beforeAll, describe, expect, it } from "vitest";
import { utcToJulianDay } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { norm360 } from "@/core/zodiac";
import { computeWesternChart } from "../chart";
import { DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import {
  HARMONIC_MULTIPLES,
  ageHarmonic,
  ageInYears,
  harmonicChart,
  harmonicLongitude,
  planetHarmonic,
} from "./harmonic";

let eph: WesternEphemeris;

beforeAll(async () => {
  eph = await createSwissWesternEphemeris();
}, 60_000);

/** 虛構的出生資料 */
const FICTIONAL: BirthInput = {
  localDateTime: "1991-07-18T09:25",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 24.1477,
  longitude: 120.6736,
};

describe("泛音黃經", () => {
  it("倍數 1 的泛音盤與本命位置相同", () => {
    expect(harmonicLongitude(217.4, 1)).toBeCloseTo(217.4, 10);
  });

  it("乘以倍數後折回 0 到 360", () => {
    expect(harmonicLongitude(30, 4)).toBeCloseTo(120, 10);
    expect(harmonicLongitude(100, 5)).toBeCloseTo(140, 10);
    expect(harmonicLongitude(350, 7)).toBeCloseTo(290, 10); // 2450 − 2160
  });

  it("倍數泛音的可選值與參考站畫面一致", () => {
    expect([...HARMONIC_MULTIPLES]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 20, 40, 60]);
  });
});

describe("泛音盤", () => {
  it("倍數 1 時每個點都回到本命位置", () => {
    const natal = computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
    const h1 = harmonicChart(natal, 1);
    expect(h1.points).toHaveLength(natal.points.length);
    for (const p of h1.points) {
      const source = natal.points.find((x) => x.id === p.id);
      expect(source).toBeDefined();
      expect(p.longitude).toBeCloseTo(source!.longitude, 9);
      expect(p.sign).toBe(source!.sign);
    }
  });

  it("每個點的黃經都是本命黃經乘以倍數", () => {
    const natal = computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
    const h5 = harmonicChart(natal, 5);
    for (const p of h5.points) {
      const source = natal.points.find((x) => x.id === p.id)!;
      expect(p.longitude).toBeCloseTo(norm360(source.longitude * 5), 9);
      expect(p.speed).toBeCloseTo(source.speed * 5, 9);
    }
  });

  it("不給宮位，因為參考站的宮位算法無法確認", () => {
    const natal = computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
    expect(natal.houses).not.toBeNull();
    const h7 = harmonicChart(natal, 7);
    expect(h7.houses).toBeNull();
    for (const p of h7.points) {
      expect(p.house).toBeNull();
      expect(p.rulesHouses).toEqual([]);
    }
  });

  it("相位以泛音位置重算，不是沿用本命相位", () => {
    const natal = computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
    const h5 = harmonicChart(natal, 5);
    for (const a of h5.aspects) {
      const pa = h5.points.find((p) => p.id === a.a)!;
      const pb = h5.points.find((p) => p.id === a.b)!;
      const diff = Math.abs(norm360(pa.longitude - pb.longitude));
      const separation = diff > 180 ? 360 - diff : diff;
      expect(separation).toBeCloseTo(a.separation, 6);
    }
  });

  it("星座與廟旺陷弱依泛音位置重判", () => {
    const natal = computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
    const h3 = harmonicChart(natal, 3);
    for (const p of h3.points) {
      expect(p.sign).toBe(Math.floor(p.longitude / 30));
      expect(p.degree).toBeCloseTo(p.longitude - p.sign * 30, 9);
    }
  });
});

describe("行星泛音（規則由參考站畫面歸納）", () => {
  it("倍數與黃經可以互相還原", () => {
    for (const longitude of [0, 45.5, 180, 299.99, 359.9]) {
      expect((planetHarmonic(longitude) - 1) * 360).toBeCloseTo(longitude, 9);
    }
  });

  // 推導用的資料點只有太陽 1.9474 與月亮 1.7935（2026-12-13 觀察）。
  // 樣本外：同一張示範盤的水星 1.9490、金星 1.8750、火星 1.0385 沒有參與推導。
  // 以本程式的星曆算 2000-03-01 16:30（東八區）的黃經，四顆都落在畫面四位小數能分辨的範圍（±0.018°）內。
  it("樣本外：水星、金星、火星的倍數也符合 1 + 黃經/360", () => {
    const jd = utcToJulianDay(Date.UTC(2000, 2, 1, 8, 30));
    const observed: Record<string, number> = { sun: 1.9474, mercury: 1.949, venus: 1.875, mars: 1.0385 };
    for (const [id, multiple] of Object.entries(observed)) {
      const longitude = eph.body(jd, id as "sun").longitude;
      expect(planetHarmonic(longitude)).toBeCloseTo(multiple, 3);
    }
  });
});

describe("年紀泛音（規則由參考站畫面歸納）", () => {
  const BIRTH = Date.UTC(2000, 2, 1);
  const TARGET = Date.UTC(2026, 11, 13, 20, 50);

  // 參考站示範盤 2000-03-01 生，2026-12-13 顯示「泛音年紀+1：27.7863」。
  it("重現參考站示範盤的 27.7863", () => {
    expect(ageHarmonic(BIRTH, TARGET, "anniversary")).toBeCloseTo(27.7863, 4);
  });

  // 樣本外：同一頁在 20:50 與 21:46 兩次觀察都顯示 27.7863，
  // 所以算法不看時刻。任何用實際經過時間的算法都會在這一小時內變動。
  it("樣本外：同一天不同時刻得到相同的倍數", () => {
    const later = Date.UTC(2026, 11, 13, 21, 46);
    expect(ageHarmonic(BIRTH, later, "anniversary")).toBeCloseTo(
      ageHarmonic(BIRTH, TARGET, "anniversary"),
      10,
    );
    // 精確年齡則會隨時刻改變，可見兩者確實不同
    expect(ageHarmonic(BIRTH, later, "exact")).not.toBeCloseTo(ageHarmonic(BIRTH, TARGET, "exact"), 5);
  });

  it("生日當天剛好是整數歲", () => {
    expect(ageInYears(Date.UTC(1990, 5, 10), Date.UTC(2020, 5, 10), "anniversary")).toBeCloseTo(30, 10);
    expect(ageInYears(Date.UTC(1990, 5, 10), Date.UTC(2020, 5, 9), "anniversary")).toBeLessThan(30);
  });

  it("生日年含閏日時分母是 366 天", () => {
    // 2019-03-01 到 2020-03-01 之間有 2020-02-29
    const birth = Date.UTC(1980, 2, 1);
    const target = Date.UTC(2019, 2, 2);
    expect(ageInYears(birth, target, "anniversary")).toBeCloseTo(39 + 1 / 366, 10);
  });

  it("精確年齡以儒略年換算", () => {
    const birth = Date.UTC(2000, 0, 1);
    const target = birth + 365.25 * 86_400_000;
    expect(ageInYears(birth, target, "exact")).toBeCloseTo(1, 10);
  });
});
