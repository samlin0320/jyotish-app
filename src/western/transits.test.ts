// SPDX-License-Identifier: AGPL-3.0-only
// 行運與推運的測試。出生資料都是虛構的。
// 基準值是可以獨立查證的事實：日曆上的日數、太陽每年走一圈、
// 自製星曆的解析解，不是從其他占星軟體抄來的數字。
import { beforeAll, describe, expect, it } from "vitest";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import { utcToJulianDay } from "@/core/time";
import type { BirthInput, GrahaId } from "@/core/types";
import { angularDistance, degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { signedDifference } from "./aspects";
import { computeWesternChart, pointOf } from "./chart";
import { DEFAULT_WESTERN_SETTINGS } from "./constants";
import type { EphemerisBody, WesternEphemeris } from "./ephemeris";
import { houseOfLongitude } from "./houses";
import { createSwissWesternEphemeris } from "./swissWestern";
import {
  DEFAULT_TRANSIT_ORBS,
  TROPICAL_YEAR_DAYS,
  eventBodies,
  aspectTargets,
  computeTransitChart,
  elapsedTropicalYears,
  findCrossAspects,
  findHouseIngresses,
  findTransitEvents,
  movingPointsAt,
  progressedJulianDay,
  sanitizeTransitPrefs,
  shiftMonths,
  solarArcDegrees,
} from "./transits";
import type { PointId, PointKind, PointPosition, WesternChart } from "./types";

let west: WesternEphemeris;
let core: Ephemeris;

const DAY_MS = 86_400_000;
const SETTINGS = DEFAULT_WESTERN_SETTINGS;

/** 虛構的出生資料：1980-06-15 09:30，台北 */
const BIRTH: BirthInput = {
  localDateTime: "1980-06-15T09:30",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 25.0375,
  longitude: 121.5637,
};

beforeAll(async () => {
  west = await createSwissWesternEphemeris();
  core = await createSwissEphemeris();
});

/* ---------- 自製星曆：用來驗證搜尋演算法本身 ---------- */

/**
 * 只有一顆星在動的假星曆，黃經有解析解：
 *   L(t) = 100 + 0.03 t + 4 sin(2π t / 365)，t 為距離 base 的日數。
 * 這條曲線在 t ≈ 117 到 248 之間是遞減的（相當於逆行），
 * 所以落在那一段值域裡的度數會被穿過三次。
 */
const FAKE_BASE_JD = 2_460_000.5;
const FAKE_PERIOD = 365;
const FAKE_AMPLITUDE = 4;
const FAKE_DRIFT = 0.03;

function fakeLongitude(jd: number): number {
  const t = jd - FAKE_BASE_JD;
  return 100 + FAKE_DRIFT * t + FAKE_AMPLITUDE * Math.sin((2 * Math.PI * t) / FAKE_PERIOD);
}

function fakeSpeed(jd: number): number {
  const t = jd - FAKE_BASE_JD;
  return FAKE_DRIFT + FAKE_AMPLITUDE * ((2 * Math.PI) / FAKE_PERIOD) * Math.cos((2 * Math.PI * t) / FAKE_PERIOD);
}

const fakeEphemeris: WesternEphemeris = {
  name: "fake",
  version: "0",
  body(jd: number, body: EphemerisBody) {
    if (body === "saturn") return { longitude: norm360(fakeLongitude(jd)), latitude: 0, speed: fakeSpeed(jd) };
    return { longitude: 0, latitude: 0, speed: 0 };
  },
  houses() {
    return { cusps: Array.from({ length: 12 }, (_, i) => i * 30), ascendant: 0, mc: 270, vertex: 90 };
  },
  obliquity() {
    return 23.44;
  },
  nextSunrise() {
    return null;
  },
  nextSunset() {
    return null;
  },
};

/** 手工組一張只有指定幾個點的本命盤，用來把搜尋目標放在想要的度數上 */
function handmadeNatal(points: { id: PointId; kind?: PointKind; longitude: number }[], utc = Date.UTC(1980, 5, 15)): WesternChart {
  const made: PointPosition[] = points.map((p) => ({
    id: p.id,
    kind: p.kind ?? "planet",
    longitude: norm360(p.longitude),
    latitude: 0,
    speed: 1,
    sign: rashiOf(p.longitude),
    degree: degreeInRashi(p.longitude),
    house: null,
    retrograde: false,
    dignity: null,
    rulesHouses: [],
  }));
  return {
    meta: {
      engineVersion: "test",
      ephemeris: "test",
      ephemerisVersion: "0",
      zodiac: "tropical",
      node: "mean",
      orbs: DEFAULT_TRANSIT_ORBS,
      utc,
      julianDay: utcToJulianDay(utc),
      utcOffsetMinutes: 0,
      obliquity: 23.44,
      warnings: [],
    },
    points: made,
    houses: null,
    aspects: [],
    day: { sunrise: null, sunset: null, isDayChart: null, dayRuler: null, hourRuler: null },
  };
}

/** 測試裡把盤上的點換成星曆查得到的星體；軸點與虛點回傳 null */
function ephBodyFor(id: PointId): EphemerisBody | null {
  if (id === "northNode" || id === "southNode") return "meanNode";
  if (id === "lilith") return "meanLilith";
  if (id === "asc" || id === "mc" || id === "dsc" || id === "ic" || id === "fortune") return null;
  return id;
}

/* ---------- 二次推運的日數換算 ---------- */

describe("二次推運的日數換算", () => {
  it("一日一年的那個年是回歸年，閏年不會多推一天", () => {
    // 2000 年是閏年，整年 366 天；2001 年 365 天
    const leap = elapsedTropicalYears(Date.UTC(2000, 0, 1), Date.UTC(2001, 0, 1));
    const plain = elapsedTropicalYears(Date.UTC(2001, 0, 1), Date.UTC(2002, 0, 1));
    expect(leap * TROPICAL_YEAR_DAYS).toBeCloseTo(366, 9);
    expect(plain * TROPICAL_YEAR_DAYS).toBeCloseTo(365, 9);
    // 兩者差了一天，換成推運位移大約是 0.0027 日
    expect(leap - plain).toBeCloseTo(1 / TROPICAL_YEAR_DAYS, 12);
    expect(leap).toBeGreaterThan(1);
    expect(plain).toBeLessThan(1);
  });

  it("剛好一個回歸年之後，推運儒略日是出生加一天", () => {
    const natalUtc = Date.UTC(1980, 5, 15, 1, 30);
    const natalJd = utcToJulianDay(natalUtc);
    const target = natalUtc + TROPICAL_YEAR_DAYS * DAY_MS;
    const years = elapsedTropicalYears(natalUtc, target);
    expect(years).toBeCloseTo(1, 12);
    expect(progressedJulianDay(natalJd, years) - natalJd).toBeCloseTo(1, 12);
  });

  it("出生前的日期會得到負的推運位移", () => {
    const natalUtc = Date.UTC(1980, 5, 15);
    const years = elapsedTropicalYears(natalUtc, natalUtc - 10 * TROPICAL_YEAR_DAYS * DAY_MS);
    expect(years).toBeCloseTo(-10, 9);
  });

  it("推運盤讀的是出生後第 N 天的星曆，N 等於經過的回歸年數", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const target = Date.UTC(2026, 11, 11, 4, 0);
    const chart = computeTransitChart(natal, target, "secondary", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    const years = elapsedTropicalYears(natal.meta.utc, target);
    expect(chart.elapsedYears).toBeCloseTo(years, 12);
    expect(chart.sourceJulianDay).toBeCloseTo(natal.meta.julianDay + years, 12);
    // 1980 年出生、2026 年底的目標：經過四十幾年，推運盤只往後走四十幾天
    expect(years).toBeGreaterThan(46);
    expect(years).toBeLessThan(47);
    for (const p of chart.points) {
      const body = ephBodyFor(p.id)!;
      const direct = west.body(chart.sourceJulianDay, body);
      const expected = p.id === "southNode" ? norm360(direct.longitude + 180) : norm360(direct.longitude);
      expect(angularDistance(p.longitude, expected)).toBeLessThan(1e-9);
    }
  });
});

/* ---------- 太陽弧 ---------- */

describe("太陽弧正向推運", () => {
  it("太陽弧等於推運太陽減本命太陽", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const target = Date.UTC(2026, 11, 11, 4, 0);
    const chart = computeTransitChart(natal, target, "solarArc", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    const progressedSun = west.body(chart.sourceJulianDay, "sun").longitude;
    const natalSun = pointOf(natal, "sun")!.longitude;
    expect(chart.arc).toBeCloseTo(solarArcDegrees(natalSun, progressedSun), 12);
    // 太陽一年走一圈，四十幾年的弧度就是四十幾度
    expect(chart.arc!).toBeGreaterThan(44);
    expect(chart.arc!).toBeLessThan(48);
  });

  it("每一個點都加上同一個太陽弧，彼此的角距完全不變", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const chart = computeTransitChart(natal, Date.UTC(2010, 2, 1), "solarArc", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    const arc = chart.arc!;
    for (const p of chart.points) {
      const source = pointOf(natal, p.id)!;
      expect(angularDistance(p.longitude, norm360(source.longitude + arc))).toBeLessThan(1e-9);
    }
    // 下降與天底是上升、天頂的鏡像，不重複列
    expect(chart.points.some((p) => p.id === "dsc" || p.id === "ic")).toBe(false);
    expect(chart.points.some((p) => p.id === "asc")).toBe(true);
    const a = chart.points.find((p) => p.id === "sun")!;
    const b = chart.points.find((p) => p.id === "moon")!;
    const natalGap = angularDistance(pointOf(natal, "sun")!.longitude, pointOf(natal, "moon")!.longitude);
    expect(angularDistance(a.longitude, b.longitude)).toBeCloseTo(natalGap, 9);
  });

  it("太陽弧的推運太陽與二次推運的太陽是同一個位置", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const target = Date.UTC(2015, 7, 20, 12, 0);
    const secondary = computeTransitChart(natal, target, "secondary", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    const arc = computeTransitChart(natal, target, "solarArc", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    const secondarySun = secondary.points.find((p) => p.id === "sun")!;
    const directedSun = arc.points.find((p) => p.id === "sun")!;
    expect(angularDistance(secondarySun.longitude, directedSun.longitude)).toBeLessThan(1e-9);
  });
});

/* ---------- 跨盤相位與容許度 ---------- */

describe("行運對本命的相位", () => {
  const natal = [{ id: "sun" as PointId, longitude: 100, speed: 1 }];

  it("差距剛好等於容許度時算成立，超過一點就不成立", () => {
    const inside = findCrossAspects([{ id: "mars", longitude: 102, speed: 0.5 }], natal, DEFAULT_TRANSIT_ORBS);
    expect(inside).toHaveLength(1);
    expect(inside[0].type).toBe("conjunction");
    expect(inside[0].orb).toBeCloseTo(2, 12);

    const outside = findCrossAspects([{ id: "mars", longitude: 102.001, speed: 0.5 }], natal, DEFAULT_TRANSIT_ORBS);
    expect(outside).toHaveLength(0);
  });

  it("六分相的容許度是 1.5 度，和其他相位分開", () => {
    expect(findCrossAspects([{ id: "mars", longitude: 161.5, speed: 1 }], natal, DEFAULT_TRANSIT_ORBS)).toHaveLength(1);
    expect(findCrossAspects([{ id: "mars", longitude: 161.51, speed: 1 }], natal, DEFAULT_TRANSIT_ORBS)).toHaveLength(0);
    // 同樣的 1.51 度差距，四分相（容許度 2 度）還算成立
    expect(findCrossAspects([{ id: "mars", longitude: 191.51, speed: 1 }], natal, DEFAULT_TRANSIT_ORBS)).toHaveLength(1);
  });

  it("入相／出相只看行運星體的方向，本命點當成不動", () => {
    // 本命點的速度很大，但不應該影響判定
    const fastNatal = [{ id: "sun" as PointId, longitude: 100, speed: 99 }];
    const approaching = findCrossAspects([{ id: "saturn", longitude: 98.5, speed: 0.1 }], fastNatal, DEFAULT_TRANSIT_ORBS);
    expect(approaching[0].phase).toBe("applying");
    const leaving = findCrossAspects([{ id: "saturn", longitude: 101.5, speed: 0.1 }], fastNatal, DEFAULT_TRANSIT_ORBS);
    expect(leaving[0].phase).toBe("separating");
    // 逆行時方向相反
    const retroApproaching = findCrossAspects(
      [{ id: "saturn", longitude: 101.5, speed: -0.1 }],
      fastNatal,
      DEFAULT_TRANSIT_ORBS,
    );
    expect(retroApproaching[0].phase).toBe("applying");
  });

  it("十二個星體對十七個本命點，每一組都只算一次", () => {
    const chart = computeWesternChart(BIRTH, SETTINGS, west);
    const transit = computeTransitChart(chart, Date.UTC(2026, 11, 11), "transit", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    const seen = new Set(transit.aspects.map((a) => `${a.moving}-${a.natal}-${a.type}`));
    expect(seen.size).toBe(transit.aspects.length);
    expect(transit.points).toHaveLength(12);
    for (const a of transit.aspects) {
      expect(a.orb).toBeLessThanOrEqual(DEFAULT_TRANSIT_ORBS[a.type] + 1e-9);
    }
  });
});

/* ---------- 正相位的目標度數 ---------- */

describe("正相位的目標度數", () => {
  it("合相與對分相各一個，其餘相位在本命點兩側各一個", () => {
    expect(aspectTargets(100, 0)).toEqual([100]);
    expect(aspectTargets(100, 180)).toEqual([280]);
    expect(aspectTargets(100, 90)).toEqual([190, 10]);
    expect(aspectTargets(10, 60)).toEqual([70, 310]);
  });
});

/* ---------- 事件搜尋 ---------- */

describe("重要行運的日期", () => {
  it("二分搜尋收斂到設定的精度內", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const from = Date.UTC(2026, 0, 1);
    const to = Date.UTC(2027, 0, 1);
    const toleranceDays = 1 / 24;
    const { events } = findTransitEvents(
      { natal, from, to, settings: SETTINGS, bodies: ["saturn", "jupiter"], toleranceDays },
      west,
    );
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) {
      const target = pointOf(natal, e.natal)!.longitude;
      const distance = angularDistance(e.longitude, norm360(target + e.angle));
      const mirror = angularDistance(e.longitude, norm360(target - e.angle));
      const speed = Math.abs(west.body(utcToJulianDay(e.utc), ephBodyFor(e.moving)!).speed);
      // 時間誤差不超過半個精度，換算成角度就是速度乘上這段時間
      expect(Math.min(distance, mirror)).toBeLessThan(speed * toleranceDays + 1e-6);
      expect(e.utc).toBeGreaterThanOrEqual(from);
      expect(e.utc).toBeLessThanOrEqual(to);
    }
  });

  it("精度設得更細時，誤差跟著變小", () => {
    const natal = handmadeNatal([{ id: "sun", longitude: 105.5 }]);
    const base = (jd: number) => (jd - 2_440_587.5) * DAY_MS;
    const options = {
      natal,
      from: base(FAKE_BASE_JD),
      to: base(FAKE_BASE_JD + 100),
      settings: SETTINGS,
      bodies: ["saturn" as PointId],
      natalPoints: ["sun" as PointId],
      aspects: ["conjunction" as const],
    };
    const coarse = findTransitEvents({ ...options, toleranceDays: 1 }, fakeEphemeris);
    const fine = findTransitEvents({ ...options, toleranceDays: 1 / 1440 }, fakeEphemeris);
    expect(coarse.events).toHaveLength(1);
    expect(fine.events).toHaveLength(1);
    const error = (lon: number) => Math.abs(angularDistance(lon, 105.5));
    expect(error(fine.events[0].longitude)).toBeLessThan(error(coarse.events[0].longitude));
    expect(error(fine.events[0].longitude)).toBeLessThan(1e-4);
  });

  it("逆行會讓同一個相位在同一段期間裡成立三次（自製星曆的解析解）", () => {
    const natal = handmadeNatal([{ id: "sun", longitude: 105.5 }]);
    const base = (jd: number) => (jd - 2_440_587.5) * DAY_MS;
    const { events } = findTransitEvents(
      {
        natal,
        from: base(FAKE_BASE_JD),
        to: base(FAKE_BASE_JD + FAKE_PERIOD),
        settings: SETTINGS,
        bodies: ["saturn"],
        natalPoints: ["sun"],
        aspects: ["conjunction"],
        toleranceDays: 1 / 1440,
      },
      fakeEphemeris,
    );
    expect(events).toHaveLength(3);
    for (const e of events) {
      expect(angularDistance(e.longitude, 105.5)).toBeLessThan(1e-3);
    }
    // 第一次與第三次是順行，中間那次是逆行
    expect(events.map((e) => e.retrograde)).toEqual([false, true, false]);
    // 三次都落在曲線遞減的那一段前後：第一次在最高點之前，第三次在最低點之後
    const days = events.map((e) => utcToJulianDay(e.utc) - FAKE_BASE_JD);
    expect(days[0]).toBeLessThan(117.5);
    expect(days[1]).toBeGreaterThan(117.5);
    expect(days[1]).toBeLessThan(247.6);
    expect(days[2]).toBeGreaterThan(247.6);
  });

  it("真實的土星逆行也會讓同一個合相成立三次", () => {
    const from = Date.UTC(2025, 0, 1);
    const to = Date.UTC(2026, 5, 30);
    // 掃出這段期間土星逆行走過的那一段弧，取中點當本命度數。
    // 這幾年土星在雙魚末到牡羊初，黃經會跨過 0 度，所以要用有號角差算中點
    const retro: number[] = [];
    for (let jd = utcToJulianDay(from); jd <= utcToJulianDay(to); jd += 1) {
      const s = west.body(jd, "saturn");
      if (s.speed < 0) retro.push(s.longitude);
    }
    expect(retro.length).toBeGreaterThan(100);
    const start = retro[0];
    const end = retro[retro.length - 1];
    const target = norm360(start + signedDifference(start, end) / 2);
    // 逆行一趟退了好幾度
    expect(Math.abs(signedDifference(start, end))).toBeGreaterThan(3);
    const natal = handmadeNatal([{ id: "sun", longitude: target }]);
    const { events } = findTransitEvents(
      {
        natal,
        from,
        to,
        settings: SETTINGS,
        bodies: ["saturn"],
        natalPoints: ["sun"],
        aspects: ["conjunction"],
      },
      west,
    );
    expect(events).toHaveLength(3);
    expect(events.map((e) => e.retrograde)).toEqual([false, true, false]);
    // 三次的日期由早到晚，且彼此相隔好幾週
    expect(events[1].utc - events[0].utc).toBeGreaterThan(14 * DAY_MS);
    expect(events[2].utc - events[1].utc).toBeGreaterThan(14 * DAY_MS);
  });

  it("區間顛倒或長度為零時回傳空清單", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const utc = Date.UTC(2026, 0, 1);
    expect(findTransitEvents({ natal, from: utc, to: utc, settings: SETTINGS }, west).events).toHaveLength(0);
    expect(
      findTransitEvents({ natal, from: utc, to: utc - DAY_MS, settings: SETTINGS }, west).events,
    ).toHaveLength(0);
  });

  it("超過上限時標記 truncated", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const result = findTransitEvents(
      {
        natal,
        from: Date.UTC(2026, 0, 1),
        to: Date.UTC(2027, 0, 1),
        settings: SETTINGS,
        bodies: ["sun"],
        maxEvents: 5,
      },
      west,
    );
    expect(result.truncated).toBe(true);
    expect(result.events).toHaveLength(5);
  });
});

