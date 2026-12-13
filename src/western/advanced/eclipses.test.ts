// SPDX-License-Identifier: AGPL-3.0-only
// 日月食的測試。
// 基準值是公開星曆都查得到的食（日期、食別、食分、沙羅序列），不是任何人的出生資料。
// 搜尋邏輯本身用假的 EclipseEngine 測，不依賴星曆。
import { beforeAll, describe, expect, it } from "vitest";
import { julianDayToUtc, utcToJulianDay } from "@/core/time";
import { DEFAULT_ORBS } from "../constants";
import { createEclipseEngine } from "./eclipseEngine";
import {
  MAX_ECLIPSE_RESULTS,
  aspectsToNatal,
  contactOrNull,
  displayMagnitude,
  eclipseDurationDays,
  lunarTypeFromFlags,
  searchEclipses,
  solarTypeFromFlags,
  type EclipseEngine,
  type EclipseEvent,
} from "./eclipses";

/** 台北，公開的城市座標 */
const TAIPEI = { longitude: 121.58, latitude: 25.05 };

let engine: EclipseEngine;

beforeAll(async () => {
  engine = await createEclipseEngine();
}, 60_000);

/** 把儒略日轉成 UTC+8 的「年-月-日」 */
const taipeiDate = (jd: number) => new Date(julianDayToUtc(jd) + 8 * 3_600_000).toISOString().slice(0, 10);
/** 把儒略日轉成 UTC+8 的「時:分」 */
const taipeiTime = (jd: number) => new Date(julianDayToUtc(jd) + 8 * 3_600_000).toISOString().slice(11, 16);

describe("旗標的解讀", () => {
  it("日食：全環食優先於全食", () => {
    expect(solarTypeFromFlags(4)).toBe("total");
    expect(solarTypeFromFlags(8)).toBe("annular");
    expect(solarTypeFromFlags(16)).toBe("partial");
    expect(solarTypeFromFlags(32 | 4)).toBe("hybrid");
    expect(solarTypeFromFlags(4 | 1)).toBe("total");
  });

  it("月食：全食、偏食、半影食", () => {
    expect(lunarTypeFromFlags(4)).toBe("total");
    expect(lunarTypeFromFlags(16)).toBe("partial");
    expect(lunarTypeFromFlags(64)).toBe("penumbral");
    expect(lunarTypeFromFlags(0)).toBe("penumbral");
  });

  it("沒有發生的階段轉成 null", () => {
    expect(contactOrNull(0)).toBeNull();
    expect(contactOrNull(Number.NaN)).toBeNull();
    expect(contactOrNull(2_460_000)).toBe(2_460_000);
  });
});

/* ---------- 搜尋邏輯：用假的星曆 ---------- */

function fakeEvent(maximum: number, kind: "solar" | "lunar"): EclipseEvent {
  const shared = {
    scope: "global" as const,
    contacts: {
      penumbralBegin: null,
      partialBegin: maximum - 0.05,
      totalBegin: null,
      maximum,
      totalEnd: null,
      partialEnd: maximum + 0.05,
      penumbralEnd: null,
    },
    magnitude: 0.5,
    sarosSeries: 100,
    sarosMember: 1,
    altitude: null,
  };
  return kind === "solar"
    ? { ...shared, kind: "solar", type: "partial" }
    : { ...shared, kind: "lunar", type: "penumbral", penumbralMagnitude: 1.2 };
}

/** 每 30 天一次食的假星曆 */
const spacedEngine: EclipseEngine = {
  solar: (from, _scope, _place, backward) => fakeEvent(backward ? from - 30 : from + 30, "solar"),
  lunar: (from, _scope, _place, backward) => fakeEvent(backward ? from - 15 : from + 15, "lunar"),
};

/** 永遠回傳同一個時刻的假星曆：用來確認不會無窮迴圈 */
const stuckEngine: EclipseEngine = {
  solar: () => fakeEvent(2_460_000, "solar"),
  lunar: () => null,
};

describe("searchEclipses", () => {
  const base = { fromJulianDay: 2_460_000, place: TAIPEI, scope: "global" as const };

  it("往後搜尋時依時間由早到晚排列，兩種食混在一起", () => {
    const events = searchEclipses(spacedEngine, {
      ...base,
      kinds: ["solar", "lunar"],
      direction: "forward",
      count: 6,
    });
    expect(events).toHaveLength(6);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].contacts.maximum).toBeGreaterThan(events[i - 1].contacts.maximum);
    }
    expect(events[0].kind).toBe("lunar");
  });

  it("往前搜尋時依時間由晚到早排列", () => {
    const events = searchEclipses(spacedEngine, {
      ...base,
      kinds: ["solar", "lunar"],
      direction: "backward",
      count: 4,
    });
    expect(events).toHaveLength(4);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].contacts.maximum).toBeLessThan(events[i - 1].contacts.maximum);
    }
  });

  it("筆數被夾在 1 到上限之間", () => {
    expect(searchEclipses(spacedEngine, { ...base, kinds: ["solar"], direction: "forward", count: 0 })).toHaveLength(1);
    expect(
      searchEclipses(spacedEngine, { ...base, kinds: ["solar"], direction: "forward", count: 999 }).length,
    ).toBeLessThanOrEqual(MAX_ECLIPSE_RESULTS);
  });

  it("星曆一直回傳同一個時刻時只取一筆，不會無窮迴圈", () => {
    const events = searchEclipses(stuckEngine, { ...base, kinds: ["solar", "lunar"], direction: "forward", count: 6 });
    expect(events).toHaveLength(1);
  });
});

