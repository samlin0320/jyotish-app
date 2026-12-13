// SPDX-License-Identifier: AGPL-3.0-only
// 「危險日期」清單的篩選：把每筆事件補上宮位與凶星凶宮的標記，再依使用者勾選的條件過濾。
// 純函式，不依賴 React 或瀏覽器；儲存的部分在 components/western/transit/filters.ts。
import { pointOf } from "./chart";
import { ASPECTS } from "./constants";
import { houseOfLongitude } from "./houses";
import {
  MALEFIC_HOUSES,
  MALEFIC_PLANETS,
  housesRuledBy,
  maleficPointSet,
  type HouseRoles,
  type MaleficReport,
} from "./malefic";
import { natalCusps, type HouseIngress, type TransitEvent } from "./transits";
import type { AspectId, PlanetId, PointId, WesternChart } from "./types";

/**
 * 凶星凶宮的標記：
 * natalMalefic ＝ 本命星是這張盤的凶星；chartRuler ＝ 本命星是命主星；
 * houseRuler ＝ 本命星是凶宮（3、6、8、12）的宮主星；natalHouse ＝ 本命星落在凶宮；
 * movingHouse ＝ 成立時行運星走在本命凶宮；movingMalefic ＝ 行運星是火土天海冥。
 */
export type MaleficTag = "natalMalefic" | "chartRuler" | "houseRuler" | "natalHouse" | "movingHouse" | "movingMalefic";

export const MALEFIC_TAGS: MaleficTag[] = [
  "natalMalefic",
  "chartRuler",
  "houseRuler",
  "natalHouse",
  "movingHouse",
  "movingMalefic",
];

/** 「相位」欄可以勾的值：五種相位，加上「進宮」（行運星進入本命宮位） */
export type EventTypeId = AspectId | "ingress";

export const EVENT_TYPES: EventTypeId[] = [...ASPECTS.map((a) => a.id), "ingress"];

/** 「行運星狀態」欄可以勾的值 */
export type MotionId = "direct" | "retrograde";

export const MOTIONS: MotionId[] = ["direct", "retrograde"];

/** 每個欄位勾選的值；空陣列代表「不限」 */
export interface EventFilter {
  moving: PointId[];
  aspects: EventTypeId[];
  natal: PointId[];
  natalHouses: number[];
  movingHouses: number[];
  malefic: MaleficTag[];
  /** 行運星順行或逆行 */
  motion: MotionId[];
}

export const EMPTY_EVENT_FILTER: EventFilter = {
  moving: [],
  aspects: [],
  natal: [],
  natalHouses: [],
  movingHouses: [],
  malefic: [],
  motion: [],
};

/** 一筆相位事件：行運星與本命星成正相位 */
export interface AspectRow extends TransitEvent {
  kind: "aspect";
  /** 本命星在本命盤的宮位；出生時間不明時為 null */
  natalHouse: number | null;
  /** 成立時行運星落在本命盤的第幾宮；出生時間不明時為 null */
  movingHouse: number | null;
  /** 本命星是哪幾宮的宮主星（1 代表命主星） */
  natalRules: number[];
  tags: MaleficTag[];
}

/** 一筆進宮事件：行運星跨過本命宮頭。沒有本命星，所以只會有行運入凶宮、行運凶星兩種標記 */
export interface IngressRow extends HouseIngress {
  kind: "ingress";
  /** 進入的宮位，和 house 相同；放在這裡是為了和相位事件共用「行運宮位」這一欄 */
  movingHouse: number;
  tags: MaleficTag[];
}

export type EventRow = AspectRow | IngressRow;

/** 判定凶星凶宮要用的資料：凶星報告，加上各宮的宮主星（出生時間不明時為 null） */
export interface MaleficContext {
  report: MaleficReport;
  roles: HouseRoles | null;
}

/**
 * 把事件補上宮位（用頁面目前的宮位制）與凶星凶宮標記。
 * 有給進宮事件時，和相位事件合在一起依時間排列。
 */
