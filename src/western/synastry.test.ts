// SPDX-License-Identifier: AGPL-3.0-only
// 合盤計算的測試。出生資料全部是虛構的。
// 基準值是可以獨立查證的事實：手算的球面中點、時區資料庫換算出的 UTC 毫秒、
// 本命盤自己算好的落宮欄位，不是從其他占星軟體抄來的數字。
import { beforeAll, describe, expect, it } from "vitest";
import { zonedToUtc, parseLocalDateTime } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { norm360 } from "@/core/zodiac";
import { computeWesternChart } from "./chart";
import { DEFAULT_ORBS, DEFAULT_WESTERN_SETTINGS } from "./constants";
import type { WesternEphemeris } from "./ephemeris";
import { cuspsAreOrdered, houseOfLongitude } from "./houses";
import {
  SYNASTRY_POINTS,
  compositeChart,
  crossAspects,
  cuspLongitudes,
  davisonSetup,
  findCrossAspect,
  greatCircleMidpoint,
  houseOverlays,
  interactionStats,
  isOppositePair,
  midpointShorterArc,
  pointsInHousesOf,
  porphyryCusps,
} from "./synastry";
import { createSwissWesternEphemeris } from "./swissWestern";
import type {
  HouseFacts,
  Orbs,
  PointId,
  PointKind,
  PointPosition,
  WesternChart,
} from "./types";

let eph: WesternEphemeris;

const SETTINGS = DEFAULT_WESTERN_SETTINGS;

// 兩組虛構的出生資料
const ALEX: BirthInput = {
  localDateTime: "1988-04-12T09:25",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 25.0375,
  longitude: 121.5637,
};
const BLAIR: BirthInput = {
  localDateTime: "1991-11-03T21:40",
  timePrecision: "exact",
  tzId: "America/New_York",
  latitude: 40.7128,
  longitude: -74.006,
};

beforeAll(async () => {
  eph = await createSwissWesternEphemeris();
});

// ---- 自己組的假盤：只填計算真的會用到的欄位，用來測邊界條件 ----

const KINDS: Partial<Record<PointId, PointKind>> = { asc: "angle", mc: "angle", northNode: "node" };

function fakePoint(id: PointId, longitude: number, speed: number): PointPosition {
  const lon = norm360(longitude);
  return {
    id,
    kind: KINDS[id] ?? "planet",
    longitude: lon,
    latitude: 0,
    speed,
    sign: Math.floor(lon / 30),
    degree: lon - Math.floor(lon / 30) * 30,
    house: null,
    retrograde: speed < 0,
    dignity: null,
    rulesHouses: [],
  };
}

function fakeHouses(cusps: number[]): HouseFacts {
  return {
    requested: "porphyry",
    used: "porphyry",
    cusps: cusps.map((longitude, i) => ({
      house: i + 1,
      longitude,
      sign: Math.floor(norm360(longitude) / 30),
      degree: norm360(longitude) - Math.floor(norm360(longitude) / 30) * 30,
    })),
    ascendant: cusps[0],
    mc: cusps[9],
    vertex: 0,
  };
}

function fakeChart(entries: [PointId, number, number?][], cusps?: number[]): WesternChart {
  return {
    meta: {
      engineVersion: "test",
      ephemeris: "test",
      ephemerisVersion: "0",
      zodiac: "tropical",
      node: "mean",
      orbs: { ...DEFAULT_ORBS },
      utc: 0,
      julianDay: 0,
      utcOffsetMinutes: 0,
      obliquity: 23.4,
      warnings: [],
    },
    points: entries.map(([id, longitude, speed = 1]) => fakePoint(id, longitude, speed)),
    houses: cusps ? fakeHouses(cusps) : null,
    aspects: [],
    day: { sunrise: null, sunset: null, isDayChart: null, dayRuler: null, hourRuler: null },
  };
}

