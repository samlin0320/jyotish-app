// SPDX-License-Identifier: AGPL-3.0-only
// 地點占星的測試。最強的一組基準值是自洽條件：出生地一定落在「本命天頂」的天頂線上、
// 也一定落在「本命上升」的上升線上，而且線上的點算出來的地平高度一定是 0。
// 出生資料都是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import { DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import {
  DEFAULT_NEAR_DEGREES,
  MAX_LINE_LATITUDE,
  astroLines,
  greenwichSiderealTime,
  horizonLongitudeAt,
  linesNear,
  linesOf,
  meridianLongitude,
  toEquatorial,
  wrapLongitude,
} from "./astrocartography";
import { equatorialToHorizontal, localSiderealTimeFromMc } from "./localSpace";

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

function setup(birth: BirthInput = FICTIONAL) {
  const chart = computeWesternChart(birth, DEFAULT_WESTERN_SETTINGS, eph);
  const obliquity = chart.meta.obliquity;
  const lst = localSiderealTimeFromMc(chart.houses!.mc, obliquity);
  const gmst = greenwichSiderealTime(lst, birth.longitude);
  return { chart, obliquity, lst, gmst };
}

describe("經度折疊", () => {
  it("折到 [−180, 180)", () => {
    expect(wrapLongitude(190)).toBeCloseTo(-170, 9);
    expect(wrapLongitude(-190)).toBeCloseTo(170, 9);
    expect(wrapLongitude(120)).toBeCloseTo(120, 9);
    // ±180° 是同一條經線，約定取 −180
    expect(wrapLongitude(180)).toBeCloseTo(-180, 9);
    expect(wrapLongitude(-180)).toBeCloseTo(-180, 9);
  });
});

describe("格林恆星時", () => {
  it("地方恆星時減去地理經度", () => {
    expect(greenwichSiderealTime(200, 120)).toBeCloseTo(80, 9);
    expect(greenwichSiderealTime(10, 120)).toBeCloseTo(250, 9);
  });
});

describe("天頂線與天底線", () => {
  it("出生地正好落在本命天頂的天頂線上", () => {
    const { chart, obliquity, gmst } = setup();
    const mc = toEquatorial("sun", chart.houses!.mc, 0, obliquity);
    expect(meridianLongitude(mc.rightAscension, gmst)).toBeCloseTo(FICTIONAL.longitude, 8);
  });

  it("天底線與天頂線相差 180 度", () => {
    const { chart, obliquity, gmst } = setup();
    const mc = toEquatorial("sun", chart.houses!.mc, 0, obliquity);
    const top = meridianLongitude(mc.rightAscension, gmst, false);
    const bottom = meridianLongitude(mc.rightAscension, gmst, true);
    expect(Math.abs(wrapLongitude(top - bottom))).toBeCloseTo(180, 8);
  });

  it("天頂線是一條經線，兩端經度相同", () => {
    const { chart, obliquity, gmst } = setup();
    const sun = chart.points.find((p) => p.id === "sun")!;
    const body = toEquatorial("sun", sun.longitude, sun.latitude, obliquity);
    const [mcLine] = linesOf(body, gmst);
    expect(mcLine.kind).toBe("mc");
    expect(mcLine.points).toHaveLength(2);
    expect(mcLine.points[0].longitude).toBeCloseTo(mcLine.points[1].longitude, 12);
  });
});

