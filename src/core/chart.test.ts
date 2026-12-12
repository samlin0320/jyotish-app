// SPDX-License-Identifier: AGPL-3.0-only
// 整合測試：實際載入 Swiss Ephemeris 計算。
// 這裡的基準值是天文上可獨立查證的事實（J2000 的太陽位置、朔望時刻、冬至日出），
// 不是從其他占星軟體抄來的數字。與參考軟體的逐盤比對另外進行。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart, computeTransit } from "./chart";
import { activeDashaPath } from "./dasha";
import type { Ephemeris } from "./ephemeris";
import { createSwissEphemeris } from "./swissEphemeris";
import { utcToJulianDay } from "./time";
import type { BirthInput, ChartSettings } from "./types";
import { angularDistance, houseFrom, norm360 } from "./zodiac";

let eph: Ephemeris;
const TRUE_NODE: ChartSettings = { ayanamsa: "lahiri", node: "true" };
const MEAN_NODE: ChartSettings = { ayanamsa: "lahiri", node: "mean" };

const TAIPEI: Omit<BirthInput, "localDateTime" | "timePrecision"> = {
  tzId: "Asia/Taipei",
  latitude: 25.0375,
  longitude: 121.5637,
};

beforeAll(async () => {
  eph = await createSwissEphemeris();
});

describe("星曆", () => {
  it("J2000：太陽回歸黃經約 280.37°，Lahiri 歲差約 23.86°，平均交點約 125.04°", () => {
    const jd = utcToJulianDay(Date.UTC(2000, 0, 1, 12));
    const sky = eph.sky(jd, "lahiri", "mean");
    expect(sky.ayanamsaMean).toBeCloseTo(23.857, 2);
    expect(norm360(sky.bodies.sun.longitude + sky.ayanamsaApplied)).toBeCloseTo(280.37, 1);
    expect(norm360(sky.bodies.rahu.longitude + sky.ayanamsaApplied)).toBeCloseTo(125.04, 1);
  });

  it("Ketu 永遠在 Rahu 的正對面", () => {
    for (const year of [1900, 1950, 1990, 2026, 2100]) {
      const sky = eph.sky(utcToJulianDay(Date.UTC(year, 5, 15)), "lahiri", "true");
      expect(angularDistance(sky.bodies.rahu.longitude, sky.bodies.ketu.longitude)).toBeCloseTo(180, 9);
    }
  });

  it("真實交點與平均交點的差距在 2° 以內", () => {
    const jd = utcToJulianDay(Date.UTC(1990, 4, 15));
    const t = eph.sky(jd, "lahiri", "true").bodies.rahu.longitude;
    const m = eph.sky(jd, "lahiri", "mean").bodies.rahu.longitude;
    expect(angularDistance(t, m)).toBeLessThan(2);
    expect(angularDistance(t, m)).toBeGreaterThan(0);
  });

  it("朔：2000-01-06 18:14 UTC 前後，日月黃經幾乎相同", () => {
    const sky = eph.sky(utcToJulianDay(Date.UTC(2000, 0, 6, 18, 14)), "lahiri", "true");
    expect(angularDistance(sky.bodies.sun.longitude, sky.bodies.moon.longitude)).toBeLessThan(0.1);
  });

  it("望：2000-01-21 04:40 UTC 前後，日月相距約 180°", () => {
    const sky = eph.sky(utcToJulianDay(Date.UTC(2000, 0, 21, 4, 40)), "lahiri", "true");
    expect(angularDistance(sky.bodies.sun.longitude, sky.bodies.moon.longitude)).toBeGreaterThan(179.8);
  });
});

