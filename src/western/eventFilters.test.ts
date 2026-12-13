// SPDX-License-Identifier: AGPL-3.0-only
// 危險日期篩選的測試。事件與本命盤都是手工組出來的虛構資料。
import { describe, expect, it } from "vitest";
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { essentialDignityOf } from "./chart";
import { DEFAULT_WESTERN_SETTINGS, PLANETS } from "./constants";
import {
  EMPTY_EVENT_FILTER,
  EMPTY_FILTER_STORE,
  MAX_FILTER_PRESETS,
  eventRows,
  filterEventRows,
  filterTransitEvents,
  isFilterActive,
  sameFilter,
  sanitizeEventFilter,
  sanitizeFilterStore,
  windowAround,
  withPreset,
  withoutPreset,
  type EventFilter,
  type MaleficContext,
} from "./eventFilters";
import { houseOfLongitude } from "./houses";
import { houseRoles, maleficReport } from "./malefic";
import type { HouseIngress, TransitEvent } from "./transits";
import type { AspectId, HouseSystemId, PlanetId, PointId, PointPosition, WesternChart } from "./types";

/** 上升牡羊 0 度的整宮制：第 n 宮就是第 n 個星座 */
const CUSPS = Array.from({ length: 12 }, (_, i) => i * 30);

/**
 * 本命位置（上升牡羊 0 度的整宮制）：火星在天蠍（第八宮），火星與土星都沒有落陷或入弱。
 * 第八宮是天蠍，八宮主是火星與冥王星；冥王星在巨蟹，金星也在巨蟹，所以金星是旁星。
 * 這張盤的凶星：金星、火星、冥王星。命主星（牡羊）也是火星與冥王星。
 */
const NATAL: Record<PlanetId, number> = {
  sun: 5,
  moon: 35,
  mercury: 65,
  venus: 95,
  mars: 215,
  jupiter: 155,
  saturn: 160,
  uranus: 42,
  neptune: 72,
  pluto: 102,
};

function chart(cusps: number[] | null, used: HouseSystemId = "wholeSign"): WesternChart {
  const points: PointPosition[] = PLANETS.map((id) => {
    const longitude = norm360(NATAL[id]);
    const sign = rashiOf(longitude);
    return {
      id,
      kind: "planet",
      longitude,
      latitude: 0,
      speed: 1,
      sign,
      degree: degreeInRashi(longitude),
      house: cusps ? houseOfLongitude(longitude, cusps) : null,
      retrograde: false,
      dignity: essentialDignityOf(id, sign),
      rulesHouses: [],
    };
  });
  return {
    meta: {
      engineVersion: "test",
      ephemeris: "handmade",
      ephemerisVersion: "0",
      zodiac: "tropical",
      node: "mean",
      orbs: DEFAULT_WESTERN_SETTINGS.orbs,
      utc: 0,
      julianDay: 2_440_587.5,
      utcOffsetMinutes: 0,
      obliquity: 23.44,
      warnings: [],
    },
    points,
    houses: cusps
      ? {
          requested: used,
          used,
          cusps: cusps.map((longitude, i) => ({
            house: i + 1,
            longitude,
            sign: rashiOf(longitude),
            degree: degreeInRashi(longitude),
          })),
          ascendant: cusps[0],
          mc: cusps[9],
          vertex: 0,
        }
      : null,
    aspects: [],
    day: { sunrise: null, sunset: null, isDayChart: null, dayRuler: null, hourRuler: null },
  };
}

const natal = chart(CUSPS);
const context: MaleficContext = {
  report: maleficReport(natal, chart(CUSPS, "placidus")),
  roles: houseRoles(natal),
};

function event(utc: number, moving: PointId, type: AspectId, natalId: PointId, longitude: number): TransitEvent {
  return { utc, moving, natal: natalId, type, angle: 0, longitude, retrograde: false };
}

