// SPDX-License-Identifier: AGPL-3.0-only
// 天象盤與重置盤的測試。出生資料都是虛構的。
// 天象盤的數值另外和印度占星引擎互相驗算：回歸黃經 = 恆星黃經 + 歲差。
import { beforeAll, describe, expect, it } from "vitest";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import { utcToJulianDay } from "@/core/time";
import type { BirthInput, GrahaId } from "@/core/types";
import { norm360 } from "@/core/zodiac";
import { computeWesternChart } from "../chart";
import { DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import type { PointId, WesternChart } from "../types";
import {
  type ChartPlace,
  computeRelocationChart,
  computeSkyChart,
  localDateTimeText,
  relocatedBirth,
  sanitizePlace,
} from "./place";

/** 虛構的出生資料：1995-01-18 21:47，花蓮 */
const BIRTH: BirthInput = {
  localDateTime: "1995-01-18T21:47",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 23.9769,
  longitude: 121.6044,
};

/** 虛構的居住地：倫敦 */
const LONDON: ChartPlace = { latitude: 51.5074, longitude: -0.1278, tzId: "Europe/London", name: "倫敦" };

const BIRTH_PLACE: ChartPlace = { latitude: BIRTH.latitude, longitude: BIRTH.longitude, tzId: BIRTH.tzId };

let west: WesternEphemeris;
let core: Ephemeris;
let natal: WesternChart;

beforeAll(async () => {
  west = await createSwissWesternEphemeris();
  core = await createSwissEphemeris();
  natal = computeWesternChart(BIRTH, DEFAULT_WESTERN_SETTINGS, west);
});

describe("localDateTimeText", () => {
  it("把 UTC 換成指定時區的當地時間字串", () => {
    const utc = Date.UTC(2020, 6, 1, 4, 5, 6);
    expect(localDateTimeText(utc, "Asia/Taipei")).toBe("2020-07-01T12:05:06");
    expect(localDateTimeText(utc, "UTC")).toBe("2020-07-01T04:05:06");
  });
});

describe("sanitizePlace", () => {
  const fallback = BIRTH_PLACE;

  it("壞值一律用 fallback", () => {
    expect(sanitizePlace(null, fallback)).toEqual(fallback);
    expect(sanitizePlace("台北", fallback)).toEqual(fallback);
    expect(sanitizePlace({ latitude: "x", longitude: null, tzId: 3 }, fallback)).toEqual(fallback);
  });

  it("超出範圍的經緯度會夾住", () => {
    const p = sanitizePlace({ latitude: 120, longitude: -500, tzId: "UTC" }, fallback);
    expect(p.latitude).toBe(90);
    expect(p.longitude).toBe(-180);
    expect(p.tzId).toBe("UTC");
  });

  it("名稱是選填的", () => {
    expect(sanitizePlace({ ...LONDON }, fallback).name).toBe("倫敦");
    expect(sanitizePlace({ latitude: 0, longitude: 0, tzId: "UTC" }, fallback).name).toBeUndefined();
  });
});

describe("computeSkyChart", () => {
  const moment = Date.UTC(2024, 2, 20, 3, 6);

  it("星體位置只由時刻決定，和地點無關", () => {
    const taipei = computeSkyChart(moment, BIRTH_PLACE, DEFAULT_WESTERN_SETTINGS, west);
    const london = computeSkyChart(moment, LONDON, DEFAULT_WESTERN_SETTINGS, west);
    for (const id of ["sun", "moon", "mars", "saturn", "northNode"] as PointId[]) {
      expect(london.points.find((p) => p.id === id)!.longitude).toBeCloseTo(
        taipei.points.find((p) => p.id === id)!.longitude,
        9,
      );
    }
  });

  it("上升與宮頭由地點決定", () => {
    const taipei = computeSkyChart(moment, BIRTH_PLACE, DEFAULT_WESTERN_SETTINGS, west);
    const london = computeSkyChart(moment, LONDON, DEFAULT_WESTERN_SETTINGS, west);
    const gap = Math.abs(norm360(london.houses!.ascendant - taipei.houses!.ascendant + 180) - 180);
    expect(gap).toBeGreaterThan(5);
  });

  it("和印度占星引擎互相驗算：回歸黃經等於恆星黃經加上歲差", () => {
    const chart = computeSkyChart(moment, BIRTH_PLACE, DEFAULT_WESTERN_SETTINGS, west);
    const jd = utcToJulianDay(moment);
    const sidereal = core.sky(jd, "lahiri", "mean");
    const pairs: [PointId, GrahaId][] = [
      ["sun", "sun"],
      ["moon", "moon"],
      ["mercury", "mercury"],
      ["venus", "venus"],
      ["mars", "mars"],
      ["jupiter", "jupiter"],
      ["saturn", "saturn"],
      ["northNode", "rahu"],
    ];
    const sunDiff = norm360(
      chart.points.find((p) => p.id === "sun")!.longitude - sidereal.bodies.sun.longitude,
    );
    // 2024 年的 Lahiri 歲差大約 24.2 度
    expect(sunDiff).toBeGreaterThan(24);
    expect(sunDiff).toBeLessThan(24.5);
    for (const [westId, coreId] of pairs) {
      const diff = norm360(
        chart.points.find((p) => p.id === westId)!.longitude -
          sidereal.bodies[coreId].longitude,
      );
      expect(diff).toBeCloseTo(sunDiff, 3);
    }
  });

  it("時刻就是傳進去的那一刻", () => {
    const chart = computeSkyChart(moment, LONDON, DEFAULT_WESTERN_SETTINGS, west);
    expect(chart.meta.utc).toBe(moment);
    expect(chart.meta.julianDay).toBeCloseTo(utcToJulianDay(moment), 9);
  });
});

describe("computeRelocationChart", () => {
  it("只換經緯度，出生時刻與時區都不動", () => {
    const moved = relocatedBirth(BIRTH, LONDON);
    expect(moved.localDateTime).toBe(BIRTH.localDateTime);
    expect(moved.tzId).toBe(BIRTH.tzId);
    expect(moved.latitude).toBe(LONDON.latitude);
    expect(moved.longitude).toBe(LONDON.longitude);
  });

  it("行星度數和本命盤完全相同", () => {
    const chart = computeRelocationChart(BIRTH, LONDON, DEFAULT_WESTERN_SETTINGS, west);
    expect(chart.meta.utc).toBe(natal.meta.utc);
    for (const id of ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "northNode", "lilith"] as PointId[]) {
      expect(chart.points.find((p) => p.id === id)!.longitude).toBeCloseTo(
        natal.points.find((p) => p.id === id)!.longitude,
        10,
      );
    }
  });

  it("宮頭與軸點依新地點重算", () => {
    const chart = computeRelocationChart(BIRTH, LONDON, DEFAULT_WESTERN_SETTINGS, west);
    const gap = Math.abs(norm360(chart.houses!.ascendant - natal.houses!.ascendant + 180) - 180);
    expect(gap).toBeGreaterThan(5);
    // 天頂只和經度（恆星時）有關，緯度不影響
    const sameLongitude = computeRelocationChart(
      BIRTH,
      { ...LONDON, longitude: BIRTH.longitude },
      DEFAULT_WESTERN_SETTINGS,
      west,
    );
    expect(sameLongitude.houses!.mc).toBeCloseTo(natal.houses!.mc, 8);
  });

  it("重置回出生地就是本命盤", () => {
    const chart = computeRelocationChart(BIRTH, BIRTH_PLACE, DEFAULT_WESTERN_SETTINGS, west);
    expect(chart.houses!.ascendant).toBeCloseTo(natal.houses!.ascendant, 10);
    for (const p of natal.points) {
      expect(chart.points.find((x) => x.id === p.id)!.longitude).toBeCloseTo(p.longitude, 10);
    }
  });
});
