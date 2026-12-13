// SPDX-License-Identifier: AGPL-3.0-only
// 衍生盤組裝器與盤種清單的測試。出生資料都是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import type { BirthInput } from "@/core/types";
import { norm360 } from "@/core/zodiac";
import { computeWesternChart } from "../chart";
import { DEFAULT_ORBS, DEFAULT_WESTERN_SETTINGS } from "../constants";
import type { WesternEphemeris } from "../ephemeris";
import { createSwissWesternEphemeris } from "../swissWestern";
import type { WesternChart } from "../types";
import { buildDerivedChart, mapChartLongitudes, placePoint, type DerivedHouses } from "./derive";
import { CHART_KINDS, chartKindById, chartKindHref } from "./registry";

/** 虛構的出生資料：2003-09-23 08:15，台南 */
const BIRTH: BirthInput = {
  localDateTime: "2003-09-23T08:15",
  timePrecision: "exact",
  tzId: "Asia/Taipei",
  latitude: 22.9999,
  longitude: 120.2269,
};

let west: WesternEphemeris;
let natal: WesternChart;

beforeAll(async () => {
  west = await createSwissWesternEphemeris();
  natal = computeWesternChart(BIRTH, DEFAULT_WESTERN_SETTINGS, west);
});

/** 等宮：第一宮從 0° 起算，每宮 30° */
const EQUAL_HOUSES: DerivedHouses = {
  requested: "equal",
  used: "equal",
  cusps: Array.from({ length: 12 }, (_, i) => i * 30),
  ascendant: 0,
  mc: 270,
  vertex: 90,
};

describe("placePoint", () => {
  it("補齊星座、星座內度數與落宮", () => {
    const p = placePoint({ id: "sun", kind: "planet", longitude: 95.5, latitude: 0, speed: 1 }, EQUAL_HOUSES.cusps);
    expect(p.sign).toBe(3); // 巨蟹
    expect(p.degree).toBeCloseTo(5.5, 9);
    expect(p.house).toBe(4);
  });

  it("黃經會收斂到 0 到 360", () => {
    expect(placePoint({ id: "mars", kind: "planet", longitude: -30, latitude: 0, speed: 0 }, null).longitude).toBe(330);
    expect(placePoint({ id: "mars", kind: "planet", longitude: 400, latitude: 0, speed: 0 }, null).longitude).toBe(40);
  });

  it("沒有宮頭時落宮是 null", () => {
    expect(placePoint({ id: "moon", kind: "planet", longitude: 10, latitude: 0, speed: 13 }, null).house).toBeNull();
  });

  it("只有行星依速度標逆行，交點與虛點不標", () => {
    expect(placePoint({ id: "mercury", kind: "planet", longitude: 0, latitude: 0, speed: -1 }, null).retrograde).toBe(
      true,
    );
    expect(placePoint({ id: "northNode", kind: "node", longitude: 0, latitude: 0, speed: -0.05 }, null).retrograde).toBe(
      false,
    );
  });

  it("廟旺陷弱用這張盤自己的星座判定", () => {
    // 火星在牡羊入廟，換算到天秤就是落陷
    expect(placePoint({ id: "mars", kind: "planet", longitude: 10, latitude: 0, speed: 0 }, null).dignity).toBe(
      "domicile",
    );
    expect(placePoint({ id: "mars", kind: "planet", longitude: 190, latitude: 0, speed: 0 }, null).dignity).toBe(
      "detriment",
    );
  });
});

