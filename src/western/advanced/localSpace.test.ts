// SPDX-License-Identifier: AGPL-3.0-only
// 地平占星的測試。基準值是球面三角本身可以手算出來的特例（二分點、過子午線、天極），
// 不是從別的軟體抄來的數字。出生資料都是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import { utcToJulianDay } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import { DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import {
  DEFAULT_AZIMUTH_ORB,
  azimuthAspects,
  compassName,
  eclipticToEquatorial,
  equatorialToHorizontal,
  localSiderealTimeFromMc,
  localSpacePositions,
} from "./localSpace";

let eph: WesternEphemeris;

beforeAll(async () => {
  eph = await createSwissWesternEphemeris();
}, 60_000);

/** 二十一世紀初的黃赤交角，約 23.44° */
const OBLIQUITY = 23.44;

/** 虛構的出生資料：白天出生 */
const DAYTIME: BirthInput = {
  localDateTime: "1991-07-18T09:25",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 24.1477,
  longitude: 120.6736,
};
/** 同一天夜裡 */
const NIGHTTIME: BirthInput = { ...DAYTIME, localDateTime: "1991-07-18T23:40" };

describe("黃道換赤道", () => {
  it("春分點與秋分點落在赤道上", () => {
    expect(eclipticToEquatorial(0, 0, OBLIQUITY).declination).toBeCloseTo(0, 9);
    expect(eclipticToEquatorial(0, 0, OBLIQUITY).rightAscension).toBeCloseTo(0, 9);
    expect(eclipticToEquatorial(180, 0, OBLIQUITY).declination).toBeCloseTo(0, 9);
    expect(eclipticToEquatorial(180, 0, OBLIQUITY).rightAscension).toBeCloseTo(180, 9);
  });

  it("夏至點與冬至點的赤緯等於黃赤交角", () => {
    const summer = eclipticToEquatorial(90, 0, OBLIQUITY);
    expect(summer.declination).toBeCloseTo(OBLIQUITY, 9);
    expect(summer.rightAscension).toBeCloseTo(90, 9);
    const winter = eclipticToEquatorial(270, 0, OBLIQUITY);
    expect(winter.declination).toBeCloseTo(-OBLIQUITY, 9);
    expect(winter.rightAscension).toBeCloseTo(270, 9);
  });

  it("黃緯不為零時赤緯跟著變", () => {
    expect(eclipticToEquatorial(0, 5, OBLIQUITY).declination).toBeCloseTo(5 * Math.cos((OBLIQUITY * Math.PI) / 180), 2);
  });
});