/* ---------- 行運盤的位置 ---------- */

describe("行運盤的位置", () => {
  it("以本命宮頭判定落宮，交點依速度標逆行", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const cusps = natal.houses!.cusps.map((c) => c.longitude);
    const points = movingPointsAt(utcToJulianDay(Date.UTC(2026, 11, 11)), SETTINGS, west, cusps);
    expect(points).toHaveLength(12);
    for (const p of points) {
      expect(p.house).toBeGreaterThanOrEqual(1);
      expect(p.house).toBeLessThanOrEqual(12);
      expect(p.sign).toBe(rashiOf(p.longitude));
      expect(p.degree).toBeCloseTo(degreeInRashi(p.longitude), 9);
    }
    // 平均交點永遠逆行
    expect(points.find((p) => p.id === "northNode")!.retrograde).toBe(true);
    expect(points.find((p) => p.id === "southNode")!.retrograde).toBe(true);
    // 南北交點永遠相對
    const north = points.find((p) => p.id === "northNode")!.longitude;
    const south = points.find((p) => p.id === "southNode")!.longitude;
    expect(angularDistance(north, south)).toBeCloseTo(180, 9);
  });

  it("行運的回歸黃經等於印度盤的恆星黃經加上歲差", () => {
    // 兩邊走的是不同的程式路徑（core/swissEphemeris 與 western/swissWestern），
    // 可以互相驗算。2026 年的 Lahiri 歲差約 24°14′，和本命盤那一輪 1980 年的 23°35′ 不同。
    const jd = utcToJulianDay(Date.UTC(2026, 11, 11, 3, 15));
    const points = movingPointsAt(jd, SETTINGS, west, null);
    const sky = core.sky(jd, "lahiri", "mean");
    const pairs: [PointId, GrahaId][] = [
      ["sun", "sun"],
      ["moon", "moon"],
      ["mercury", "mercury"],
      ["venus", "venus"],
      ["mars", "mars"],
      ["jupiter", "jupiter"],
      ["saturn", "saturn"],
      ["northNode", "rahu"],
      ["southNode", "ketu"],
    ];
    for (const [w, g] of pairs) {
      const p = points.find((x) => x.id === w)!;
      expect(angularDistance(p.longitude, norm360(sky.bodies[g].longitude + sky.ayanamsaApplied))).toBeLessThan(1e-4);
    }
    expect(sky.ayanamsaApplied).toBeGreaterThan(24.2);
    expect(sky.ayanamsaApplied).toBeLessThan(24.3);
  });

  it("沒有宮位的本命盤（出生時間不明）落宮為 null", () => {
    const natal = computeWesternChart({ ...BIRTH, timePrecision: "unknown" }, SETTINGS, west);
    expect(natal.houses).toBeNull();
    const chart = computeTransitChart(natal, Date.UTC(2026, 11, 11), "transit", SETTINGS, DEFAULT_TRANSIT_ORBS, west);
    for (const p of chart.points) expect(p.house).toBeNull();
  });
});