/** 等宮的十二個宮頭，從 ascendant 起算 */
const equalCusps = (ascendant: number) => Array.from({ length: 12 }, (_, i) => norm360(ascendant + i * 30));

describe("中點取較短弧", () => {
  it("350° 與 10° 的中點是 0°，不是 180°", () => {
    expect(midpointShorterArc(350, 10)).toBeCloseTo(0, 10);
    expect(midpointShorterArc(10, 350)).toBeCloseTo(0, 10);
  });

  it("跨 0° 的其他組合也取兩點之間的那一個", () => {
    expect(midpointShorterArc(359, 1)).toBeCloseTo(0, 10);
    expect(midpointShorterArc(340, 20)).toBeCloseTo(0, 10);
    expect(midpointShorterArc(300, 60)).toBeCloseTo(0, 10);
  });

  it("不跨 0° 時就是算術平均", () => {
    expect(midpointShorterArc(0, 90)).toBeCloseTo(45, 10);
    expect(midpointShorterArc(100, 140)).toBeCloseTo(120, 10);
    expect(midpointShorterArc(170, 190)).toBeCloseTo(180, 10);
  });

  it("兩個候選中點相差 180°，取的是距離兩點都小於 90° 的那一個", () => {
    for (const [a, b] of [
      [350, 10],
      [300, 60],
      [12.5, 97.25],
      [200, 250],
    ] as const) {
      const mid = midpointShorterArc(a, b);
      const to = (x: number) => Math.abs(((norm360(mid - x) + 180) % 360) - 180);
      expect(to(a)).toBeLessThanOrEqual(90 + 1e-9);
      expect(to(b)).toBeLessThanOrEqual(90 + 1e-9);
      // 另一個候選離兩點都超過 90°
      const other = norm360(mid + 180);
      const toOther = (x: number) => Math.abs(((norm360(other - x) + 180) % 360) - 180);
      expect(toOther(a)).toBeGreaterThanOrEqual(90 - 1e-9);
    }
  });

  it("相差正好 180° 時沒有較短弧，固定取 a + 90° 並標示出來", () => {
    expect(isOppositePair(0, 180)).toBe(true);
    expect(isOppositePair(0, 179)).toBe(false);
    expect(midpointShorterArc(0, 180)).toBeCloseTo(90, 10);
    expect(midpointShorterArc(180, 0)).toBeCloseTo(270, 10);
  });

  it("交換兩個參數時，結果是同一個中點或它的對面（永不是別的角度）", () => {
    for (const [a, b] of [
      [0, 100],
      [350, 10],
      [45, 225],
      [7.5, 300],
    ] as const) {
      const one = midpointShorterArc(a, b);
      const two = midpointShorterArc(b, a);
      const gap = Math.abs(((norm360(one - two) + 180) % 360) - 180);
      expect(gap < 1e-9 || Math.abs(gap - 180) < 1e-9).toBe(true);
    }
  });
});

describe("大圓中點", () => {
  it("赤道上兩點的中點在赤道上", () => {
    const mid = greatCircleMidpoint(0, 0, 0, 90);
    expect(mid).not.toBeNull();
    expect(mid!.latitude).toBeCloseTo(0, 9);
    expect(mid!.longitude).toBeCloseTo(45, 9);
  });

  it("同一條經線上兩點的中點是緯度的平均", () => {
    const mid = greatCircleMidpoint(10, 24, 50, 24);
    expect(mid!.latitude).toBeCloseTo(30, 9);
    expect(mid!.longitude).toBeCloseTo(24, 9);
  });

  it("同緯度但相隔很多經度時，中點比兩地都更靠極地（不是算術平均）", () => {
    // 北緯 60° 相隔 120° 經度：手算 atan2(2·sin60°, cos60°) = 73.8979°
    const mid = greatCircleMidpoint(60, 0, 60, 120);
    expect(mid!.longitude).toBeCloseTo(60, 9);
    expect(mid!.latitude).toBeCloseTo((Math.atan2(2 * Math.sin((60 * Math.PI) / 180), Math.cos((60 * Math.PI) / 180)) * 180) / Math.PI, 9);
    expect(mid!.latitude).toBeCloseTo(73.8979, 3);
    expect(Math.abs(mid!.latitude - 60)).toBeGreaterThan(10);
  });

  it("跨換日線的中點不會跑到地球的另一邊", () => {
    const mid = greatCircleMidpoint(0, 170, 0, -170);
    expect(Math.abs(mid!.longitude)).toBeCloseTo(180, 9);
    expect(mid!.latitude).toBeCloseTo(0, 9);
  });

  it("兩地正好對徑時中點不唯一，回傳 null", () => {
    expect(greatCircleMidpoint(0, 0, 0, 180)).toBeNull();
    expect(greatCircleMidpoint(35, 20, -35, -160)).toBeNull();
  });
});

