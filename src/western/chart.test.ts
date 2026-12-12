// SPDX-License-Identifier: AGPL-3.0-only
// 整合測試：實際載入 Swiss Ephemeris 計算西洋本命盤。
// 出生資料都是虛構的。基準值是可以獨立查證的事實：恆星黃經加歲差、球面三角公式算出的上升與天頂、
// 時區資料庫記載的日光節約時間、行星時的手算結果，不是從其他占星軟體抄來的數字。
import { beforeAll, describe, expect, it } from "vitest";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import { utcToJulianDay } from "@/core/time";
import type { BirthInput, GrahaId } from "@/core/types";
import { angularDistance, norm360 } from "@/core/zodiac";
import {
  computeWesternChart,
  essentialDignityOf,
  fortuneLongitude,
  isSunAboveHorizon,
  planetaryHourRuler,
  pointOf,
} from "./chart";
import { ASPECT_POINTS, CLASSICAL, DEFAULT_WESTERN_SETTINGS, HOUSE_SYSTEMS, PLANETS } from "./constants";
import type { WesternEphemeris } from "./ephemeris";
import { cuspsAreOrdered, houseOfLongitude } from "./houses";
import { createSwissWesternEphemeris } from "./swissWestern";
import type { HouseSystemId, PlanetId, WesternSettings } from "./types";

let west: WesternEphemeris;
let core: Ephemeris;

const SETTINGS = DEFAULT_WESTERN_SETTINGS;
const withSystem = (houseSystem: HouseSystemId): WesternSettings => ({ ...SETTINGS, houseSystem });

const TAIPEI: Omit<BirthInput, "localDateTime" | "timePrecision"> = {
  tzId: "Asia/Taipei",
  latitude: 25.0375,
  longitude: 121.5637,
};
const NEW_YORK: Omit<BirthInput, "localDateTime" | "timePrecision"> = {
  tzId: "America/New_York",
  latitude: 40.7128,
  longitude: -74.006,
};
// 極圈以內的虛構地點（北緯 69.65°）
const ARCTIC: Omit<BirthInput, "localDateTime" | "timePrecision"> = {
  tzId: "Europe/Oslo",
  latitude: 69.65,
  longitude: 18.96,
};

const birth = (
  place: Omit<BirthInput, "localDateTime" | "timePrecision">,
  localDateTime: string,
  timePrecision: BirthInput["timePrecision"] = "exact",
): BirthInput => ({ ...place, localDateTime, timePrecision });

beforeAll(async () => {
  west = await createSwissWesternEphemeris();
  core = await createSwissEphemeris();
});