/* ---------- 偏好設定 ---------- */

describe("行運的偏好設定", () => {
  it("看不懂的欄位用預設值，數字夾在合理範圍內", () => {
    expect(sanitizeTransitPrefs(null)).toEqual({
      technique: "transit",
      orbs: DEFAULT_TRANSIT_ORBS,
      monthsBefore: 12,
      monthsAfter: 12,
      includeFast: false,
      includeMoon: false,
      showDegrees: false,
    });
    const messy = sanitizeTransitPrefs({
      technique: "甲乙丙",
      orbs: { conjunction: 999, sextile: -5, square: "x" },
      monthsBefore: 0,
      monthsAfter: 999,
      includeMoon: "yes",
    });
    expect(messy.technique).toBe("transit");
    expect(messy.orbs.conjunction).toBe(12);
    expect(messy.orbs.sextile).toBe(0);
    expect(messy.orbs.square).toBe(DEFAULT_TRANSIT_ORBS.square);
    expect(messy.monthsBefore).toBe(1);
    expect(messy.monthsAfter).toBe(60);
    expect(messy.includeFast).toBe(false);
    expect(messy.includeMoon).toBe(false);
  });

  it("依偏好組出事件清單要掃的星體", () => {
    expect(eventBodies(false, false)).not.toContain("sun");
    expect(eventBodies(false, false)).not.toContain("moon");
    expect(eventBodies(true, false)).toContain("sun");
    expect(eventBodies(true, false)).toContain("venus");
    expect(eventBodies(true, false)).not.toContain("moon");
    expect(eventBodies(false, true)).toContain("moon");
    expect(eventBodies(false, false)).toContain("saturn");
  });

  it("往前往後移動月份", () => {
    expect(shiftMonths(Date.UTC(2026, 11, 11), 1)).toBe(Date.UTC(2027, 0, 11));
    expect(shiftMonths(Date.UTC(2026, 11, 11), -12)).toBe(Date.UTC(2025, 11, 11));
  });
});