describe("顯示用的小工具", () => {
  it("半影月食用半影食分", () => {
    const penumbral = fakeEvent(2_460_000, "lunar");
    expect(displayMagnitude(penumbral)).toEqual({ value: 1.2, penumbral: true });
    const solar = fakeEvent(2_460_000, "solar");
    expect(displayMagnitude(solar)).toEqual({ value: 0.5, penumbral: false });
  });

  it("整個食的長度是最外層兩個階段的間隔", () => {
    expect(eclipseDurationDays(fakeEvent(2_460_000, "solar").contacts)).toBeCloseTo(0.1, 9);
  });

  it("食的度數對本命點的相位依容許度由小到大排列", () => {
    const natal = [
      { id: "sun" as const, longitude: 10, speed: 1 },
      { id: "moon" as const, longitude: 190.5, speed: 13 },
      { id: "mars" as const, longitude: 100, speed: 0.5 },
    ];
    const hits = aspectsToNatal(11, natal, DEFAULT_ORBS);
    // 食在 11°：對沖月亮差 0.5°、合太陽差 1°、刑火星差 1°（合相排在刑之前是因為先找到）
    expect(hits.map((h) => h.b)).toEqual(["moon", "sun", "mars"]);
    expect(hits[0].type).toBe("opposition");
    expect(hits[1].type).toBe("conjunction");
    expect(hits[2].type).toBe("square");
  });
});

/* ---------- 真星曆：和公開的食核對 ---------- */

describe("真星曆的食", () => {
  it("台北看得到的接下來六次食，日期、食別與食分都與公開資料一致", () => {
    const events = searchEclipses(engine, {
      fromJulianDay: utcToJulianDay(Date.UTC(2026, 11, 13, 12, 0, 0)),
      kinds: ["solar", "lunar"],
      scope: "local",
      place: TAIPEI,
      direction: "forward",
      count: 6,
    });
    const rows = events.map((e) => ({
      date: taipeiDate(e.contacts.maximum),
      kind: e.kind,
      type: e.type,
      magnitude: Number(displayMagnitude(e).value.toFixed(2)),
    }));
    expect(rows).toEqual([
      { date: "2027-02-21", kind: "lunar", type: "penumbral", magnitude: 0.71 },
      { date: "2027-07-19", kind: "lunar", type: "penumbral", magnitude: 0.0 },
      { date: "2028-07-07", kind: "lunar", type: "partial", magnitude: 0.39 },
      { date: "2029-01-01", kind: "lunar", type: "total", magnitude: 1.25 },
      { date: "2029-12-21", kind: "lunar", type: "total", magnitude: 1.11 },
      { date: "2030-06-01", kind: "solar", type: "partial", magnitude: 0.36 },
    ]);
  }, 60_000);

  it("2028-07-07 月偏食的五個階段依序排列，食甚在 02:19 前後一分鐘內", () => {
    const events = searchEclipses(engine, {
      fromJulianDay: utcToJulianDay(Date.UTC(2028, 6, 1)),
      kinds: ["lunar"],
      scope: "local",
      place: TAIPEI,
      direction: "forward",
      count: 1,
    });
    const c = events[0].contacts;
    expect(c.penumbralBegin).not.toBeNull();
    expect(c.partialBegin).not.toBeNull();
    expect(c.totalBegin).toBeNull();
    expect(c.penumbralBegin!).toBeLessThan(c.partialBegin!);
    expect(c.partialBegin!).toBeLessThan(c.maximum);
    expect(c.maximum).toBeLessThan(c.partialEnd!);
    expect(c.partialEnd!).toBeLessThan(c.penumbralEnd!);
    expect(taipeiTime(c.maximum)).toBe("02:19");
    // 半影全程約五小時十分
    expect(eclipseDurationDays(c) * 24).toBeCloseTo(5.18, 1);
  }, 60_000);

  it("2017-08-21 的日全食：全球搜尋找得到，沙羅序列 145", () => {
    const events = searchEclipses(engine, {
      fromJulianDay: utcToJulianDay(Date.UTC(2017, 7, 1)),
      kinds: ["solar"],
      scope: "global",
      place: TAIPEI,
      direction: "forward",
      count: 1,
    });
    const e = events[0];
    expect(e.type).toBe("total");
    expect(new Date(julianDayToUtc(e.contacts.maximum)).toISOString().slice(0, 10)).toBe("2017-08-21");
    expect(e.sarosSeries).toBe(145);
    expect(e.sarosMember).toBe(22);
    expect(e.magnitude).toBeGreaterThan(1);
  }, 60_000);

  it("往前搜尋找得到 2026-08-12 的日全食", () => {
    const events = searchEclipses(engine, {
      fromJulianDay: utcToJulianDay(Date.UTC(2026, 11, 1)),
      kinds: ["solar"],
      scope: "global",
      place: TAIPEI,
      direction: "backward",
      count: 1,
    });
    expect(events[0].type).toBe("total");
    expect(new Date(julianDayToUtc(events[0].contacts.maximum)).toISOString().slice(0, 10)).toBe("2026-08-12");
  }, 60_000);
});