/** 四筆事件，依時間排序 */
const EVENTS: TransitEvent[] = [
  // 木星走到 215 度（天蠍，第八宮）合本命火星（命主星、八宮主，落第八宮）
  event(1000, "jupiter", "conjunction", "mars", 215),
  // 土星走到 5 度（牡羊，第一宮）合本命太陽
  event(2000, "saturn", "conjunction", "sun", 5),
  // 木星走到 125 度（獅子，第五宮）三分本命太陽
  event(3000, "jupiter", "trine", "sun", 125),
  // 冥王星走到 225 度（天蠍，第八宮）三分本命金星（第四宮，八宮主冥王星的旁星）
  event(4000, "pluto", "trine", "venus", 225),
];

const rows = eventRows(EVENTS, natal, context);
const filter = (part: Partial<EventFilter>) => ({ ...EMPTY_EVENT_FILTER, ...part });
const times = (f: Partial<EventFilter>) => filterEventRows(rows, filter(f)).map((r) => r.utc);

describe("補上宮位與標記", () => {
  it("本命宮位是本命星所在的宮，行運宮位是成立時行運星所在的宮", () => {
    expect(rows.map((r) => [r.natalHouse, r.movingHouse])).toEqual([
      [8, 8],
      [1, 1],
      [1, 5],
      [4, 8],
    ]);
  });

  it("標記：本命凶星、命主星、凶宮主星、本命星落凶宮、行運入凶宮、行運凶星", () => {
    expect(rows.map((r) => r.tags)).toEqual([
      // 本命火星是凶星、命主星、八宮主，落第八宮；成立時木星在第八宮；木星不是凶星
      ["natalMalefic", "chartRuler", "houseRuler", "natalHouse", "movingHouse"],
      // 土星是凶星；本命太陽什麼都不是；牡羊是第一宮
      ["movingMalefic"],
      [],
      // 本命金星是凶星（旁星）但不是凶宮主星，落第四宮；冥王星是凶星，成立時在第八宮
      ["natalMalefic", "movingHouse", "movingMalefic"],
    ]);
  });

  it("本命星是哪幾宮的宮主星", () => {
    expect(rows.map((r) => r.natalRules)).toEqual([[1, 8], [5], [5], [2, 7]]);
  });

  it("出生時間不明時宮位是 null，和宮位有關的標記都不會出現", () => {
    const unknown = chart(null);
    const ctx: MaleficContext = { report: maleficReport(unknown, unknown), roles: houseRoles(unknown) };
    const out = eventRows(EVENTS, unknown, ctx);
    expect(out.every((r) => r.natalHouse === null && r.movingHouse === null && r.natalRules.length === 0)).toBe(true);
    expect(out.map((r) => r.tags)).toEqual([[], ["movingMalefic"], [], ["movingMalefic"]]);
  });

  it("沒有凶星凶宮資料時，只剩宮位與行運凶星的標記", () => {
    expect(eventRows(EVENTS, natal, null).map((r) => r.tags)).toEqual([
      ["natalHouse", "movingHouse"],
      ["movingMalefic"],
      [],
      ["movingHouse", "movingMalefic"],
    ]);
  });
});