describe("整盤計算", () => {
  const birth: BirthInput = { ...TAIPEI, localDateTime: "1990-05-15T08:30", timePrecision: "exact" };

  it("基本結構與不變量", () => {
    const c = computeChart(birth, TRUE_NODE, eph);
    expect(new Date(c.meta.utc).toISOString()).toBe("1990-05-15T00:30:00.000Z");
    expect(c.meta.utcOffsetMinutes).toBe(480);
    expect(c.meta.ephemerisVersion).toMatch(/^\d/);
    expect(c.grahas).toHaveLength(9);
    expect(c.lagna).not.toBeNull();

    for (const g of c.grahas) {
      expect(g.longitude).toBeGreaterThanOrEqual(0);
      expect(g.longitude).toBeLessThan(360);
      expect(g.rashi).toBe(Math.floor(g.longitude / 30));
      expect(g.house).toBe(houseFrom(c.lagna!.rashi, g.rashi));
      expect(g.vargottama).toBe(g.navamsaRashi === g.rashi);
    }

    // 5 月 15 日太陽的回歸黃經約 54°；扣掉約 23.7° 的歲差後，剛進入恆星黃道的金牛座
    const sun = c.grahas.find((g) => g.id === "sun")!;
    expect(norm360(sun.longitude + c.meta.ayanamsaValue)).toBeCloseTo(54.1, 0);
    expect(c.meta.ayanamsaValue).toBeCloseTo(23.72, 1);
    expect(sun.rashi).toBe(1);
    expect(sun.retrograde).toBe(false);

    // 4 月 24 日太陽在恆星牡羊座約 10°，是太陽的旺位
    const april = computeChart({ ...birth, localDateTime: "1990-04-24T12:00" }, TRUE_NODE, eph);
    const aprilSun = april.grahas.find((g) => g.id === "sun")!;
    expect(aprilSun.rashi).toBe(0);
    expect(aprilSun.degree).toBeGreaterThan(8);
    expect(aprilSun.degree).toBeLessThan(12);
    expect(aprilSun.dignity).toBe("exalted");

    // 水星與金星離太陽的角距有上限
    const mercury = c.grahas.find((g) => g.id === "mercury")!;
    const venus = c.grahas.find((g) => g.id === "venus")!;
    expect(angularDistance(sun.longitude, mercury.longitude)).toBeLessThan(29);
    expect(angularDistance(sun.longitude, venus.longitude)).toBeLessThan(48);

    // 交點不標逆行
    expect(c.grahas.find((g) => g.id === "rahu")!.retrograde).toBe(false);
  });

  it("Dasha 的第一段主星等於月亮所在宿的宿主，且涵蓋出生時刻", () => {
    const c = computeChart(birth, TRUE_NODE, eph);
    const moon = c.grahas.find((g) => g.id === "moon")!;
    const first = c.dasha.periods[0];
    expect(first.lord).toBe(moon.nakshatra.lord);
    expect(first.start).toBeLessThanOrEqual(c.meta.utc);
    expect(first.end).toBeGreaterThan(c.meta.utc);
    expect(activeDashaPath(c.dasha.periods, c.meta.utc)).toHaveLength(3);
  });

  it("上升星座大約每兩小時換一個：一天內走完 12 個星座", () => {
    const seen = new Set<number>();
    for (let hour = 0; hour < 24; hour++) {
      const c = computeChart(
        { ...TAIPEI, localDateTime: `1990-05-15T${String(hour).padStart(2, "0")}:00`, timePrecision: "exact" },
        TRUE_NODE,
        eph,
      );
      seen.add(c.lagna!.rashi);
    }
    expect(seen.size).toBe(12);
  });

  it("日出時上升點與太陽幾乎重合", () => {
    // 選太陽位於星座中段的日期，避免上升與太陽分居星座交界的兩側
    const c = computeChart({ ...birth, localDateTime: "1990-06-01T12:00" }, TRUE_NODE, eph);
    expect(c.panchang.sunrise).not.toBeNull();
    const local = new Date(c.panchang.sunrise! + 8 * 3600_000).toISOString().slice(0, 19);
    const atSunrise = computeChart({ ...TAIPEI, localDateTime: local, timePrecision: "exact" }, TRUE_NODE, eph);
    const sun = atSunrise.grahas.find((g) => g.id === "sun")!;
    expect(sun.degree).toBeGreaterThan(5);
    expect(sun.degree).toBeLessThan(25);
    expect(angularDistance(atSunrise.lagna!.longitude, sun.longitude)).toBeLessThan(2);
    expect(sun.house).toBe(1);
  });

  it("交點設定只影響 Rahu、Ketu", () => {
    const t = computeChart(birth, TRUE_NODE, eph);
    const m = computeChart(birth, MEAN_NODE, eph);
    for (const id of ["sun", "moon", "mars", "saturn"] as const) {
      expect(t.grahas.find((g) => g.id === id)!.longitude).toBe(m.grahas.find((g) => g.id === id)!.longitude);
    }
    expect(t.grahas.find((g) => g.id === "rahu")!.longitude).not.toBe(m.grahas.find((g) => g.id === "rahu")!.longitude);
    expect(t.lagna!.longitude).toBe(m.lagna!.longitude);
  });

  it("出生時間不明：以正午起盤，沒有上升與宮位", () => {
    const c = computeChart({ ...birth, timePrecision: "unknown" }, TRUE_NODE, eph);
    expect(c.lagna).toBeNull();
    expect(c.meta.warnings).toContain("time_unknown");
    expect(new Date(c.meta.utc).toISOString()).toBe("1990-05-15T04:00:00.000Z");
    expect(c.grahas.every((g) => g.house === null)).toBe(true);
    expect(c.yogas.find((y) => y.rule === "raja")).toBeUndefined();
  });

  it("出生時間為大約：加上提醒", () => {
    const c = computeChart({ ...birth, timePrecision: "approx" }, TRUE_NODE, eph);
    expect(c.meta.warnings).toContain("time_approximate");
    expect(c.lagna).not.toBeNull();
  });
});

