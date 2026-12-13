// SPDX-License-Identifier: AGPL-3.0-only
// 行星逆行的測試。
// 基準值有兩種：一種是自製星曆的解析解（留的時刻可以直接解出來），
// 一種是公開可查的天文事實（水星、土星在 2026–2027 年留的日期）。沒有用到任何人的出生資料。
import { beforeAll, describe, expect, it } from "vitest";
import { julianDayToUtc, utcToJulianDay } from "@/core/time";
import { norm360 } from "@/core/zodiac";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import {
  RETROGRADE_PLANETS,
  SYNODIC_DAYS,
  findStations,
  phaseIndexAt,
  phaseProgress,
  phasesOf,
  retrogradeCycles,
  type LongitudeSample,
  type RetrogradePlanetId,
} from "./retrograde";

let eph: WesternEphemeris;

beforeAll(async () => {
  eph = await createSwissWesternEphemeris();
}, 60_000);

function sampler(planet: RetrogradePlanetId): LongitudeSample {
  return (jd: number) => {
    const state = eph.body(jd, planet);
    return { longitude: state.longitude, speed: state.speed };
  };
}

const utcDate = (jd: number) => new Date(julianDayToUtc(jd)).toISOString().slice(0, 10);

/* ---------- 自製星曆：留的時刻有解析解 ---------- */

const BASE_JD = 2_460_000;
const PERIOD = 100;
const AMPLITUDE = 4;
const DRIFT = 0.03;

/**
 * 假行星：L(t) = 100 + 0.03 t + 4 sin(2πt/100)，t 是距離 BASE_JD 的日數。
 * 速度 L'(t) = 0.03 + 4·(2π/100)·cos(2πt/100)，為零時 cos(2πt/100) = −0.03·100/(8π)。
 */
const fake: LongitudeSample = (jd: number) => {
  const t = jd - BASE_JD;
  const theta = (2 * Math.PI * t) / PERIOD;
  return {
    longitude: norm360(100 + DRIFT * t + AMPLITUDE * Math.sin(theta)),
    speed: DRIFT + AMPLITUDE * ((2 * Math.PI) / PERIOD) * Math.cos(theta),
  };
};

/** 解析解：第一個逆留與第一個順留距離 BASE_JD 的日數 */
const COS_AT_STATION = -(DRIFT * PERIOD) / (AMPLITUDE * 2 * Math.PI);
const FIRST_RETROGRADE_T = (Math.acos(COS_AT_STATION) * PERIOD) / (2 * Math.PI);
const FIRST_DIRECT_T = PERIOD - FIRST_RETROGRADE_T;

describe("findStations（自製星曆）", () => {
  it("找到的留與解析解相差不到一秒", () => {
    const stations = findStations(fake, BASE_JD, BASE_JD + PERIOD);
    expect(stations).toHaveLength(2);
    expect(stations[0].kind).toBe("retrograde");
    expect(stations[1].kind).toBe("direct");
    expect(stations[0].julianDay - BASE_JD).toBeCloseTo(FIRST_RETROGRADE_T, 4);
    expect(stations[1].julianDay - BASE_JD).toBeCloseTo(FIRST_DIRECT_T, 4);
  });

  it("留的那一刻速度幾乎為零，前後的速度一正一負", () => {
    const [retro, direct] = findStations(fake, BASE_JD, BASE_JD + PERIOD);
    expect(Math.abs(fake(retro.julianDay).speed)).toBeLessThan(1e-4);
    expect(fake(retro.julianDay - 1).speed).toBeGreaterThan(0);
    expect(fake(retro.julianDay + 1).speed).toBeLessThan(0);
    expect(fake(direct.julianDay - 1).speed).toBeLessThan(0);
    expect(fake(direct.julianDay + 1).speed).toBeGreaterThan(0);
  });

  it("每一個週期各有一次逆留與一次順留", () => {
    const stations = findStations(fake, BASE_JD, BASE_JD + 3 * PERIOD);
    expect(stations.filter((s) => s.kind === "retrograde")).toHaveLength(3);
    expect(stations.filter((s) => s.kind === "direct")).toHaveLength(3);
  });
});

describe("retrogradeCycles（自製星曆）", () => {
  const cycles = retrogradeCycles(fake, "mercury", BASE_JD, BASE_JD + 3 * PERIOD);

  it("陰影期的起點與順留同一個度數，終點與逆留同一個度數", () => {
    for (const cycle of cycles) {
      expect(fake(cycle.shadowStartJulianDay).longitude).toBeCloseTo(cycle.stationDirect.longitude, 5);
      expect(fake(cycle.shadowEndJulianDay).longitude).toBeCloseTo(cycle.stationRetrograde.longitude, 5);
    }
  });

  it("陰影期把逆行期包在裡面，而且四個邊界依序排列", () => {
    expect(cycles.length).toBeGreaterThanOrEqual(2);
    for (const cycle of cycles) {
      expect(cycle.shadowStartJulianDay).toBeLessThan(cycle.stationRetrograde.julianDay);
      expect(cycle.stationRetrograde.julianDay).toBeLessThan(cycle.stationDirect.julianDay);
      expect(cycle.stationDirect.julianDay).toBeLessThan(cycle.shadowEndJulianDay);
    }
  });

  it("逆行時黃經確實在倒退", () => {
    for (const cycle of cycles) {
      const back = norm360(cycle.stationRetrograde.longitude - cycle.stationDirect.longitude);
      expect(back).toBeGreaterThan(0);
      expect(back).toBeLessThan(180);
    }
  });
});