export function eventRows(events: TransitEvent[], natal: WesternChart, malefic: MaleficContext | null): AspectRow[];
export function eventRows(
  events: TransitEvent[],
  natal: WesternChart,
  malefic: MaleficContext | null,
  ingresses: HouseIngress[],
): EventRow[];
export function eventRows(
  events: TransitEvent[],
  natal: WesternChart,
  malefic: MaleficContext | null,
  ingresses: HouseIngress[] = [],
): EventRow[] {
  const cusps = natalCusps(natal);
  const natalMalefic = malefic ? maleficPointSet(malefic.report) : new Set<PointId>();
  const roles = malefic?.roles ?? null;
  const aspectRows = events.map((e): AspectRow => {
    const natalHouse = pointOf(natal, e.natal)?.house ?? null;
    const movingHouse = cusps ? houseOfLongitude(e.longitude, cusps) : null;
    const natalRules = housesRuledBy(roles, e.natal);
    const tags: MaleficTag[] = [];
    if (natalMalefic.has(e.natal)) tags.push("natalMalefic");
    if (natalRules.includes(1)) tags.push("chartRuler");
    if (natalRules.some((h) => MALEFIC_HOUSES.includes(h))) tags.push("houseRuler");
    if (natalHouse !== null && MALEFIC_HOUSES.includes(natalHouse)) tags.push("natalHouse");
    if (movingHouse !== null && MALEFIC_HOUSES.includes(movingHouse)) tags.push("movingHouse");
    if (MALEFIC_PLANETS.includes(e.moving as PlanetId)) tags.push("movingMalefic");
    return { ...e, kind: "aspect", natalHouse, movingHouse, natalRules, tags };
  });
  if (ingresses.length === 0) return aspectRows;
  const ingressRows = ingresses.map((e): IngressRow => {
    const tags: MaleficTag[] = [];
    if (MALEFIC_HOUSES.includes(e.house)) tags.push("movingHouse");
    if (MALEFIC_PLANETS.includes(e.moving as PlanetId)) tags.push("movingMalefic");
    return { ...e, kind: "ingress", movingHouse: e.house, tags };
  });
  // 兩邊各自已經依時間排好；同一刻時相位排在前面
  return [...aspectRows, ...ingressRows].sort((a, b) => a.utc - b.utc || (a.kind === b.kind ? 0 : a.kind === "aspect" ? -1 : 1));
}

export function isFilterActive(filter: EventFilter): boolean {
  return (
    filter.moving.length > 0 ||
    filter.aspects.length > 0 ||
    filter.natal.length > 0 ||
    filter.natalHouses.length > 0 ||
    filter.movingHouses.length > 0 ||
    filter.malefic.length > 0 ||
    filter.motion.length > 0
  );
}

/**
 * 同一欄勾了幾個值是「其中之一」，不同欄之間是「同時符合」。
 * 凶星凶宮勾了幾項，是有其中任何一項標記就算。
 * 進宮事件沒有本命星，所以勾了本命星或本命宮位之後就不會列出。
 */
export function filterEventRows(rows: EventRow[], filter: EventFilter): EventRow[] {
  if (!isFilterActive(filter)) return rows;
  const pass = <T>(selected: T[], value: T | null) =>
    selected.length === 0 || (value !== null && selected.includes(value));
  return rows.filter(
    (r) =>
      pass(filter.moving, r.moving) &&
      pass(filter.aspects, r.kind === "ingress" ? "ingress" : r.type) &&
      pass(filter.natal, r.kind === "ingress" ? null : r.natal) &&
      pass(filter.natalHouses, r.kind === "ingress" ? null : r.natalHouse) &&
      pass(filter.movingHouses, r.movingHouse) &&
      pass<MotionId>(filter.motion, r.retrograde ? "retrograde" : "direct") &&
      (filter.malefic.length === 0 || filter.malefic.some((t) => r.tags.includes(t))),
  );
}

/**
 * 「重要日期」清單的篩選：只看行運星、相位、本命星、行運星狀態四欄，
 * 宮位與凶星凶宮的條件不適用（那張表沒有這些欄位）。
 */
export function filterTransitEvents(events: TransitEvent[], filter: EventFilter): TransitEvent[] {
  const pass = <T>(selected: T[], value: T) => selected.length === 0 || selected.includes(value);
  if (
    filter.moving.length === 0 &&
    filter.aspects.length === 0 &&
    filter.natal.length === 0 &&
    filter.motion.length === 0
  ) {
    return events;
  }
  return events.filter(
    (e) =>
      pass(filter.moving, e.moving) &&
      pass<EventTypeId>(filter.aspects, e.type) &&
      pass(filter.natal, e.natal) &&
      pass<MotionId>(filter.motion, e.retrograde ? "retrograde" : "direct"),
  );
}