describe("回歸黃道的星體位置", () => {
  it("回歸黃經等於恆星黃經加上歲差（七曜與交點）", () => {
    const shared: [PlanetId, GrahaId][] = [
      ["sun", "sun"],
      ["moon", "moon"],
      ["mercury", "mercury"],
      ["venus", "venus"],
      ["mars", "mars"],
      ["jupiter", "jupiter"],
      ["saturn", "saturn"],
    ];
    for (const utc of [Date.UTC(1950, 0, 1), Date.UTC(1984, 7, 9, 5, 30), Date.UTC(2000, 0, 1, 12), Date.UTC(2031, 10, 20, 22)]) {
      const jd = utcToJulianDay(utc);
      const sky = core.sky(jd, "lahiri", "mean");
      for (const [w, g] of shared) {
        const tropical = west.body(jd, w).longitude;
        const sidereal = sky.bodies[g].longitude;
        expect(angularDistance(tropical, norm360(sidereal + sky.ayanamsaApplied))).toBeLessThan(1e-4);
      }
      expect(
        angularDistance(west.body(jd, "meanNode").longitude, norm360(sky.bodies.rahu.longitude + sky.ayanamsaApplied)),
      ).toBeLessThan(1e-4);
      const skyTrue = core.sky(jd, "lahiri", "true");
      expect(
        angularDistance(
          west.body(jd, "trueNode").longitude,
          norm360(skyTrue.bodies.rahu.longitude + skyTrue.ayanamsaApplied),
        ),
      ).toBeLessThan(1e-4);
      // 歲差本身大約 23 到 24.5 度，確認兩套黃道真的差了這麼多
      expect(sky.ayanamsaApplied).toBeGreaterThan(22.9);
      expect(sky.ayanamsaApplied).toBeLessThan(24.6);
    }
  });

  it("J2000（2000-01-01 12:00 UTC）：太陽約 280.37°，外行星在已知的位置附近", () => {
    const jd = utcToJulianDay(Date.UTC(2000, 0, 1, 12));
    expect(west.body(jd, "sun").longitude).toBeCloseTo(280.37, 1);
    // 天王星約水瓶 14°47′、海王星約水瓶 3°11′、冥王星約射手 11°27′
    expect(angularDistance(west.body(jd, "uranus").longitude, 314.78)).toBeLessThan(0.2);
    expect(angularDistance(west.body(jd, "neptune").longitude, 303.18)).toBeLessThan(0.2);
    expect(angularDistance(west.body(jd, "pluto").longitude, 251.45)).toBeLessThan(0.2);
    // 平均交點約 125.04°；真黃赤交角約 23.44°
    expect(west.body(jd, "meanNode").longitude).toBeCloseTo(125.04, 1);
    expect(west.obliquity(jd)).toBeCloseTo(23.44, 1);
  });

  it("春分：2024-03-20 03:06 UTC 前後，太陽在牡羊 0°", () => {
    const sun = west.body(utcToJulianDay(Date.UTC(2024, 2, 20, 3, 6)), "sun").longitude;
    expect(angularDistance(sun, 0)).toBeLessThan(0.01);
  });

  it("南交點在北交點的正對面；真實交點與平均交點不同但相差不到 2°", () => {
    const b = birth(TAIPEI, "1990-05-15T08:30");
    const mean = computeWesternChart(b, { ...SETTINGS, node: "mean" }, west);
    const real = computeWesternChart(b, { ...SETTINGS, node: "true" }, west);
    for (const chart of [mean, real]) {
      const north = pointOf(chart, "northNode")!;
      const south = pointOf(chart, "southNode")!;
      expect(angularDistance(north.longitude, south.longitude)).toBeCloseTo(180, 9);
      expect(north.retrograde).toBe(false);
    }
    const gap = angularDistance(pointOf(mean, "northNode")!.longitude, pointOf(real, "northNode")!.longitude);
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(2);
  });

  it("逆行：2000-03-01 水星逆行，太陽與月亮永遠順行", () => {
    const chart = computeWesternChart(birth(TAIPEI, "2000-03-01T12:00"), SETTINGS, west);
    expect(pointOf(chart, "mercury")!.retrograde).toBe(true);
    expect(pointOf(chart, "mercury")!.speed).toBeLessThan(0);
    expect(pointOf(chart, "sun")!.retrograde).toBe(false);
    expect(pointOf(chart, "moon")!.retrograde).toBe(false);
  });

  it("每個點的星座與度數由黃經推得", () => {
    const chart = computeWesternChart(birth(NEW_YORK, "1972-11-03T21:45"), SETTINGS, west);
    for (const p of chart.points) {
      expect(p.longitude).toBeGreaterThanOrEqual(0);
      expect(p.longitude).toBeLessThan(360);
      expect(p.sign).toBe(Math.floor(p.longitude / 30));
      expect(p.sign * 30 + p.degree).toBeCloseTo(p.longitude, 9);
    }
    expect(chart.points.map((p) => p.id)).toEqual([
      ...PLANETS,
      "northNode",
      "southNode",
      "lilith",
      "fortune",
      "asc",
      "mc",
      "dsc",
      "ic",
    ]);
  });
});