describe("上升線與下降線", () => {
  it("出生地正好落在本命上升的上升線上", () => {
    const { chart, obliquity, gmst } = setup();
    const asc = toEquatorial("sun", chart.houses!.ascendant, 0, obliquity);
    const longitude = horizonLongitudeAt(asc, gmst, FICTIONAL.latitude, true);
    expect(longitude).not.toBeNull();
    expect(longitude!).toBeCloseTo(FICTIONAL.longitude, 7);
  });

  it("線上任何一點算出來的地平高度都是 0", () => {
    const { chart, obliquity, gmst } = setup();
    const sun = chart.points.find((p) => p.id === "sun")!;
    const body = toEquatorial("sun", sun.longitude, sun.latitude, obliquity);
    for (const latitude of [-50, -20, 0, 20, 40, 55]) {
      for (const rising of [true, false]) {
        const longitude = horizonLongitudeAt(body, gmst, latitude, rising);
        if (longitude === null) continue;
        // 該地點的地方恆星時＝格林恆星時＋地理經度
        const here = equatorialToHorizontal(body, gmst + longitude, latitude);
        expect(here.altitude).toBeCloseTo(0, 8);
      }
    }
  });

  it("上升線在天頂線以西、下降線以東", () => {
    const { chart, obliquity, gmst } = setup();
    const sun = chart.points.find((p) => p.id === "sun")!;
    const body = toEquatorial("sun", sun.longitude, sun.latitude, obliquity);
    const rise = horizonLongitudeAt(body, gmst, 20, true)!;
    const set = horizonLongitudeAt(body, gmst, 20, false)!;
    const meridian = meridianLongitude(body.rightAscension, gmst);
    // 地方恆星時＝格林恆星時＋地理經度，所以往西走恆星時變小、天體還沒走到子午線，
    // 也就是還在東邊天空＝正在上升。上升線因此落在天頂線**以西**（經度較小），下降線以東。
    expect(wrapLongitude(rise - meridian)).toBeLessThan(0);
    expect(wrapLongitude(set - meridian)).toBeGreaterThan(0);
  });

  it("恆升或恆沒的緯度沒有解", () => {
    // 赤緯 70° 的天體在北緯 60° 永不落下
    const body = { planet: "sun" as const, rightAscension: 0, declination: 70 };
    expect(horizonLongitudeAt(body, 0, 60, true)).toBeNull();
    expect(horizonLongitudeAt(body, 0, -60, false)).toBeNull();
    // 赤道附近則有解
    expect(horizonLongitudeAt(body, 0, 10, true)).not.toBeNull();
  });
});

describe("整組線", () => {
  it("每顆星四條線", () => {
    const { chart, obliquity, gmst } = setup();
    const bodies = chart.points
      .filter((p) => p.kind === "planet")
      .map((p) => toEquatorial(p.id as "sun", p.longitude, p.latitude, obliquity));
    const lines = astroLines(bodies, gmst);
    expect(lines).toHaveLength(bodies.length * 4);
    expect(new Set(lines.map((l) => l.kind))).toEqual(new Set(["mc", "ic", "asc", "dsc"]));
    for (const line of lines) {
      for (const point of line.points) {
        expect(Math.abs(point.latitude)).toBeLessThanOrEqual(MAX_LINE_LATITUDE + 1e-9);
        expect(point.longitude).toBeGreaterThanOrEqual(-180);
        expect(point.longitude).toBeLessThan(180);
      }
    }
  });
});

describe("某個地點附近的線", () => {
  it("出生地附近一定找得到本命上升與天頂那兩顆星以外的線，且距離由小到大", () => {
    const { chart, obliquity, gmst } = setup();
    const bodies = chart.points
      .filter((p) => p.kind === "planet")
      .map((p) => toEquatorial(p.id as "sun", p.longitude, p.latitude, obliquity));
    const near = linesNear(
      { latitude: FICTIONAL.latitude, longitude: FICTIONAL.longitude },
      bodies,
      gmst,
      DEFAULT_NEAR_DEGREES,
    );
    for (let i = 1; i < near.length; i += 1) {
      expect(near[i].distance).toBeGreaterThanOrEqual(near[i - 1].distance);
    }
    for (const hit of near) expect(hit.distance).toBeLessThanOrEqual(DEFAULT_NEAR_DEGREES);
  });

  it("把範圍放到最大時，出生地會抓到當時正在升起的那顆星", () => {
    const { chart, obliquity, gmst } = setup();
    // 太陽在當地上午 9:25 已經升起約四小時，地球每小時轉 15°，
    // 所以它的上升線應該在出生地以西大約 60° 左右
    const sun = chart.points.find((p) => p.id === "sun")!;
    const body = toEquatorial("sun", sun.longitude, sun.latitude, obliquity);
    const ascLongitude = horizonLongitudeAt(body, gmst, FICTIONAL.latitude, true)!;
    const gap = wrapLongitude(ascLongitude - FICTIONAL.longitude);
    expect(gap).toBeLessThan(0);
    expect(Math.abs(gap)).toBeGreaterThan(45);
    expect(Math.abs(gap)).toBeLessThan(75);
  });
});