/**
 * 筆數太多時只留最接近 now 的那一段（依時間排序的清單）。
 * 回傳留下的列，以及前後各省略了幾筆。
 */
export function windowAround<T extends { utc: number }>(
  rows: T[],
  now: number,
  limit: number,
): { rows: T[]; before: number; after: number } {
  if (rows.length <= limit) return { rows, before: 0, after: 0 };
  const next = rows.findIndex((r) => r.utc >= now);
  const centre = next < 0 ? rows.length : next;
  const start = Math.max(0, Math.min(rows.length - limit, centre - Math.floor(limit / 2)));
  return { rows: rows.slice(start, start + limit), before: start, after: rows.length - start - limit };
}

/* ---------- 儲存格式（純函式部分） ---------- */

export interface FilterPreset {
  name: string;
  filter: EventFilter;
}

export interface EventFilterStore {
  /** 目前套用的篩選 */
  current: EventFilter;
  /** 使用者自己存下來的篩選組合 */
  presets: FilterPreset[];
}

export const MAX_FILTER_PRESETS = 20;
export const MAX_PRESET_NAME = 20;

export const EMPTY_FILTER_STORE: EventFilterStore = { current: EMPTY_EVENT_FILTER, presets: [] };

const POINT_IDS: PointId[] = [
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "northNode",
  "southNode",
  "lilith",
  "fortune",
  "asc",
  "mc",
  "dsc",
  "ic",
];

function pick<T>(value: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(value)) return [];
  return allowed.filter((item) => value.includes(item));
}

const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);

/** 把儲存的內容整理成合法的篩選；看不懂的值一律丟掉 */
export function sanitizeEventFilter(input: unknown): EventFilter {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    moving: pick(src.moving, POINT_IDS),
    aspects: pick(src.aspects, EVENT_TYPES),
    natal: pick(src.natal, POINT_IDS),
    natalHouses: pick(src.natalHouses, HOUSES),
    movingHouses: pick(src.movingHouses, HOUSES),
    malefic: pick(src.malefic, MALEFIC_TAGS),
    motion: pick(src.motion, MOTIONS),
  };
}

export function sanitizeFilterStore(input: unknown): EventFilterStore {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const presets: FilterPreset[] = [];
  if (Array.isArray(src.presets)) {
    for (const item of src.presets) {
      if (!item || typeof item !== "object") continue;
      const raw = item as Record<string, unknown>;
      const name = typeof raw.name === "string" ? raw.name.trim().slice(0, MAX_PRESET_NAME) : "";
      if (!name || presets.some((p) => p.name === name)) continue;
      const filter = sanitizeEventFilter(raw.filter);
      if (!isFilterActive(filter)) continue;
      presets.push({ name, filter });
      if (presets.length >= MAX_FILTER_PRESETS) break;
    }
  }
  return { current: sanitizeEventFilter(src.current), presets };
}

/** 存一組篩選；同名的會被取代。名稱空白或篩選是空的就不存 */
export function withPreset(store: EventFilterStore, name: string, filter: EventFilter): EventFilterStore {
  const clean = name.trim().slice(0, MAX_PRESET_NAME);
  if (!clean || !isFilterActive(filter)) return store;
  const presets = [...store.presets.filter((p) => p.name !== clean), { name: clean, filter }];
  return { ...store, presets: presets.slice(-MAX_FILTER_PRESETS) };
}

export function withoutPreset(store: EventFilterStore, name: string): EventFilterStore {
  return { ...store, presets: store.presets.filter((p) => p.name !== name) };
}

/** 兩組篩選的內容是否相同（不看勾選順序） */
export function sameFilter(a: EventFilter, b: EventFilter): boolean {
  const key = (f: EventFilter) =>
    JSON.stringify([
      [...f.moving].sort(),
      [...f.aspects].sort(),
      [...f.natal].sort(),
      [...f.natalHouses].sort((x, y) => x - y),
      [...f.movingHouses].sort((x, y) => x - y),
      [...f.malefic].sort(),
      [...f.motion].sort(),
    ]);
  return key(a) === key(b);
}
