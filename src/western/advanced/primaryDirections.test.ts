// SPDX-License-Identifier: AGPL-3.0-only
// 主限推運的測試。基準值是古典文獻裡可以獨立查證的兩個退化情形：
// 推到天頂時推進弧等於赤經差，推到上升點時等於斜上升差。兩者都由半弧法的公式自然導出，
// 用來檢查實作沒有寫錯。出生資料都是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import type { BirthInput } from "@/core/types";
import { computeWesternChart } from "../chart";
import { DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import { eclipticToEquatorial, localSiderealTimeFromMc } from "./localSpace";
import {
  NAIBOD_DEGREES_PER_YEAR,
  arcToYears,
  ascensionalDifference,
  obliqueAscension,
  placidusArc,
  primaryDirections,
  semiArcs,
  wrap180,
  type DirectionBody,
} from "./primaryDirections";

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

function setup() {
  const chart = computeWesternChart(FICTIONAL, DEFAULT_WESTERN_SETTINGS, eph);
  const obliquity = chart.meta.obliquity;
  const ramc = localSiderealTimeFromMc(chart.houses!.mc, obliquity);
  return { chart, obliquity, ramc, latitude: FICTIONAL.latitude };
}

describe("上升差與半弧", () => {
  it("赤道上的天體晝夜半弧都是 90 度", () => {
    expect(ascensionalDifference(0, 35)).toBeCloseTo(0, 12);
    const arcs = semiArcs(0, 35)!;
    expect(arcs.diurnal).toBeCloseTo(90, 12);
    expect(arcs.nocturnal).toBeCloseTo(90, 12);
  });

  it("觀測地在赤道上時任何天體的半弧都是 90 度", () => {
    const arcs = semiArcs(20, 0)!;
    expect(arcs.diurnal).toBeCloseTo(90, 12);
  });

  it("北緯看北赤緯的天體晝長夜短", () => {
    const arcs = semiArcs(20, 40)!;
    expect(arcs.diurnal).toBeGreaterThan(90);
    expect(arcs.nocturnal).toBeLessThan(90);
    expect(arcs.diurnal + arcs.nocturnal).toBeCloseTo(180, 12);
  });

  it("恆升恆沒的天體沒有半弧", () => {
    // 北緯 60° 看赤緯 70° 的天體永不落下
    expect(ascensionalDifference(70, 60)).toBeNull();
    expect(semiArcs(70, 60)).toBeNull();
  });
});

describe("半弧法的推進弧", () => {
  it("推到自己身上是 0 度", () => {
    const { obliquity, ramc, latitude } = setup();
    const point = eclipticToEquatorial(100, 2, obliquity);
    expect(placidusArc(point, point, ramc, latitude)).toBeCloseTo(0, 10);
  });

  // 天頂的子午線距是 0，比例位置 f = 0，公式退化成單純的赤經差。
  // 這是古典文獻裡「推到天頂＝赤經差」的結果。
  it("推到天頂時等於赤經差", () => {
    const { chart, obliquity, ramc, latitude } = setup();
    const mc = eclipticToEquatorial(chart.houses!.mc, 0, obliquity);
    for (const id of ["sun", "mars", "saturn"] as const) {
      const p = chart.points.find((x) => x.id === id)!;
      const promissor = eclipticToEquatorial(p.longitude, p.latitude, obliquity);
      const arc = placidusArc(mc, promissor, ramc, latitude);
      expect(arc).toBeCloseTo(wrap180(promissor.rightAscension - ramc), 9);
    }
  });

  // 上升點的子午線距正好是它的晝半弧，比例位置 f = 1，公式退化成斜上升差。
  it("推到上升點時等於斜上升差", () => {
    const { chart, obliquity, ramc, latitude } = setup();
    const asc = eclipticToEquatorial(chart.houses!.ascendant, 0, obliquity);
    const ascOa = obliqueAscension(asc, latitude)!;
    for (const id of ["sun", "venus", "jupiter"] as const) {
      const p = chart.points.find((x) => x.id === id)!;
      const promissor = eclipticToEquatorial(p.longitude, p.latitude, obliquity);
      const arc = placidusArc(asc, promissor, ramc, latitude);
      const promOa = obliqueAscension(promissor, latitude)!;
      expect(arc).toBeCloseTo(wrap180(promOa - ascOa), 8);
    }
  });

  it("地平線下的指示星改用夜半弧", () => {
    const { obliquity, ramc, latitude } = setup();
    // 天底附近的點一定在地平線下
    const below = eclipticToEquatorial(norm(ramc + 180), 0, obliquity);
    const arc = placidusArc(below, below, ramc, latitude);
    expect(arc).toBeCloseTo(0, 9);
  });
});

const norm = (x: number) => ((x % 360) + 360) % 360;

describe("鑰匙", () => {
  it("奈波德一年走 0°59′08″", () => {
    expect(NAIBOD_DEGREES_PER_YEAR).toBeCloseTo(0.9855555, 6);
    expect(arcToYears(NAIBOD_DEGREES_PER_YEAR, "naibod")).toBeCloseTo(1, 12);
  });

  it("托勒密一度當一年", () => {
    expect(arcToYears(30, "ptolemy")).toBeCloseTo(30, 12);
  });

  it("同一段弧用奈波德換算會略多於托勒密", () => {
    expect(arcToYears(30, "naibod")).toBeGreaterThan(arcToYears(30, "ptolemy"));
  });
});

describe("整組推運", () => {
  const bodies = (): { significators: DirectionBody[]; promissors: DirectionBody[] } => {
    const { chart } = setup();
    const pick = (ids: readonly string[]) =>
      chart.points
        .filter((p) => ids.includes(p.id))
        .map((p) => ({ id: p.id, longitude: p.longitude, latitude: p.latitude }));
    return {
      significators: pick(["asc", "mc", "sun", "moon"]),
      promissors: pick(["mars", "jupiter", "saturn", "venus"]),
    };
  };

  it("只回傳 0 到上限歲之間的事件，而且依年歲排序", () => {
    const { obliquity, ramc, latitude } = setup();
    const { significators, promissors } = bodies();
    const events = primaryDirections(significators, promissors, {
      ramc,
      latitude,
      obliquity,
      key: "naibod",
      senses: ["direct", "converse"],
      frames: ["mundane", "zodiacal"],
      maxAge: 90,
    });
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) {
      expect(e.age).toBeGreaterThanOrEqual(0);
      expect(e.age).toBeLessThanOrEqual(90);
      expect(e.arc).toBeGreaterThanOrEqual(0);
      expect(e.significator).not.toBe(e.promissor);
    }
    for (let i = 1; i < events.length; i += 1) {
      expect(events[i].age).toBeGreaterThanOrEqual(events[i - 1].age);
    }
  });

  it("每一筆的年歲與推進弧對得上所選的鑰匙", () => {
    const { obliquity, ramc, latitude } = setup();
    const { significators, promissors } = bodies();
    for (const key of ["naibod", "ptolemy"] as const) {
      const events = primaryDirections(significators, promissors, {
        ramc,
        latitude,
        obliquity,
        key,
        senses: ["direct"],
        frames: ["zodiacal"],
      });
      for (const e of events) expect(e.age).toBeCloseTo(arcToYears(e.arc, key), 9);
    }
  });

  it("只要本位合相時不會出現非合相的相位", () => {
    const { obliquity, ramc, latitude } = setup();
    const { significators, promissors } = bodies();
    const events = primaryDirections(significators, promissors, {
      ramc,
      latitude,
      obliquity,
      key: "naibod",
      senses: ["direct"],
      frames: ["mundane"],
    });
    for (const e of events) {
      expect(e.frame).toBe("mundane");
      expect(e.aspect).toBe("conjunction");
    }
  });
});