describe("Davison 的中間時刻與地點", () => {
  const utcOf = (b: BirthInput) => zonedToUtc(parseLocalDateTime(b.localDateTime), b.tzId).utc;

  it("時刻是兩人出生時刻的中間，以 UTC 表示", () => {
    const setup = davisonSetup(ALEX, BLAIR);
    expect(setup).not.toBeNull();
    expect(setup!.birth.tzId).toBe("UTC");
    const expected = Math.round((utcOf(ALEX) + utcOf(BLAIR)) / 2000) * 1000;
    expect(setup!.utc).toBe(expected);
    // 組出來的出生資料換算回去要是同一個時刻
    expect(utcOf(setup!.birth)).toBe(expected);
  });

  it("兩人出生在同一瞬間（不同時區）時，中間時刻就是那一瞬間", () => {
    const a: BirthInput = { ...ALEX, localDateTime: "1990-01-01T08:00", tzId: "Asia/Taipei" };
    const b: BirthInput = { ...BLAIR, localDateTime: "1989-12-31T19:00", tzId: "America/New_York" };
    expect(utcOf(a)).toBe(utcOf(b));
    const setup = davisonSetup(a, b);
    expect(setup!.utc).toBe(utcOf(a));
    expect(setup!.birth.localDateTime).toBe("1990-01-01T00:00:00");
  });

  it("相隔兩天的兩個 UTC 時刻，中間時刻是中間那一天", () => {
    const a: BirthInput = { localDateTime: "1990-01-01T00:00", timePrecision: "exact", tzId: "UTC", latitude: 0, longitude: 0 };
    const b: BirthInput = { ...a, localDateTime: "1990-01-03T00:00" };
    expect(davisonSetup(a, b)!.birth.localDateTime).toBe("1990-01-02T00:00:00");
  });

  it("地點用大圓中點，不是經緯度的算術平均", () => {
    const a: BirthInput = { localDateTime: "1990-01-01T00:00", timePrecision: "exact", tzId: "UTC", latitude: 60, longitude: 0 };
    const b: BirthInput = { ...a, latitude: 60, longitude: 120 };
    const setup = davisonSetup(a, b)!;
    const mid = greatCircleMidpoint(60, 0, 60, 120)!;
    expect(setup.latitude).toBeCloseTo(mid.latitude, 9);
    expect(setup.longitude).toBeCloseTo(mid.longitude, 9);
    expect(setup.birth.latitude).toBeCloseTo(mid.latitude, 9);
    expect(setup.antipodal).toBe(false);
  });

  it("兩地對徑時標示出來，並退回算術平均", () => {
    const a: BirthInput = { localDateTime: "1990-01-01T00:00", timePrecision: "exact", tzId: "UTC", latitude: 0, longitude: 0 };
    const b: BirthInput = { ...a, latitude: 0, longitude: 180 };
    const setup = davisonSetup(a, b)!;
    expect(setup.antipodal).toBe(true);
    expect(setup.latitude).toBeCloseTo(0, 9);
    expect(setup.longitude).toBeCloseTo(90, 9);
  });

  it("其中一人出生時間不明時算不出中間時刻", () => {
    expect(davisonSetup({ ...ALEX, timePrecision: "unknown" }, BLAIR)).toBeNull();
    expect(davisonSetup(ALEX, { ...BLAIR, timePrecision: "unknown" })).toBeNull();
  });

  it("其中一人時間是大約值時，Davison 盤也標成大約值", () => {
    expect(davisonSetup({ ...ALEX, timePrecision: "approx" }, BLAIR)!.birth.timePrecision).toBe("approx");
    expect(davisonSetup(ALEX, BLAIR)!.birth.timePrecision).toBe("exact");
  });

  it("可以直接丟回本命盤的排盤函式排出一張真盤", () => {
    const setup = davisonSetup(ALEX, BLAIR)!;
    const chart = computeWesternChart(setup.birth, SETTINGS, eph);
    expect(chart.meta.utc).toBe(setup.utc);
    expect(chart.houses).not.toBeNull();
    expect(chart.points.length).toBeGreaterThan(10);
  });
});