describe("宮位", () => {
  const cases: BirthInput[] = [
    birth(TAIPEI, "1990-05-15T08:30"),
    birth(TAIPEI, "2003-12-01T23:10"),
    birth(NEW_YORK, "1972-11-03T21:45"),
    birth({ tzId: "Europe/Stockholm", latitude: 59.33, longitude: 18.07 }, "1988-06-21T04:05"),
    birth({ tzId: "Australia/Sydney", latitude: -33.87, longitude: 151.21 }, "1995-02-10T15:20"),
    birth({ tzId: "America/Bogota", latitude: 0.02, longitude: -74.1 }, "2010-09-23T06:00"),
  ];

  it("各種宮位制的宮頭都依黃道順序遞增繞一圈", () => {
    for (const b of cases) {
      for (const system of HOUSE_SYSTEMS) {
        const chart = computeWesternChart(b, withSystem(system), west);
        const cusps = chart.houses!.cusps.map((c) => c.longitude);
        expect(cusps).toHaveLength(12);
        expect(cuspsAreOrdered(cusps)).toBe(true);
        for (let i = 0; i < 12; i++) {
          const span = norm360(cusps[(i + 1) % 12] - cusps[i]);
          expect(span).toBeGreaterThan(0);
          expect(span).toBeLessThan(180);
        }
        expect(chart.houses!.cusps.map((c) => c.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        // 對宮的宮頭相差 180°
        for (let i = 0; i < 6; i++) expect(angularDistance(cusps[i], cusps[i + 6])).toBeCloseTo(180, 6);
      }
    }
  });

  it("象限宮位制以上升為第一宮頭、天頂為第十宮頭", () => {
    const quadrant: HouseSystemId[] = ["placidus", "koch", "regiomontanus", "campanus", "porphyry", "alcabitius"];
    for (const b of cases) {
      for (const system of quadrant) {
        const h = computeWesternChart(b, withSystem(system), west).houses!;
        expect(h.used).toBe(system);
        expect(angularDistance(h.cusps[0].longitude, h.ascendant)).toBeLessThan(1e-6);
        expect(angularDistance(h.cusps[9].longitude, h.mc)).toBeLessThan(1e-6);
      }
    }
  });

  it("整宮制的宮頭都在星座的 0°，上升落在第一宮；等宮制每宮 30°", () => {
    for (const b of cases) {
      const whole = computeWesternChart(b, withSystem("wholeSign"), west);
      for (const c of whole.houses!.cusps) expect(c.degree).toBeCloseTo(0, 9);
      expect(pointOf(whole, "asc")!.house).toBe(1);
      expect(whole.houses!.cusps[0].sign).toBe(pointOf(whole, "asc")!.sign);

      const equal = computeWesternChart(b, withSystem("equal"), west).houses!;
      for (let i = 0; i < 12; i++) {
        expect(angularDistance(equal.cusps[i].longitude, equal.ascendant + 30 * i)).toBeLessThan(1e-6);
      }
    }
  });

  it("上升與天頂和球面三角公式的結果一致", () => {
    const rad = Math.PI / 180;
    for (const b of cases) {
      const chart = computeWesternChart(b, SETTINGS, west);
      const jd = chart.meta.julianDay;
      const t = (jd - 2451545) / 36525;
      // 格林威治平恆星時（度），再加上出生地經度得到當地恆星時
      const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * t * t - (t * t * t) / 38710000;
      const ramc = norm360(gmst + b.longitude) * rad;
      const eps = chart.meta.obliquity * rad;
      const phi = b.latitude * rad;
      const mc = norm360(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) / rad);
      const asc = norm360(
        Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / rad,
      );
      // 公式用的是平恆星時，與視恆星時最多差約 0.005°，再留一點餘裕
      expect(angularDistance(chart.houses!.mc, mc)).toBeLessThan(0.02);
      expect(angularDistance(chart.houses!.ascendant, asc)).toBeLessThan(0.03);
    }
  });

  it("行星的落宮與宮頭一致；下降在第七宮頭、天底在第四宮頭", () => {
    const chart = computeWesternChart(birth(NEW_YORK, "1972-11-03T21:45"), SETTINGS, west);
    const cusps = chart.houses!.cusps.map((c) => c.longitude);
    for (const p of chart.points) expect(p.house).toBe(houseOfLongitude(p.longitude, cusps));
    expect(pointOf(chart, "asc")!.house).toBe(1);
    expect(pointOf(chart, "mc")!.house).toBe(10);
    expect(angularDistance(pointOf(chart, "dsc")!.longitude, cusps[6])).toBeLessThan(1e-6);
    expect(angularDistance(pointOf(chart, "ic")!.longitude, cusps[3])).toBeLessThan(1e-6);
  });

  it("七顆古典行星主宰的宮位合起來剛好是十二宮", () => {
    const chart = computeWesternChart(birth(TAIPEI, "2003-12-01T23:10"), SETTINGS, west);
    const ruled = CLASSICAL.flatMap((id) => pointOf(chart, id)!.rulesHouses).sort((a, b) => a - b);
    expect(ruled).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(pointOf(chart, "uranus")!.rulesHouses).toEqual([]);
  });

  it("極圈內的 Placidus 與 Koch 退回 Porphyry 並提出警告", () => {
    for (const system of ["placidus", "koch"] as const) {
      const chart = computeWesternChart(birth(ARCTIC, "1991-01-10T14:00"), withSystem(system), west);
      expect(chart.houses!.requested).toBe(system);
      expect(chart.houses!.used).toBe("porphyry");
      expect(chart.meta.warnings).toContain("house_system_fallback");
      const cusps = chart.houses!.cusps.map((c) => c.longitude);
      expect(cuspsAreOrdered(cusps)).toBe(true);
      const porphyry = computeWesternChart(birth(ARCTIC, "1991-01-10T14:00"), withSystem("porphyry"), west);
      expect(cusps).toEqual(porphyry.houses!.cusps.map((c) => c.longitude));
      expect(porphyry.meta.warnings).not.toContain("house_system_fallback");
    }
    const whole = computeWesternChart(birth(ARCTIC, "1991-01-10T14:00"), withSystem("wholeSign"), west);
    expect(whole.houses!.used).toBe("wholeSign");
    expect(whole.meta.warnings).not.toContain("house_system_fallback");
  });

  it("極圈外的高緯度（北緯 59°）仍然使用 Placidus", () => {
    const chart = computeWesternChart(
      birth({ tzId: "Europe/Stockholm", latitude: 59.33, longitude: 18.07 }, "1988-06-21T04:05"),
      SETTINGS,
      west,
    );
    expect(chart.houses!.used).toBe("placidus");
    expect(chart.meta.warnings).not.toContain("house_system_fallback");
  });
});

describe("日光節約時間與時區", () => {
  it("紐約 1987-07-04 12:00 在日光節約時間內（UTC−4）", () => {
    const chart = computeWesternChart(birth(NEW_YORK, "1987-07-04T12:00"), SETTINGS, west);
    expect(chart.meta.utcOffsetMinutes).toBe(-240);
    expect(chart.meta.utc).toBe(Date.UTC(1987, 6, 4, 16, 0));
    const expected = west.body(utcToJulianDay(Date.UTC(1987, 6, 4, 16, 0)), "sun").longitude;
    expect(pointOf(chart, "sun")!.longitude).toBeCloseTo(expected, 9);
  });

  it("同一個地點的冬天不在日光節約時間內（UTC−5）", () => {
    const chart = computeWesternChart(birth(NEW_YORK, "1987-01-04T12:00"), SETTINGS, west);
    expect(chart.meta.utcOffsetMinutes).toBe(-300);
    expect(chart.meta.utc).toBe(Date.UTC(1987, 0, 4, 17, 0));
  });

  it("台灣 1975 年夏天實施日光節約時間（UTC+9），上升點因此與 UTC+8 的算法差了十幾度", () => {
    const chart = computeWesternChart(birth(TAIPEI, "1975-07-15T12:00"), SETTINGS, west);
    expect(chart.meta.utcOffsetMinutes).toBe(540);
    expect(chart.meta.utc).toBe(Date.UTC(1975, 6, 15, 3, 0));
    const naive = west.houses(utcToJulianDay(Date.UTC(1975, 6, 15, 4, 0)), TAIPEI.latitude, TAIPEI.longitude, "placidus");
    expect(angularDistance(chart.houses!.ascendant, naive.ascendant)).toBeGreaterThan(8);
    // 沒有實施的年份維持 UTC+8
    const later = computeWesternChart(birth(TAIPEI, "1985-07-15T12:00"), SETTINGS, west);
    expect(later.meta.utcOffsetMinutes).toBe(480);
  });

  it("日光節約時間切換時重複或不存在的當地時間會提出警告", () => {
    const ambiguous = computeWesternChart(birth(NEW_YORK, "2021-11-07T01:30"), SETTINGS, west);
    expect(ambiguous.meta.warnings).toContain("local_time_ambiguous");
    expect(ambiguous.meta.utcOffsetMinutes).toBe(-240);
    const missing = computeWesternChart(birth(NEW_YORK, "2021-03-14T02:30"), SETTINGS, west);
    expect(missing.meta.warnings).toContain("local_time_nonexistent");
  });
});

describe("出生時間不明", () => {
  it("以正午計算行星，不產生宮位、軸點與福點", () => {
    const chart = computeWesternChart(birth(TAIPEI, "1990-05-15T08:30", "unknown"), SETTINGS, west);
    expect(chart.meta.warnings).toContain("time_unknown");
    expect(chart.meta.utc).toBe(Date.UTC(1990, 4, 15, 4, 0));
    expect(chart.houses).toBeNull();
    expect(chart.points.map((p) => p.id)).toEqual([...PLANETS, "northNode", "southNode", "lilith"]);
    expect(chart.points.every((p) => p.house === null && p.rulesHouses.length === 0)).toBe(true);
    expect(chart.day.isDayChart).toBeNull();
    expect(chart.day.dayRuler).toBeNull();
    expect(chart.day.hourRuler).toBeNull();
    expect(chart.aspects.every((a) => a.a !== "asc" && a.b !== "asc" && a.a !== "mc" && a.b !== "mc")).toBe(true);
  });

  it("大約的出生時間照常計算，但提出警告", () => {
    const chart = computeWesternChart(birth(TAIPEI, "1990-05-15T08:30", "approx"), SETTINGS, west);
    expect(chart.meta.warnings).toContain("time_approximate");
    expect(chart.houses).not.toBeNull();
  });
});

describe("相位", () => {
  it("每個相位都在容許度內，而且不包含上升與天頂彼此的組合", () => {
    const chart = computeWesternChart(birth(NEW_YORK, "1972-11-03T21:45"), SETTINGS, west);
    expect(chart.aspects.length).toBeGreaterThan(5);
    for (const a of chart.aspects) {
      expect(ASPECT_POINTS).toContain(a.a);
      expect(ASPECT_POINTS).toContain(a.b);
      expect(a.orb).toBeLessThanOrEqual(SETTINGS.orbs[a.type] + 1e-9);
      expect(Math.abs(a.separation - a.angle)).toBeCloseTo(a.orb, 9);
      const pa = pointOf(chart, a.a)!;
      const pb = pointOf(chart, a.b)!;
      expect(angularDistance(pa.longitude, pb.longitude)).toBeCloseTo(a.separation, 9);
      const angles = ["asc", "mc", "fortune"];
      expect(angles.includes(a.a) && angles.includes(a.b)).toBe(false);
    }
  });

  it("容許度放寬只會多出相位，縮到 0 則幾乎沒有相位", () => {
    const input = birth(NEW_YORK, "1972-11-03T21:45");
    const normal = computeWesternChart(input, SETTINGS, west);
    const wide = computeWesternChart(
      input,
      { ...SETTINGS, orbs: { conjunction: 10, opposition: 10, trine: 10, square: 10, sextile: 10 } },
      west,
    );
    const none = computeWesternChart(
      input,
      { ...SETTINGS, orbs: { conjunction: 0, opposition: 0, trine: 0, square: 0, sextile: 0 } },
      west,
    );
    const key = (a: { a: string; b: string; type: string }) => `${a.a}-${a.b}-${a.type}`;
    const wideKeys = new Set(wide.aspects.map(key));
    for (const a of normal.aspects) expect(wideKeys.has(key(a))).toBe(true);
    expect(wide.aspects.length).toBeGreaterThan(normal.aspects.length);
    expect(none.aspects).toHaveLength(0);
    expect(wide.meta.orbs.trine).toBe(10);
  });

  it("太陽與水星下合前後：逆行的水星在太陽前方時是入相", () => {
    // 2000-03-01 水星逆行，位置在太陽前方不到 1°，兩者互相靠近
    const chart = computeWesternChart(birth(TAIPEI, "2000-03-01T12:00"), SETTINGS, west);
    const conj = chart.aspects.find((a) => a.a === "sun" && a.b === "mercury");
    expect(conj?.type).toBe("conjunction");
    expect(conj?.phase).toBe("applying");
  });

  it("軸點一天繞一圈，速度遠大於行星", () => {
    const chart = computeWesternChart(birth(TAIPEI, "2000-03-01T12:00"), SETTINGS, west);
    expect(pointOf(chart, "mc")!.speed).toBeGreaterThan(300);
    expect(pointOf(chart, "mc")!.speed).toBeLessThan(420);
    expect(pointOf(chart, "asc")!.speed).toBeGreaterThan(100);
  });
});

describe("福點、晝夜與行星時", () => {
  it("福點公式：日生盤為上升 + 月亮 − 太陽，夜生盤相反", () => {
    expect(fortuneLongitude(100, 50, 80, true)).toBe(130);
    expect(fortuneLongitude(100, 50, 80, false)).toBe(70);
    expect(fortuneLongitude(350, 10, 100, true)).toBe(80);
    expect(isSunAboveHorizon(100, 280)).toBe(true); // 太陽在天頂那一側
    expect(isSunAboveHorizon(280, 100)).toBe(true);
    expect(isSunAboveHorizon(120, 100)).toBe(false); // 太陽剛過上升點，在地平線下的第一宮
  });

  it("正午出生是日生盤，午夜出生是夜生盤，福點依此計算", () => {
    const noon = computeWesternChart(birth(TAIPEI, "1990-05-15T12:00"), SETTINGS, west);
    const midnight = computeWesternChart(birth(TAIPEI, "1990-05-15T00:10"), SETTINGS, west);
    expect(noon.day.isDayChart).toBe(true);
    expect(midnight.day.isDayChart).toBe(false);
    for (const chart of [noon, midnight]) {
      const sun = pointOf(chart, "sun")!.longitude;
      const moon = pointOf(chart, "moon")!.longitude;
      const asc = chart.houses!.ascendant;
      const expected = chart.day.isDayChart ? asc + moon - sun : asc + sun - moon;
      expect(angularDistance(pointOf(chart, "fortune")!.longitude, expected)).toBeLessThan(1e-9);
      // 日出日落與晝夜判定一致
      const up = chart.meta.utc >= chart.day.sunrise! && chart.meta.utc < chart.day.sunset!;
      expect(chart.day.isDayChart).toBe(up);
    }
  });

  it("行星時依迦勒底順序輪替：一天的第 25 個小時剛好是隔天的日主星", () => {
    expect(planetaryHourRuler("sun", 0)).toBe("sun");
    expect(planetaryHourRuler("sun", 1)).toBe("venus");
    expect(planetaryHourRuler("sun", 24)).toBe("moon"); // 星期日之後是星期一
    expect(planetaryHourRuler("moon", 24)).toBe("mars");
    expect(planetaryHourRuler("saturn", 24)).toBe("sun");
  });

  it("2000-03-01（星期三）台北：白天的日主星是水星，日出前屬於星期二的夜晚", () => {
    // 當天日出約 06:20、日落約 17:52，白天每個行星時約 57.7 分鐘
    const noon = computeWesternChart(birth(TAIPEI, "2000-03-01T12:00"), SETTINGS, west);
    expect(noon.day.dayRuler).toBe("mercury");
    expect(noon.day.hourRuler).toBe("sun"); // 第 6 個小時：水、月、土、木、火、日
    const afternoon = computeWesternChart(birth(TAIPEI, "2000-03-01T16:30"), SETTINGS, west);
    expect(afternoon.day.hourRuler).toBe("jupiter"); // 第 11 個小時
    const evening = computeWesternChart(birth(TAIPEI, "2000-03-01T21:00"), SETTINGS, west);
    expect(evening.day.dayRuler).toBe("mercury");
    const beforeDawn = computeWesternChart(birth(TAIPEI, "2000-03-01T03:00"), SETTINGS, west);
    expect(beforeDawn.day.dayRuler).toBe("mars");
    expect(beforeDawn.day.hourRuler).toBe("jupiter"); // 星期二的第 21 個小時

    // 日出日落落在合理的時刻（台北時間 06:00–06:40、17:30–18:10）
    const hour = (utc: number) => ((utc / 3_600_000 + 8) % 24 + 24) % 24;
    expect(hour(noon.day.sunrise!)).toBeGreaterThan(6);
    expect(hour(noon.day.sunrise!)).toBeLessThan(6.67);
    expect(hour(noon.day.sunset!)).toBeGreaterThan(17.5);
    expect(hour(noon.day.sunset!)).toBeLessThan(18.17);
  });

  it("永晝的地點算不出日出日落，提出警告", () => {
    const chart = computeWesternChart(birth(ARCTIC, "1991-06-21T12:00"), withSystem("wholeSign"), west);
    expect(chart.meta.warnings).toContain("sunrise_unavailable");
    expect(chart.day.dayRuler).toBeNull();
    expect(chart.day.hourRuler).toBeNull();
  });
});

describe("廟旺陷弱", () => {
  it("依古典守護與擢升關係判定，只看七顆古典行星", () => {
    expect(essentialDignityOf("mars", 0)).toBe("domicile"); // 火星在牡羊
    expect(essentialDignityOf("sun", 0)).toBe("exaltation"); // 太陽在牡羊
    expect(essentialDignityOf("sun", 6)).toBe("fall"); // 太陽在天秤
    expect(essentialDignityOf("sun", 10)).toBe("detriment"); // 太陽在水瓶
    expect(essentialDignityOf("mercury", 5)).toBe("domicile"); // 水星在處女同時入廟入旺，以廟為準
    expect(essentialDignityOf("mercury", 11)).toBe("detriment"); // 水星在雙魚同時落陷入弱，以陷為準
    expect(essentialDignityOf("moon", 1)).toBe("exaltation");
    expect(essentialDignityOf("saturn", 3)).toBe("detriment");
    expect(essentialDignityOf("jupiter", 2)).toBe("detriment");
    expect(essentialDignityOf("venus", 4)).toBeNull();
    expect(essentialDignityOf("uranus", 10)).toBeNull();
    expect(essentialDignityOf("northNode", 0)).toBeNull();
  });
});

describe("不套用日光節約時間", () => {
  // 虛構的出生資料：1975 年夏季臺灣實施日光節約時間（UTC+9）
  const base: BirthInput = { ...TAIPEI, localDateTime: "1975-07-01T12:00", timePrecision: "exact" };

  it("勾選後以 UTC+8 換算，並加上提醒", () => {
    const auto = computeWesternChart(base, SETTINGS, west);
    const off = computeWesternChart({ ...base, ignoreDst: true }, SETTINGS, west);
    expect(auto.meta.utcOffsetMinutes).toBe(540);
    expect(auto.meta.warnings).not.toContain("dst_ignored");
    expect(off.meta.utcOffsetMinutes).toBe(480);
    expect(off.meta.warnings).toContain("dst_ignored");
    // 晚一小時，上升大約往前走 15 度
    expect(angularDistance(auto.houses!.ascendant, off.houses!.ascendant)).toBeGreaterThan(5);
  });

  it("和「自動套用、鐘面時間多一小時」是同一個時刻、同一張盤", () => {
    const off = computeWesternChart({ ...base, ignoreDst: true }, SETTINGS, west);
    const shifted = computeWesternChart({ ...base, localDateTime: "1975-07-01T13:00" }, SETTINGS, west);
    expect(off.houses!.ascendant).toBe(shifted.houses!.ascendant);
    expect(off.houses!.mc).toBe(shifted.houses!.mc);
    for (const id of PLANETS) expect(pointOf(off, id)!.longitude).toBe(pointOf(shifted, id)!.longitude);
  });

  it("當時沒有日光節約時間，勾選不影響結果，也不提醒", () => {
    const winter: BirthInput = { ...base, localDateTime: "1975-12-01T12:00" };
    const auto = computeWesternChart(winter, SETTINGS, west);
    const off = computeWesternChart({ ...winter, ignoreDst: true }, SETTINGS, west);
    expect(off.houses!.ascendant).toBe(auto.houses!.ascendant);
    expect(off.meta.warnings).not.toContain("dst_ignored");
  });
});