describe("phasesOf（自製星曆）", () => {
  const cycles = retrogradeCycles(fake, "mercury", BASE_JD, BASE_JD + 3 * PERIOD);
  const phases = phasesOf(fake, cycles);

  it("階段首尾相連，沒有空隙也沒有重疊", () => {
    for (let i = 1; i < phases.length; i++) {
      expect(phases[i].startJulianDay).toBeCloseTo(phases[i - 1].endJulianDay, 9);
    }
  });

  it("順序是 陰影期→逆行→陰影期→順行 的循環", () => {
    expect(phases.map((p) => p.kind)).toEqual([
      "preShadow",
      "retrograde",
      "postShadow",
      "direct",
      "preShadow",
      "retrograde",
      "postShadow",
      "direct",
      "preShadow",
      "retrograde",
      "postShadow",
    ]);
  });

  it("phaseIndexAt 找得到當下那一段，區間外回傳 -1", () => {
    const first = phases[0];
    const middle = (first.startJulianDay + first.endJulianDay) / 2;
    expect(phaseIndexAt(phases, middle)).toBe(0);
    expect(phaseIndexAt(phases, phases[0].startJulianDay - 10)).toBe(-1);
    expect(phaseIndexAt(phases, phases[phases.length - 1].endJulianDay + 10)).toBe(-1);
  });

  it("phaseProgress 在起點是 0、終點是 1，區間外被夾住", () => {
    const phase = phases[1];
    expect(phaseProgress(phase, phase.startJulianDay)).toBe(0);
    expect(phaseProgress(phase, phase.endJulianDay)).toBe(1);
    expect(phaseProgress(phase, phase.startJulianDay - 5)).toBe(0);
    expect(phaseProgress(phase, phase.endJulianDay + 5)).toBe(1);
  });
});

/* ---------- 真星曆：和公開可查的留日期核對 ---------- */

describe("真星曆的留", () => {
  it("水星 2026–2027 三次逆行的留，日期與公開資料一致（世界時）", () => {
    const cycles = retrogradeCycles(
      sampler("mercury"),
      "mercury",
      utcToJulianDay(Date.UTC(2026, 9, 1)),
      utcToJulianDay(Date.UTC(2027, 7, 1)),
    );
    const days = cycles.map((c) => ({
      retrograde: utcDate(c.stationRetrograde.julianDay),
      direct: utcDate(c.stationDirect.julianDay),
    }));
    expect(days).toEqual([
      { retrograde: "2026-10-24", direct: "2026-11-13" },
      { retrograde: "2027-02-09", direct: "2027-03-03" },
      { retrograde: "2027-06-10", direct: "2027-07-04" },
    ]);
  }, 60_000);

  it("土星 2026 年的逆行長度在一百三十到一百五十天之間", () => {
    const cycles = retrogradeCycles(
      sampler("saturn"),
      "saturn",
      utcToJulianDay(Date.UTC(2026, 0, 1)),
      utcToJulianDay(Date.UTC(2027, 5, 1)),
    );
    expect(cycles).toHaveLength(1);
    const span = cycles[0].stationDirect.julianDay - cycles[0].stationRetrograde.julianDay;
    expect(span).toBeGreaterThan(130);
    expect(span).toBeLessThan(150);
  }, 60_000);

  it("八顆行星在兩個會合週期裡都找得到完整的週期，陰影期的度數也對得上", () => {
    const from = utcToJulianDay(Date.UTC(2024, 0, 1));
    for (const planet of RETROGRADE_PLANETS) {
      const to = from + 2 * SYNODIC_DAYS[planet];
      const cycles = retrogradeCycles(sampler(planet), planet, from, to);
      expect(cycles.length, planet).toBeGreaterThanOrEqual(1);
      for (const cycle of cycles) {
        const atStart = eph.body(cycle.shadowStartJulianDay, planet).longitude;
        const atEnd = eph.body(cycle.shadowEndJulianDay, planet).longitude;
        // 容許一角秒
        expect(Math.abs(atStart - cycle.stationDirect.longitude), planet).toBeLessThan(1 / 3600);
        expect(Math.abs(atEnd - cycle.stationRetrograde.longitude), planet).toBeLessThan(1 / 3600);
      }
    }
  }, 180_000);
});