describe("雙人相位", () => {
  it("A→B 與 B→A 的每一組相位完全一致", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const forward = crossAspects(a, b, SETTINGS.orbs);
    const backward = crossAspects(b, a, SETTINGS.orbs);
    expect(forward.length).toBe(backward.length);
    expect(forward.length).toBeGreaterThan(0);
    for (const x of forward) {
      const mirror = findCrossAspect(backward, x.b, x.a);
      expect(mirror, `${x.a}×${x.b} 在反方向找不到`).toBeDefined();
      expect(mirror!.type).toBe(x.type);
      expect(mirror!.separation).toBeCloseTo(x.separation, 12);
      expect(mirror!.orb).toBeCloseTo(x.orb, 12);
      // 入相／出相與配對順序無關：diff 與相對速度同時變號，判定不變
      expect(mirror!.phase).toBe(x.phase);
    }
  });

  it("同一張盤互相合盤時，每個點都與自己正合，差距 0", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const list = crossAspects(a, a, SETTINGS.orbs);
    for (const id of SYNASTRY_POINTS) {
      const self = findCrossAspect(list, id, id);
      expect(self, `${id} 沒有與自己合相`).toBeDefined();
      expect(self!.type).toBe("conjunction");
      expect(self!.orb).toBeCloseTo(0, 12);
      expect(self!.phase).toBe("exact");
    }
  });

  it("不會漏掉同名星體之間的相位（A 的太陽與 B 的月亮、A 的月亮與 B 的太陽各算一次）", () => {
    const a = fakeChart([
      ["sun", 10],
      ["moon", 100],
    ]);
    const b = fakeChart([
      ["sun", 100.5],
      ["moon", 13],
    ]);
    const list = crossAspects(a, b, SETTINGS.orbs);
    expect(findCrossAspect(list, "sun", "moon")?.type).toBe("conjunction");
    expect(findCrossAspect(list, "moon", "sun")?.type).toBe("conjunction");
    expect(findCrossAspect(list, "sun", "sun")?.type).toBe("square");
    expect(findCrossAspect(list, "moon", "moon")?.type).toBe("square");
  });

  it("容許度邊界：差距剛好等於容許度算成立，再多一點就不成立", () => {
    const orbs: Orbs = { conjunction: 7, opposition: 6, trine: 6, square: 6, sextile: 6 };
    const at = (separation: number) => {
      const a = fakeChart([["sun", 0]]);
      const b = fakeChart([["sun", separation]]);
      return findCrossAspect(crossAspects(a, b, orbs, ["sun"]), "sun", "sun");
    };
    expect(at(7)?.type).toBe("conjunction");
    expect(at(7)?.orb).toBeCloseTo(7, 9);
    expect(at(7.000001)).toBeUndefined();
    expect(at(126)?.type).toBe("trine");
    expect(at(126.000001)).toBeUndefined();
    expect(at(174)?.type).toBe("opposition");
    expect(at(173.999999)).toBeUndefined();
  });

  it("容許度設成 0 時只留下正相位", () => {
    const zero: Orbs = { conjunction: 0, opposition: 0, trine: 0, square: 0, sextile: 0 };
    const a = fakeChart([["sun", 0]]);
    expect(crossAspects(a, fakeChart([["sun", 0]]), zero, ["sun"])).toHaveLength(1);
    expect(crossAspects(a, fakeChart([["sun", 0.5]]), zero, ["sun"])).toHaveLength(0);
  });

  it("只比對指定的點", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const list = crossAspects(a, b, SETTINGS.orbs, ["sun", "moon"]);
    for (const x of list) {
      expect(["sun", "moon"]).toContain(x.a);
      expect(["sun", "moon"]).toContain(x.b);
    }
  });

  it("其中一人出生時間不明時，軸點不參與比對", () => {
    const a = computeWesternChart({ ...ALEX, timePrecision: "unknown" }, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    expect(a.houses).toBeNull();
    const list = crossAspects(a, b, SETTINGS.orbs);
    expect(list.some((x) => x.a === "asc" || x.a === "mc")).toBe(false);
    expect(list.some((x) => x.b === "asc" || x.b === "mc")).toBe(true);
  });
});