describe("赤道換地平", () => {
  it("過子午線（時角 0）時在正南，高度是 90 減去緯度差", () => {
    const here = equatorialToHorizontal({ rightAscension: 0, declination: 10 }, 0, 40);
    expect(here.azimuth).toBeCloseTo(180, 9);
    expect(here.altitude).toBeCloseTo(90 - (40 - 10), 9);
  });

  it("赤緯高於觀測地緯度時過子午線在正北", () => {
    const here = equatorialToHorizontal({ rightAscension: 0, declination: 60 }, 0, 40);
    expect(here.azimuth).toBeCloseTo(0, 9);
    expect(here.altitude).toBeCloseTo(90 - (60 - 40), 9);
  });

  it("赤道上的觀測者看時角 90° 的赤道天體在正西的地平線上", () => {
    const here = equatorialToHorizontal({ rightAscension: 0, declination: 0 }, 90, 0);
    expect(here.azimuth).toBeCloseTo(270, 9);
    expect(here.altitude).toBeCloseTo(0, 9);
  });

  it("時角為負（東邊）時在正東", () => {
    const here = equatorialToHorizontal({ rightAscension: 90, declination: 0 }, 0, 0);
    expect(here.azimuth).toBeCloseTo(90, 9);
  });

  it("接近天極的天體高度在觀測地緯度上下一度內繞行", () => {
    // 赤緯 89° 的天體離天極 1°，所以一天之內高度在緯度 ±1° 之間繞，不會剛好等於緯度
    for (const lst of [0, 60, 123, 250, 330]) {
      const here = equatorialToHorizontal({ rightAscension: 0, declination: 89 }, lst, 45);
      expect(Math.abs(here.altitude - 45)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it("北回歸線上夏至正午太陽過天頂", () => {
    const sun = eclipticToEquatorial(90, 0, OBLIQUITY);
    const here = equatorialToHorizontal(sun, sun.rightAscension, OBLIQUITY);
    expect(here.altitude).toBeCloseTo(90, 6);
  });
});

describe("地方恆星時", () => {
  it("等於天頂的赤經", () => {
    expect(localSiderealTimeFromMc(90, OBLIQUITY)).toBeCloseTo(90, 9);
    expect(localSiderealTimeFromMc(0, OBLIQUITY)).toBeCloseTo(0, 9);
  });
});

describe("羅盤方位", () => {
  it("把方位角說成十六方位", () => {
    expect(compassName(0)).toBe("北");
    expect(compassName(90)).toBe("東");
    expect(compassName(180)).toBe("南");
    expect(compassName(270)).toBe("西");
    expect(compassName(359)).toBe("北");
  });
});

describe("方位相位", () => {
  it("方位角相差 90° 是四分相", () => {
    const points = [
      { id: "sun" as const, longitude: 0, azimuth: 10, altitude: 0 },
      { id: "moon" as const, longitude: 0, azimuth: 100, altitude: 0 },
    ];
    const aspects = azimuthAspects(points, DEFAULT_AZIMUTH_ORB);
    expect(aspects).toHaveLength(1);
    expect(aspects[0].type).toBe("square");
    expect(aspects[0].orb).toBeCloseTo(0, 9);
  });

  it("超出容許度就不算", () => {
    const points = [
      { id: "sun" as const, longitude: 0, azimuth: 0, altitude: 0 },
      { id: "moon" as const, longitude: 0, azimuth: 40, altitude: 0 },
    ];
    expect(azimuthAspects(points, DEFAULT_AZIMUTH_ORB)).toHaveLength(0);
  });
});

describe("與本命盤的日夜判定互相印證", () => {
  const positionsFor = (birth: BirthInput) => {
    const chart = computeWesternChart(birth, DEFAULT_WESTERN_SETTINGS, eph);
    const obliquity = chart.meta.obliquity;
    const lst = localSiderealTimeFromMc(chart.houses!.mc, obliquity);
    const points = chart.points
      .filter((p) => p.kind === "planet")
      .map((p) => ({ id: p.id, longitude: p.longitude, latitude: p.latitude }));
    return { chart, positions: localSpacePositions(points, lst, birth.latitude, obliquity) };
  };

  it("白天出生時太陽在地平線上", () => {
    const { chart, positions } = positionsFor(DAYTIME);
    expect(chart.day.isDayChart).toBe(true);
    expect(positions.find((p) => p.id === "sun")!.altitude).toBeGreaterThan(0);
  });

  it("夜裡出生時太陽在地平線下", () => {
    const { chart, positions } = positionsFor(NIGHTTIME);
    expect(chart.day.isDayChart).toBe(false);
    expect(positions.find((p) => p.id === "sun")!.altitude).toBeLessThan(0);
  });

  it("上升點在正東、天頂在正南附近（北半球）", () => {
    const chart = computeWesternChart(DAYTIME, DEFAULT_WESTERN_SETTINGS, eph);
    const obliquity = chart.meta.obliquity;
    const lst = localSiderealTimeFromMc(chart.houses!.mc, obliquity);
    const [asc, mc] = localSpacePositions(
      [
        { id: "asc", longitude: chart.houses!.ascendant, latitude: 0 },
        { id: "mc", longitude: chart.houses!.mc, latitude: 0 },
      ],
      lst,
      DAYTIME.latitude,
      obliquity,
    );
    // 上升點依定義就在東方地平線上
    expect(asc.altitude).toBeCloseTo(0, 6);
    expect(asc.azimuth).toBeGreaterThan(0);
    expect(asc.azimuth).toBeLessThan(180);
    // 天頂在子午線上；北回歸線以北的觀測地看到的是正南
    expect(mc.azimuth).toBeCloseTo(180, 4);
  });

  it("日出前後太陽的方位角在東邊", () => {
    const jd = utcToJulianDay(Date.UTC(1991, 6, 18, 21, 30)); // 當地 7-19 05:30
    const chart = computeWesternChart({ ...DAYTIME, localDateTime: "1991-07-19T05:30" }, DEFAULT_WESTERN_SETTINGS, eph);
    expect(chart.meta.julianDay).toBeCloseTo(jd, 6);
    const obliquity = chart.meta.obliquity;
    const lst = localSiderealTimeFromMc(chart.houses!.mc, obliquity);
    const sun = chart.points.find((p) => p.id === "sun")!;
    const [here] = localSpacePositions([{ id: "sun", longitude: sun.longitude, latitude: sun.latitude }], lst, DAYTIME.latitude, obliquity);
    expect(here.azimuth).toBeGreaterThan(45);
    expect(here.azimuth).toBeLessThan(110);
  });
});