describe("行運星進入本命宮位的日期", () => {
  const base = (jd: number) => (jd - 2_440_587.5) * DAY_MS;
  /** 第一宮宮頭在 105 度，之後每 30 度一宮；自製星曆的土星從 100 度（第十二宮）出發 */
  const CUSPS = Array.from({ length: 12 }, (_, i) => norm360(105 + 30 * i));
  const withHouses = (natal: WesternChart, cusps: number[]): WesternChart => ({
    ...natal,
    houses: {
      requested: "wholeSign",
      used: "wholeSign",
      cusps: cusps.map((longitude, i) => ({
        house: i + 1,
        longitude,
        sign: rashiOf(longitude),
        degree: degreeInRashi(longitude),
      })),
      ascendant: cusps[0],
      mc: cusps[9],
      vertex: 0,
    },
  });
  const fakeNatal = withHouses(handmadeNatal([{ id: "sun", longitude: 10 }]), CUSPS);
  const fakeOptions = {
    natal: fakeNatal,
    from: base(FAKE_BASE_JD),
    to: base(FAKE_BASE_JD + 365),
    settings: SETTINGS,
    bodies: ["saturn" as PointId],
  };

  it("逆行回頭時同一個宮頭跨過三次：進入、退回、再進入", () => {
    const { events, truncated } = findHouseIngresses(fakeOptions, fakeEphemeris);
    expect(truncated).toBe(false);
    expect(events.map((e) => e.house)).toEqual([1, 12, 1]);
    expect(events.map((e) => e.fromHouse)).toEqual([12, 1, 12]);
    expect(events.map((e) => e.backward)).toEqual([false, true, false]);
    expect(events.map((e) => e.retrograde)).toEqual([false, true, false]);
    // 三次都落在解析解算得出來的區段：遞增（t<117）、遞減（117–248）、再遞增（t>248）
    const t = events.map((e) => utcToJulianDay(e.utc) - FAKE_BASE_JD);
    expect(t[0]).toBeLessThan(117);
    expect(t[1]).toBeGreaterThan(117);
    expect(t[1]).toBeLessThan(248);
    expect(t[2]).toBeGreaterThan(248);
    for (const e of events) {
      const jd = utcToJulianDay(e.utc);
      // 時間誤差在一分鐘內，換算成角度是速度乘上這段時間
      expect(Math.abs(signedDifference(105, fakeLongitude(jd)))).toBeLessThan(Math.abs(fakeSpeed(jd)) / 1440 + 1e-9);
      // 回傳的時刻已經越過宮頭：那一刻就在進入的那一宮
      expect(houseOfLongitude(e.longitude, CUSPS)).toBe(e.house);
      expect(e.moving).toBe("saturn");
    }
  });

  it("沒有跨過的宮頭不會列出；沒有宮位（出生時間不明）時回傳空的結果", () => {
    // 這顆星一整年只在 100 到 111 度之間，碰不到 135 度以後的宮頭
    const { events } = findHouseIngresses(fakeOptions, fakeEphemeris);
    expect(events.every((e) => e.house === 1 || e.house === 12)).toBe(true);
    const unknown = findHouseIngresses({ ...fakeOptions, natal: handmadeNatal([{ id: "sun", longitude: 10 }]) }, fakeEphemeris);
    expect(unknown).toEqual({ events: [], truncated: false });
  });

  it("筆數達到上限時提早停止並回報", () => {
    const { events, truncated } = findHouseIngresses({ ...fakeOptions, maxEvents: 2 }, fakeEphemeris);
    expect(events).toHaveLength(2);
    expect(truncated).toBe(true);
  });

  it("真實星曆：太陽一年依序走過十二宮，進去之後確實在那一宮", () => {
    const natal = computeWesternChart(BIRTH, SETTINGS, west);
    const cusps = natal.houses!.cusps.map((c) => c.longitude);
    const from = Date.UTC(2026, 0, 1);
    const to = Date.UTC(2027, 0, 1);
    const { events } = findHouseIngresses({ natal, from, to, settings: SETTINGS, bodies: ["sun"] }, west);
    // 太陽一年走 359.76 度，剛好卡在邊界時會少一筆
    expect(events.length).toBeGreaterThanOrEqual(11);
    expect(events.length).toBeLessThanOrEqual(12);
    expect(new Set(events.map((e) => e.house)).size).toBe(events.length);
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      expect(e.backward).toBe(false);
      expect(e.retrograde).toBe(false);
      expect(e.house).toBe((e.fromHouse % 12) + 1);
      if (i > 0) expect(e.fromHouse).toBe(events[i - 1].house);
      expect(houseOfLongitude(e.longitude, cusps)).toBe(e.house);
      // 三小時後（遠大於搜尋精度）太陽在進入的那一宮，三小時前還在原本那一宮
      const after = west.body(utcToJulianDay(e.utc) + 0.125, "sun").longitude;
      const before = west.body(utcToJulianDay(e.utc) - 0.125, "sun").longitude;
      expect(houseOfLongitude(norm360(after), cusps)).toBe(e.house);
      expect(houseOfLongitude(norm360(before), cusps)).toBe(e.fromHouse);
      expect(e.utc).toBeGreaterThanOrEqual(from);
      expect(e.utc).toBeLessThanOrEqual(to);
    }
  });

  it("真實星曆：平均月交點一路往回走，每一筆都是退到前一宮", () => {
    const natal = computeWesternChart(BIRTH, { ...SETTINGS, node: "mean" }, west);
    const { events } = findHouseIngresses(
      {
        natal,
        from: Date.UTC(2026, 0, 1),
        to: Date.UTC(2030, 0, 1),
        settings: { ...SETTINGS, node: "mean" },
        bodies: ["northNode"],
      },
      west,
    );
    // 月交點 18.6 年走一圈，四年約走 77 度，會跨過兩到四個宮頭
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events.length).toBeLessThanOrEqual(5);
    for (const e of events) {
      expect(e.backward).toBe(true);
      expect(e.fromHouse).toBe((e.house % 12) + 1);
      expect(houseOfLongitude(e.longitude, natal.houses!.cusps.map((c) => c.longitude))).toBe(e.house);
    }
  });
});