describe("星體互落宮位", () => {
  it("兩個方向都算得出來，而且就是用對方的宮頭去查自己的黃經", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const { aInB, bInA } = houseOverlays(a, b);
    expect(aInB).not.toBeNull();
    expect(bInA).not.toBeNull();
    const bCusps = cuspLongitudes(b.houses!);
    for (const entry of aInB!) {
      const point = a.points.find((p) => p.id === entry.point)!;
      expect(entry.longitude).toBeCloseTo(point.longitude, 12);
      expect(entry.house).toBe(houseOfLongitude(point.longitude, bCusps));
    }
    const aCusps = cuspLongitudes(a.houses!);
    for (const entry of bInA!) {
      const point = b.points.find((p) => p.id === entry.point)!;
      expect(entry.house).toBe(houseOfLongitude(point.longitude, aCusps));
    }
  });

  it("同一張盤互相合盤時，互落宮位等於本命盤自己算好的落宮", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const { aInB, bInA } = houseOverlays(a, a);
    expect(aInB).toEqual(bInA);
    for (const entry of aInB!) {
      const point = a.points.find((p) => p.id === entry.point)!;
      expect(entry.house).toBe(point.house);
    }
  });

  it("A 的上升一定落在 B 盤的某一宮，B 的上升落在 A 盤的某一宮", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const { aInB, bInA } = houseOverlays(a, b);
    for (const list of [aInB!, bInA!]) {
      const asc = list.find((x) => x.point === "asc");
      expect(asc).toBeDefined();
      expect(asc!.house).toBeGreaterThanOrEqual(1);
      expect(asc!.house).toBeLessThanOrEqual(12);
    }
    // 自己的上升必定落在自己的第一宮
    expect(pointsInHousesOf(a.points, a.houses)!.find((x) => x.point === "asc")!.house).toBe(1);
  });

  it("對方沒有宮位時那個方向為 null，另一個方向照算", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart({ ...BLAIR, timePrecision: "unknown" }, SETTINGS, eph);
    const { aInB, bInA } = houseOverlays(a, b);
    expect(aInB).toBeNull();
    expect(bInA).not.toBeNull();
  });
});