describe("Panchang", () => {
  it("臺北冬至前後的日出約在當地 06:30 到 06:45 之間", () => {
    const c = computeChart({ ...TAIPEI, localDateTime: "2026-12-22T12:00", timePrecision: "exact" }, TRUE_NODE, eph);
    const sunriseLocalMinutes = ((c.panchang.sunrise! + 8 * 3600_000) % 86_400_000) / 60_000;
    expect(sunriseLocalMinutes).toBeGreaterThan(6 * 60 + 30);
    expect(sunriseLocalMinutes).toBeLessThan(6 * 60 + 45);
    expect(c.panchang.sunset!).toBeGreaterThan(c.panchang.sunrise!);
  });

  it("Vara 以日出為界：日出前算前一天", () => {
    // 2026-12-09 是星期三
    const afterSunrise = computeChart({ ...TAIPEI, localDateTime: "2026-12-09T12:00", timePrecision: "exact" }, TRUE_NODE, eph);
    expect(afterSunrise.panchang.vara).toBe(3);
    const beforeSunrise = computeChart({ ...TAIPEI, localDateTime: "2026-12-09T03:00", timePrecision: "exact" }, TRUE_NODE, eph);
    expect(beforeSunrise.panchang.vara).toBe(2);
  });

  it("朔之後是白分第一日，望之後進入黑分", () => {
    const afterNew = computeChart({ tzId: "UTC", latitude: 0, longitude: 0, localDateTime: "2000-01-06T20:00", timePrecision: "exact" }, TRUE_NODE, eph);
    expect(afterNew.panchang.tithi).toBe(1);
    const afterFull = computeChart({ tzId: "UTC", latitude: 0, longitude: 0, localDateTime: "2000-01-21T06:00", timePrecision: "exact" }, TRUE_NODE, eph);
    expect(afterFull.panchang.tithi).toBe(16);
  });

  it("高緯度永晝：取不到日出時回報警告而不是出錯", () => {
    const c = computeChart({ tzId: "Europe/Oslo", latitude: 78.22, longitude: 15.65, localDateTime: "2020-06-21T12:00", timePrecision: "exact" }, TRUE_NODE, eph);
    expect(c.panchang.varaBySunrise).toBe(false);
    expect(c.meta.warnings).toContain("sunrise_unavailable");
  });
});

describe("過運", () => {
  it("相對於本命上升與月亮的宮位", () => {
    const natal = computeChart({ ...TAIPEI, localDateTime: "1990-05-15T08:30", timePrecision: "exact" }, TRUE_NODE, eph);
    const t = computeTransit(natal, Date.UTC(2026, 11, 9), eph);
    const moon = natal.grahas.find((g) => g.id === "moon")!;
    expect(t.grahas).toHaveLength(9);
    for (const g of t.grahas) {
      expect(g.houseFromLagna).toBe(houseFrom(natal.lagna!.rashi, g.rashi));
      expect(g.houseFromMoon).toBe(houseFrom(moon.rashi, g.rashi));
    }
    // 把過運時刻設為出生時刻，位置應與本命相同
    const same = computeTransit(natal, natal.meta.utc, eph);
    for (const g of same.grahas) {
      expect(g.longitude).toBe(natal.grahas.find((n) => n.id === g.id)!.longitude);
    }
  });
});

describe("不套用日光節約時間", () => {
  // 虛構的出生資料：1975 年夏季臺灣實施日光節約時間（UTC+9）
  const base: BirthInput = { ...TAIPEI, localDateTime: "1975-07-01T12:00", timePrecision: "exact" };

  it("勾選後以 UTC+8 換算，和鐘面時間多一小時的盤相同", () => {
    const auto = computeChart(base, TRUE_NODE, eph);
    const off = computeChart({ ...base, ignoreDst: true }, TRUE_NODE, eph);
    const shifted = computeChart({ ...base, localDateTime: "1975-07-01T13:00" }, TRUE_NODE, eph);
    expect(auto.meta.utcOffsetMinutes).toBe(540);
    expect(off.meta.utcOffsetMinutes).toBe(480);
    expect(off.meta.warnings).toContain("dst_ignored");
    expect(auto.meta.warnings).not.toContain("dst_ignored");
    expect(off.lagna!.longitude).toBe(shifted.lagna!.longitude);
    for (const g of off.grahas) {
      expect(g.longitude).toBe(shifted.grahas.find((s) => s.id === g.id)!.longitude);
    }
  });

  it("當時沒有日光節約時間，勾選不影響結果", () => {
    const winter: BirthInput = { ...base, localDateTime: "1975-12-01T12:00" };
    const auto = computeChart(winter, TRUE_NODE, eph);
    const off = computeChart({ ...winter, ignoreDst: true }, TRUE_NODE, eph);
    expect(off.lagna!.longitude).toBe(auto.lagna!.longitude);
    expect(off.meta.warnings).not.toContain("dst_ignored");
  });
});