describe("篩選", () => {
  it("沒有勾任何條件時原樣回傳", () => {
    expect(isFilterActive(EMPTY_EVENT_FILTER)).toBe(false);
    expect(filterEventRows(rows, EMPTY_EVENT_FILTER)).toBe(rows);
  });

  it("五個欄位各自篩選", () => {
    expect(times({ moving: ["jupiter"] })).toEqual([1000, 3000]);
    expect(times({ aspects: ["trine"] })).toEqual([3000, 4000]);
    expect(times({ natal: ["sun"] })).toEqual([2000, 3000]);
    expect(times({ natalHouses: [8] })).toEqual([1000]);
    expect(times({ movingHouses: [8] })).toEqual([1000, 4000]);
  });

  it("同一欄勾幾個是其中之一", () => {
    expect(times({ moving: ["jupiter", "pluto"] })).toEqual([1000, 3000, 4000]);
    expect(times({ movingHouses: [1, 5] })).toEqual([2000, 3000]);
  });

  it("不同欄之間要同時符合", () => {
    expect(times({ moving: ["jupiter"], aspects: ["trine"] })).toEqual([3000]);
    expect(times({ moving: ["jupiter"], natalHouses: [4] })).toEqual([]);
  });

  it("凶星凶宮勾幾項，有其中一項標記就算", () => {
    expect(times({ malefic: ["natalMalefic"] })).toEqual([1000, 4000]);
    expect(times({ malefic: ["chartRuler"] })).toEqual([1000]);
    expect(times({ malefic: ["houseRuler"] })).toEqual([1000]);
    expect(times({ malefic: ["natalHouse"] })).toEqual([1000]);
    expect(times({ malefic: ["movingHouse"] })).toEqual([1000, 4000]);
    expect(times({ malefic: ["movingMalefic"] })).toEqual([2000, 4000]);
    expect(times({ malefic: ["chartRuler", "movingMalefic"] })).toEqual([1000, 2000, 4000]);
    expect(times({ malefic: ["movingMalefic"], aspects: ["trine"] })).toEqual([4000]);
  });

  it("出生時間不明的列不會通過宮位篩選", () => {
    const unknown = eventRows(EVENTS, chart(null), null);
    expect(filterEventRows(unknown, filter({ natalHouses: [1] }))).toEqual([]);
  });
});

describe("重要日期的篩選（只看行運星、相位、本命星、行運星狀態）", () => {
  const list: TransitEvent[] = [
    event(1000, "jupiter", "conjunction", "mars", 40),
    { ...event(2000, "saturn", "square", "sun", 100), retrograde: true },
    event(3000, "jupiter", "trine", "sun", 130),
    { ...event(4000, "mars", "trine", "moon", 200), retrograde: true },
  ];
  const at = (part: Partial<typeof EMPTY_EVENT_FILTER>) =>
    filterTransitEvents(list, { ...EMPTY_EVENT_FILTER, ...part }).map((e) => e.utc);

  it("沒有勾任何條件時原樣回傳", () => {
    expect(filterTransitEvents(list, EMPTY_EVENT_FILTER)).toBe(list);
  });

  it("四個欄位各自篩選，同一欄是其中之一、不同欄是同時符合", () => {
    expect(at({ moving: ["jupiter"] })).toEqual([1000, 3000]);
    expect(at({ aspects: ["trine", "square"] })).toEqual([2000, 3000, 4000]);
    expect(at({ natal: ["sun"] })).toEqual([2000, 3000]);
    expect(at({ motion: ["retrograde"] })).toEqual([2000, 4000]);
    expect(at({ motion: ["direct"], natal: ["sun"] })).toEqual([3000]);
    expect(at({ moving: ["mars"], aspects: ["conjunction"] })).toEqual([]);
  });

  it("宮位、凶星凶宮與進宮的條件不適用，不會把清單篩掉", () => {
    expect(at({ natalHouses: [8], movingHouses: [3], malefic: ["natalMalefic"] })).toEqual([1000, 2000, 3000, 4000]);
    expect(at({ aspects: ["ingress"] })).toEqual([]);
  });

  it("危險日期的清單也能依行運星狀態篩選", () => {
    expect(isFilterActive({ ...EMPTY_EVENT_FILTER, motion: ["retrograde"] })).toBe(true);
    const merged = eventRows(list, natal, context);
    expect(filterEventRows(merged, { ...EMPTY_EVENT_FILTER, motion: ["retrograde"] }).map((r) => r.utc)).toEqual([2000, 4000]);
    expect(sameFilter({ ...EMPTY_EVENT_FILTER, motion: ["direct"] }, EMPTY_EVENT_FILTER)).toBe(false);
  });
});