describe("組合中點盤", () => {
  it("每個同名星體都取兩人的較短弧中點", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const composite = compositeChart(a, b, SETTINGS.orbs);
    for (const point of composite.points) {
      if (point.kind === "angle") continue;
      const pa = a.points.find((p) => p.id === point.id)!;
      const pb = b.points.find((p) => p.id === point.id)!;
      expect(point.longitude).toBeCloseTo(midpointShorterArc(pa.longitude, pb.longitude), 10);
      // 中點到兩顆星的距離都不超過 90°
      const to = (x: number) => Math.abs(((norm360(point.longitude - x) + 180) % 360) - 180);
      expect(Math.max(to(pa.longitude), to(pb.longitude))).toBeLessThanOrEqual(90 + 1e-9);
    }
  });

  it("上升與天頂也取中點，而且與 points 裡的軸點是同一個數字", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const composite = compositeChart(a, b, SETTINGS.orbs);
    expect(composite.ascendant).toBeCloseTo(midpointShorterArc(a.houses!.ascendant, b.houses!.ascendant), 10);
    expect(composite.mc).toBeCloseTo(midpointShorterArc(a.houses!.mc, b.houses!.mc), 10);
    expect(composite.points.find((p) => p.id === "asc")!.longitude).toBeCloseTo(composite.ascendant!, 10);
    expect(composite.points.find((p) => p.id === "mc")!.longitude).toBeCloseTo(composite.mc!, 10);
    expect(composite.points.find((p) => p.id === "dsc")!.longitude).toBeCloseTo(norm360(composite.ascendant! + 180), 10);
    expect(composite.points.find((p) => p.id === "ic")!.longitude).toBeCloseTo(norm360(composite.mc! + 180), 10);
  });

  it("同一張盤的組合盤就是原盤本身", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const composite = compositeChart(a, a, SETTINGS.orbs);
    expect(composite.ascendant).toBeCloseTo(a.houses!.ascendant, 9);
    for (const point of composite.points) {
      const original = a.points.find((p) => p.id === point.id)!;
      expect(point.longitude).toBeCloseTo(original.longitude, 9);
    }
  });

  it("宮頭由中點上升與中點天頂推出，第一宮頭是上升、第十宮頭是天頂", () => {
    const cusps = porphyryCusps(180, 90);
    expect(cuspsAreOrdered(cusps)).toBe(true);
    expect(cusps[0]).toBeCloseTo(180, 9);
    expect(cusps[9]).toBeCloseTo(90, 9);
    expect(cusps[3]).toBeCloseTo(270, 9);
    expect(cusps[6]).toBeCloseTo(0, 9);
    // 四個象限各 90° 時就是等宮
    expect(cusps).toEqual(equalCusps(180).map((x) => expect.closeTo(x, 9)));
  });

  it("中點軸點配不出遞增的宮頭時標示出來，而且不給宮位", () => {
    // 中點天頂落在中點上升與中點天底之間：這組軸點配不出合理的宮位
    expect(cuspsAreOrdered(porphyryCusps(0, 20))).toBe(false);
    const a = fakeChart([["sun", 10]], equalCusps(0));
    const b = fakeChart([["sun", 10]], equalCusps(40));
    // 兩張假盤的天頂都在第十宮頭（上升 + 270°），中點上升 20°、中點天頂 290°
    const composite = compositeChart(a, b, SETTINGS.orbs);
    expect(composite.cuspsOrdered).toBe(true);
    const broken = compositeChart(
      fakeChart([["sun", 10]], equalCusps(0)),
      fakeChart([["sun", 10]], [...equalCusps(40).slice(0, 9), 100, ...equalCusps(40).slice(10)]),
      SETTINGS.orbs,
    );
    expect(broken.cuspsOrdered).toBe(false);
    expect(broken.cusps).toBeNull();
    for (const point of broken.points) expect(point.house).toBeNull();
  });

  it("兩人同一顆星正好相差 180° 時標示成無法只取一個中點", () => {
    const a = fakeChart([["sun", 30]]);
    const b = fakeChart([["sun", 210]]);
    const composite = compositeChart(a, b, SETTINGS.orbs);
    const sun = composite.points.find((p) => p.id === "sun")!;
    expect(sun.ambiguous).toBe(true);
    expect(sun.longitude).toBeCloseTo(120, 9);
    const normal = compositeChart(fakeChart([["sun", 30]]), fakeChart([["sun", 40]]), SETTINGS.orbs);
    expect(normal.points.find((p) => p.id === "sun")!.ambiguous).toBe(false);
  });

  it("其中一人出生時間不明時沒有中點軸點，也沒有宮位", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart({ ...BLAIR, timePrecision: "unknown" }, SETTINGS, eph);
    const composite = compositeChart(a, b, SETTINGS.orbs);
    expect(composite.ascendant).toBeNull();
    expect(composite.cusps).toBeNull();
    expect(composite.cuspsOrdered).toBe(false);
    for (const point of composite.points) expect(point.house).toBeNull();
  });

  it("組合盤自己的相位用的是中點後的位置", () => {
    const a = fakeChart([
      ["sun", 0],
      ["moon", 100],
    ]);
    const b = fakeChart([
      ["sun", 20],
      ["moon", 140],
    ]);
    const composite = compositeChart(a, b, SETTINGS.orbs);
    // 中點：太陽 10°、月亮 120° → 相距 110°，不成相位
    expect(composite.aspects).toHaveLength(0);
    const close = compositeChart(a, fakeChart([["sun", 20], ["moon", 260]]), SETTINGS.orbs);
    // 中點：太陽 10°、月亮 180° → 相距 170°，不成相位；確認用的是中點而非原位置
    expect(close.points.find((p) => p.id === "moon")!.longitude).toBeCloseTo(180, 9);
  });
});