describe("buildDerivedChart", () => {
  it("沒有改動任何黃經時，組出來的盤和本命盤的點一致", () => {
    const { points, houses } = mapChartLongitudes(natal, (l) => l, { moveHouses: false });
    const chart = buildDerivedChart({
      points,
      houses,
      orbs: DEFAULT_ORBS,
      natal,
      utc: natal.meta.utc,
      julianDay: natal.meta.julianDay,
    });
    for (const p of natal.points) {
      const same = chart.points.find((x) => x.id === p.id)!;
      expect(same.longitude).toBeCloseTo(p.longitude, 10);
      expect(same.house).toBe(p.house);
      expect(same.dignity).toBe(p.dignity);
      expect(same.rulesHouses).toEqual(p.rulesHouses);
    }
    expect(chart.aspects.length).toBe(natal.aspects.length);
  });

  it("上升與天頂彼此不算相位，福點也不和軸點算", () => {
    const chart = buildDerivedChart({
      points: [
        { id: "asc", kind: "angle", longitude: 0, latitude: 0, speed: 360 },
        { id: "mc", kind: "angle", longitude: 90, latitude: 0, speed: 360 },
        { id: "fortune", kind: "point", longitude: 180, latitude: 0, speed: 1 },
        { id: "sun", kind: "planet", longitude: 90, latitude: 0, speed: 1 },
      ],
      houses: EQUAL_HOUSES,
      orbs: DEFAULT_ORBS,
      natal,
      utc: natal.meta.utc,
      julianDay: natal.meta.julianDay,
    });
    expect(chart.aspects.find((a) => a.a === "asc" && a.b === "mc")).toBeUndefined();
    expect(chart.aspects.find((a) => a.a === "asc" && a.b === "fortune")).toBeUndefined();
    // 太陽與天頂合相仍然算得到
    expect(chart.aspects.find((a) => a.a === "sun" && a.b === "mc")?.type).toBe("conjunction");
  });

  it("meta 沿用本命盤的星曆資訊，時刻換成這張盤的時刻", () => {
    const utc = Date.UTC(2030, 0, 1);
    const chart = buildDerivedChart({
      points: [],
      houses: null,
      orbs: DEFAULT_ORBS,
      natal,
      utc,
      julianDay: 2_462_502.5,
    });
    expect(chart.meta.ephemeris).toBe(natal.meta.ephemeris);
    expect(chart.meta.node).toBe(natal.meta.node);
    expect(chart.meta.utc).toBe(utc);
    expect(chart.meta.julianDay).toBe(2_462_502.5);
  });
});

describe("mapChartLongitudes", () => {
  it("moveHouses 為 true 時宮頭跟著換算", () => {
    const { houses } = mapChartLongitudes(natal, (l) => norm360(l + 100), { moveHouses: true });
    expect(houses!.ascendant).toBeCloseTo(norm360(natal.houses!.ascendant + 100), 9);
    houses!.cusps.forEach((c, i) => {
      expect(c).toBeCloseTo(norm360(natal.houses!.cusps[i].longitude + 100), 9);
    });
  });

  it("moveHouses 為 false 時宮頭原封不動", () => {
    const { houses } = mapChartLongitudes(natal, (l) => norm360(l + 100), { moveHouses: false });
    expect(houses!.ascendant).toBeCloseTo(natal.houses!.ascendant, 10);
  });
});

describe("盤種清單", () => {
  it("剛好十五個分頁，而且 id 不重複", () => {
    expect(CHART_KINDS).toHaveLength(15);
    expect(new Set(CHART_KINDS.map((k) => k.id)).size).toBe(15);
  });

  it("連結帶著命盤 id 與該盤種需要的查詢參數", () => {
    expect(chartKindHref(chartKindById("natal")!, "abc")).toBe("/western/chart?id=abc");
    expect(chartKindHref(chartKindById("synastry")!, "abc")).toBe("/western/synastry?a=abc");
    expect(chartKindHref(chartKindById("division13")!, "abc")).toBe("/western/division?id=abc&n=13");
    expect(chartKindHref(chartKindById("tertiary")!, "abc")).toBe("/western/progression?id=abc&mode=tertiary");
  });

  it("命盤 id 會做網址編碼", () => {
    expect(chartKindHref(chartKindById("natal")!, "a b&c")).toBe("/western/chart?id=a+b%26c");
  });

  it("每個分頁都有名稱、說明與路由", () => {
    for (const kind of CHART_KINDS) {
      expect(kind.label.length).toBeGreaterThan(0);
      expect(kind.hint.length).toBeGreaterThan(0);
      expect(kind.path.startsWith("/western/")).toBe(true);
    }
  });
});