describe("筆數太多時只留最接近指定時刻的一段", () => {
  const list = Array.from({ length: 10 }, (_, i) => ({ utc: (i + 1) * 100 }));

  it("沒有超過上限時原樣回傳", () => {
    expect(windowAround(list, 500, 10)).toEqual({ rows: list, before: 0, after: 0 });
  });

  it("以下一筆為中心", () => {
    // 下一筆是 utc 500（索引 4）；上限 4 筆，從索引 2 開始
    const w = windowAround(list, 450, 4);
    expect(w.rows.map((r) => r.utc)).toEqual([300, 400, 500, 600]);
    expect(w).toMatchObject({ before: 2, after: 4 });
  });

  it("靠近兩端時不會超出範圍", () => {
    expect(windowAround(list, 0, 4).rows.map((r) => r.utc)).toEqual([100, 200, 300, 400]);
    const tail = windowAround(list, 99_999, 4);
    expect(tail.rows.map((r) => r.utc)).toEqual([700, 800, 900, 1000]);
    expect(tail).toMatchObject({ before: 6, after: 0 });
  });
});

describe("儲存格式", () => {
  it("看不懂的值一律丟掉，順序固定", () => {
    expect(
      sanitizeEventFilter({
        moving: ["pluto", "mars", "nope", 3],
        aspects: ["trine", "quincunx"],
        natal: "sun",
        natalHouses: [8, 13, 0, "2", 1],
        movingHouses: null,
        malefic: ["movingHouse", "natalMalefic", "eighth", "x"],
      }),
    ).toEqual({
      moving: ["mars", "pluto"],
      aspects: ["trine"],
      natal: [],
      natalHouses: [1, 8],
      movingHouses: [],
      malefic: ["natalMalefic", "movingHouse"],
      motion: [],
    });
    expect(sanitizeEventFilter({ motion: ["retrograde", "sideways", 3] }).motion).toEqual(["retrograde"]);
    expect(sanitizeEventFilter(null)).toEqual(EMPTY_EVENT_FILTER);
    expect(sanitizeFilterStore("亂寫的內容")).toEqual(EMPTY_FILTER_STORE);
  });

  it("存一組篩選：同名取代、空名稱與空篩選不存", () => {
    const a = filter({ moving: ["saturn"] });
    const b = filter({ malefic: ["natalMalefic"] });
    let store = withPreset(EMPTY_FILTER_STORE, " 土星 ", a);
    expect(store.presets).toEqual([{ name: "土星", filter: a }]);
    store = withPreset(store, "土星", b);
    expect(store.presets).toEqual([{ name: "土星", filter: b }]);
    expect(withPreset(store, "   ", a)).toBe(store);
    expect(withPreset(store, "空的", EMPTY_EVENT_FILTER)).toBe(store);
    expect(withoutPreset(store, "土星").presets).toEqual([]);
  });

  it("名稱太長會截短，組數有上限", () => {
    const f = filter({ aspects: ["square"] });
    expect(withPreset(EMPTY_FILTER_STORE, "一二三四五六七八九十一二三四五六七八九十多出來的", f).presets[0].name).toHaveLength(20);
    let store = EMPTY_FILTER_STORE;
    for (let i = 0; i < MAX_FILTER_PRESETS + 5; i++) store = withPreset(store, `第${i}組`, f);
    expect(store.presets).toHaveLength(MAX_FILTER_PRESETS);
    expect(store.presets.at(-1)!.name).toBe(`第${MAX_FILTER_PRESETS + 4}組`);
  });

  it("讀回來的內容會重新整理：重複的名稱、空的篩選都丟掉", () => {
    const store = sanitizeFilterStore({
      current: { moving: ["mars"] },
      presets: [
        { name: "甲", filter: { aspects: ["square"] } },
        { name: "甲", filter: { aspects: ["trine"] } },
        { name: "乙", filter: {} },
        { name: "", filter: { aspects: ["trine"] } },
        null,
      ],
    });
    expect(store.current.moving).toEqual(["mars"]);
    expect(store.presets).toEqual([{ name: "甲", filter: filter({ aspects: ["square"] }) }]);
  });

  it("比較兩組篩選時不看勾選順序", () => {
    expect(sameFilter(filter({ moving: ["mars", "pluto"] }), filter({ moving: ["pluto", "mars"] }))).toBe(true);
    expect(sameFilter(filter({ natalHouses: [8, 1] }), filter({ natalHouses: [1, 8] }))).toBe(true);
    expect(sameFilter(filter({ moving: ["mars"] }), filter({ natal: ["mars"] }))).toBe(false);
  });
});