describe("互動次數統計", () => {
  it("各類相位的數量加起來等於總數", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const list = crossAspects(a, b, SETTINGS.orbs);
    const stats = interactionStats(list);
    expect(stats.total).toBe(list.length);
    expect(Object.values(stats.byType).reduce((s, n) => s + n, 0)).toBe(list.length);
    expect(Object.values(stats.byPhase).reduce((s, n) => s + n, 0)).toBe(list.length);
  });

  it("被觸及次數由多到少排序，而且兩邊的總和都等於相位總數", () => {
    const a = computeWesternChart(ALEX, SETTINGS, eph);
    const b = computeWesternChart(BLAIR, SETTINGS, eph);
    const stats = interactionStats(crossAspects(a, b, SETTINGS.orbs));
    for (const list of [stats.aTouched, stats.bTouched]) {
      for (let i = 1; i < list.length; i++) expect(list[i - 1].count).toBeGreaterThanOrEqual(list[i].count);
      expect(list.reduce((s, x) => s + x.count, 0)).toBe(stats.total);
    }
  });

  it("數得出來的就是手算的次數", () => {
    const a = fakeChart([
      ["sun", 0],
      ["moon", 90],
    ]);
    const b = fakeChart([
      ["sun", 1],
      ["moon", 181],
    ]);
    // A 太陽：與 B 太陽合、與 B 月亮沖 → 2 次；A 月亮：與 B 太陽刑、與 B 月亮刑 → 2 次
    const stats = interactionStats(crossAspects(a, b, SETTINGS.orbs, ["sun", "moon"]), ["sun", "moon"]);
    expect(stats.total).toBe(4);
    expect(stats.byType.conjunction).toBe(1);
    expect(stats.byType.opposition).toBe(1);
    expect(stats.byType.square).toBe(2);
    expect(stats.aTouched).toEqual([
      { point: "sun", count: 2 },
      { point: "moon", count: 2 },
    ]);
  });

  it("沒有相位時全部為 0", () => {
    const stats = interactionStats([]);
    expect(stats.total).toBe(0);
    expect(stats.byType.conjunction).toBe(0);
    expect(stats.aTouched.every((x) => x.count === 0)).toBe(true);
    expect(stats.aTouched).toHaveLength(SYNASTRY_POINTS.length);
  });
});