describe("進宮事件", () => {
  const ingress = (utc: number, moving: PointId, fromHouse: number, house: number, backward = false): HouseIngress => ({
    utc,
    moving,
    house,
    fromHouse,
    longitude: CUSPS[(backward ? fromHouse : house) - 1],
    backward,
    retrograde: backward,
  });
  const INGRESSES: HouseIngress[] = [
    // 木星進入第八宮（凶宮）
    ingress(500, "jupiter", 7, 8),
    // 土星進入第二宮
    ingress(2500, "saturn", 1, 2),
    // 冥王星逆行退回第七宮
    ingress(4000, "pluto", 8, 7, true),
  ];
  const merged = eventRows(EVENTS, natal, context, INGRESSES);
  const mergedTimes = (f: Partial<EventFilter>) => filterEventRows(merged, filter(f)).map((r) => `${r.kind}:${r.utc}`);

  it("和相位事件合在一起依時間排列，同一刻時相位在前", () => {
    expect(merged.map((r) => `${r.kind}:${r.utc}`)).toEqual([
      "ingress:500",
      "aspect:1000",
      "aspect:2000",
      "ingress:2500",
      "aspect:3000",
      "aspect:4000",
      "ingress:4000",
    ]);
  });

  it("沒有給進宮事件時，結果和原本一樣", () => {
    expect(eventRows(EVENTS, natal, context, [])).toEqual(rows);
  });

  it("行運宮位是進入的那一宮；標記只有行運入凶宮與行運凶星", () => {
    const [intoEighth, intoSecond, backToSeventh] = merged.filter((r) => r.kind === "ingress");
    expect(intoEighth.movingHouse).toBe(8);
    expect(intoEighth.tags).toEqual(["movingHouse"]);
    expect(intoSecond.tags).toEqual(["movingMalefic"]);
    expect(backToSeventh.movingHouse).toBe(7);
    expect(backToSeventh.tags).toEqual(["movingMalefic"]);
  });

  it("「相位」欄勾進宮只看進宮事件，也可以和相位一起勾", () => {
    expect(mergedTimes({ aspects: ["ingress"] })).toEqual(["ingress:500", "ingress:2500", "ingress:4000"]);
    expect(mergedTimes({ aspects: ["ingress", "trine"] })).toEqual([
      "ingress:500",
      "ingress:2500",
      "aspect:3000",
      "aspect:4000",
      "ingress:4000",
    ]);
    expect(mergedTimes({ aspects: ["conjunction"] })).toEqual(["aspect:1000", "aspect:2000"]);
  });

  it("行運星、行運宮位、凶星凶宮的篩選對進宮事件一樣有效", () => {
    expect(mergedTimes({ moving: ["jupiter"], aspects: ["ingress"] })).toEqual(["ingress:500"]);
    expect(mergedTimes({ movingHouses: [8] })).toEqual(["ingress:500", "aspect:1000", "aspect:4000"]);
    expect(mergedTimes({ aspects: ["ingress"], malefic: ["movingHouse"] })).toEqual(["ingress:500"]);
  });

  it("進宮事件沒有本命星，勾了本命星或本命宮位就不會列出", () => {
    expect(mergedTimes({ natal: ["sun"] }).every((k) => k.startsWith("aspect"))).toBe(true);
    expect(mergedTimes({ natalHouses: [8] }).every((k) => k.startsWith("aspect"))).toBe(true);
  });

  it("儲存格式認得「進宮」", () => {
    expect(sanitizeEventFilter({ aspects: ["ingress", "square", "nonsense"] }).aspects).toEqual(["square", "ingress"]);
  });
});
