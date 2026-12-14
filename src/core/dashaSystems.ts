// SPDX-License-Identifier: AGPL-3.0-only
// Vimshottari 以外的 Dasha 體系，以及「起點」選項（改用上升點或其他行星所在的宿起算）。
// 依命盤配置排星座的五種（Narayana、Sudasa、Lagna Kendradi、Drig、Chara）算法在 rashiDasha.ts，這裡只負責接進同一個入口。
//
// 這個檔案自己算的都是以宿（Nakshatra）起算的體系：運主為行星的十種，以及運主為星座的 Kalachakra
// （在檔案後段）。規則出自《Brihat Parashara Hora Shastra》的 Dasha 章：行星運的每個體系規定
// 運主的順序與年數、從哪一宿數到起點所在的宿、除以運主數取餘數。
// 各家軟體在三件事上做法不一，這裡的選擇如下（每個體系的設定見 SCHEMES）：
//   1. 起運餘額：一個運主管好幾宿的體系（Ashtottari、Shashtihayani），以起點在「整組宿的弧長」
//      裡走過的比例計算；一宿對一個運主的體系，以起點在該宿內走過的比例計算。
//   2. 次運（Antardasha）的起點：Ashtottari 從主運運主的下一個開始、最後才輪到主運運主自己；
//      其餘體系從主運運主自己開始。
//   3. 次運的長度：Ashtottari、Yogini 按年數比例；其餘體系平均分配。
// 一個循環不到 80 年的體系會重複循環到涵蓋 80 年以上（36 年的排三次、60 年與 72 年的排兩次）。
import { DAY_MS, NAKSHATRA_SPAN, VIMSHOTTARI_ORDER, VIMSHOTTARI_TOTAL, VIMSHOTTARI_YEARS } from "./constants";
import { vimshottari } from "./dasha";
import { RASHI_DASHA_IDS, RASHI_DASHA_NAMES, rashiDashaPlan, type RashiDashaId, type RashiDashaPlan } from "./rashiDasha";
import type { RashiDashaOptions } from "./rashiDashaOptions";
import type { ChartFacts, DashaPeriod, GrahaId } from "./types";
import { norm360 } from "./zodiac";

/** 運主是行星還是星座 */
export type DashaLordKind = "graha" | "rashi";

export const DASHA_SYSTEM_IDS = [
  "vimshottari",
  "ashtottari",
  "yogini",
  "kalachakra",
  "shodashottari",
  "shattrimshaSama",
  "dwisaptatiSama",
  "dwadashottari",
  "panchottari",
  "shashtihayani",
  "shatabdika",
  "chaturashitiSama",
  ...RASHI_DASHA_IDS,
] as const;
export type DashaSystemId = (typeof DASHA_SYSTEM_IDS)[number];

export interface DashaSystemInfo {
  id: DashaSystemId;
  /** 顯示名稱（梵文羅馬拼音） */
  name: string;
  lordKind: DashaLordKind;
  /** 一個完整循環的年數；Kalachakra 每個 pada 的總年數不同（83 到 100），為 null */
  totalYears: number | null;
  /** 「起點」選項對這個體系是否有作用；依命盤配置排星座的五種固定從上升點（或 Sree Lagna）起算，不看起點 */
  usesStartPoint: boolean;
  /** 最多有幾層；沒有上限的是 null。依命盤配置排星座的五種只有主運與次運兩層 */
  maxLevels: number | null;
}

export const DASHA_START_POINTS = [
  "moon",
  "lagna",
  "sun",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "rahu",
  "ketu",
] as const;
/** 起算的點：用它的恆星黃經所在的宿決定第一段與起運餘額。"lagna" 是上升點 */
export type DashaStartPoint = (typeof DASHA_START_POINTS)[number];

/**
 * 運主為星座的期間；lord 是星座序號，0 = Mesha 到 11 = Meena。結構與 DashaPeriod 相同，
 * 另外帶著它所屬的星座序列與在序列裡的位置（同一個序列裡星座可能重複，只看 lord 分不出是哪一段）。
 */
export interface RashiDashaPeriod {
  lord: number;
  level: number;
  start: number;
  end: number;
  children: RashiDashaPeriod[];
  /** 所屬序列的全部星座（Kalachakra：該 pada 的九個星座） */
  rashis: readonly number[];
  /** 這一段在 rashis 裡的位置；lord 等於 rashis[position] */
  position: number;
  /** 下一層的星座順序由命盤配置決定時（Narayana 等五種的主運），記在這裡；其餘沒有這個欄位 */
  subRashis?: readonly number[];
}

export type DashaResult =
  | { system: DashaSystemId; lordKind: "graha"; start: DashaStartPoint; yearDays: number; periods: DashaPeriod[] }
  | {
      system: DashaSystemId;
      lordKind: "rashi";
      start: DashaStartPoint;
      yearDays: number;
      periods: RashiDashaPeriod[];
      /**
       * Narayana 等五種才有：Vrischika（7）或 Kumbha（10）的兩顆主星依規則分不出強弱、
       * 改用原本的主星（Mangal、Shani）排出來時，列出是哪幾個星座；沒有這種情形是空陣列
       */
      tiedCoLords?: readonly number[];
      /** Narayana 等五種才有：起運星座、順逆、各星座的主星與年數是怎麼定的 */
      basis?: RashiDashaBasis;
    };

/** 星座運的判定依據（給畫面顯示用），欄位的意思見 RashiDashaPlan */
export type RashiDashaBasis = Pick<RashiDashaPlan, "seed" | "forward" | "seedBasis" | "years" | "lords" | "lordReasons" | "cycles">;

/** Yogini Dasha 八位 Yogini 的名稱，以其對應的行星為鍵 */
export const YOGINI_NAMES: Partial<Record<GrahaId, string>> = {
  moon: "Mangala",
  sun: "Pingala",
  jupiter: "Dhanya",
  mars: "Bhramari",
  mercury: "Bhadrika",
  saturn: "Ulka",
  venus: "Siddha",
  rahu: "Sankata",
};

interface Located {
  /** 第一段運主在 order 裡的序號 */
  first: number;
  /** 第一段在起算時刻已經過去的比例，0 到 1 */
  elapsed: number;
}

interface GrahaScheme {
  name: string;
  order: readonly GrahaId[];
  years: readonly number[];
  locate: (longitude: number) => Located;
  /** 次運從主運運主算起（0），或從它的下一個算起（1） */
  subOffset: 0 | 1;
  subLength: "proportional" | "equal";
}

/** 涵蓋的年數下限：一個循環不足這個年數時重複循環。72 到 84 之間的任何值結果都相同 */
const MIN_SPAN_YEARS = 80;

function nakshatraIndexAndFraction(longitude: number): { index: number; fraction: number } {
  const lon = norm360(longitude);
  const index = Math.min(26, Math.floor(lon / NAKSHATRA_SPAN));
  return { index, fraction: lon / NAKSHATRA_SPAN - index };
}

/**
 * 一宿對一個運主：從 fromNakshatra 數到起點所在的宿（兩端都算），除以運主數，
 * 餘 1 是第一個運主、餘 2 是第二個……整除是最後一個。
 * reverse 為 true 時改成從起點所在的宿數到 fromNakshatra。
 */
function byCount(fromNakshatra: number, lords: number, reverse = false): (longitude: number) => Located {
  return (longitude) => {
    const { index, fraction } = nakshatraIndexAndFraction(longitude);
    const steps = reverse ? fromNakshatra - index : index - fromNakshatra;
    return { first: (((steps % 27) + 27) % 27) % lords, elapsed: fraction };
  };
}

/** 一個運主管連續幾宿：從 fromNakshatra 起依序分組，sizes 是每組的宿數；餘額以整組的弧長計算 */
function byGroups(fromNakshatra: number, sizes: readonly number[]): (longitude: number) => Located {
  return (longitude) => {
    let rest = norm360(longitude - fromNakshatra * NAKSHATRA_SPAN);
    for (let i = 0; i < sizes.length; i++) {
      const arc = sizes[i] * NAKSHATRA_SPAN;
      if (rest < arc || i === sizes.length - 1) return { first: i, elapsed: Math.min(rest / arc, 1) };
      rest -= arc;
    }
    return { first: 0, elapsed: 0 }; // 不會走到這裡
  };
}

const range = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);

type GrahaSystemId = Exclude<DashaSystemId, "vimshottari" | "kalachakra" | RashiDashaId>;
export const isRashiDashaId = (id: DashaSystemId): id is RashiDashaId => (RASHI_DASHA_IDS as readonly string[]).includes(id);

// 宿的序號（0 起算）：Ashwini 0、Ardra 5、Pushya 7、Swati 14、Anuradha 16、Mula 18、Shravana 21、Revati 26
const SCHEMES: Record<GrahaSystemId, GrahaScheme> = {
  // 108 年。從 Ardra 起每組 4、3 宿交替；Uttara Ashadha 到 Shravana 之間的 Abhijit 併在土星那一組，
  // 所以土星那組在 27 宿的劃分下佔 3 宿
  ashtottari: {
    name: "Ashtottari",
    order: ["sun", "moon", "mars", "mercury", "saturn", "jupiter", "rahu", "venus"],
    years: [6, 15, 8, 17, 10, 19, 12, 21],
    locate: byGroups(5, [4, 3, 4, 3, 3, 3, 4, 3]),
    subOffset: 1,
    subLength: "proportional",
  },
  // 36 年。宿的序數（Ashwini 為 1）加 3 除以 8，餘 1 為 Mangala
  yogini: {
    name: "Yogini",
    order: ["moon", "sun", "jupiter", "mars", "mercury", "saturn", "venus", "rahu"],
    years: range(1, 8),
    locate: (longitude) => {
      const { index, fraction } = nakshatraIndexAndFraction(longitude);
      return { first: (index + 3) % 8, elapsed: fraction };
    },
    subOffset: 0,
    subLength: "proportional",
  },
  // 116 年。從 Pushya 數到起點的宿
  shodashottari: {
    name: "Shodashottari",
    order: ["sun", "mars", "jupiter", "saturn", "ketu", "moon", "mercury", "venus"],
    years: range(11, 8),
    locate: byCount(7, 8),
    subOffset: 0,
    subLength: "equal",
  },
  // 36 年。從 Shravana 數到起點的宿
  shattrimshaSama: {
    name: "Shattrimsha Sama",
    order: ["moon", "sun", "jupiter", "mars", "mercury", "saturn", "venus", "rahu"],
    years: range(1, 8),
    locate: byCount(21, 8),
    subOffset: 0,
    subLength: "equal",
  },
  // 72 年，八個運主各 9 年。從 Mula 數到起點的宿
  dwisaptatiSama: {
    name: "Dwisaptati Sama",
    order: ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu"],
    years: Array<number>(8).fill(9),
    locate: byCount(18, 8),
    subOffset: 0,
    subLength: "equal",
  },
  // 112 年。從起點的宿數到 Revati
  dwadashottari: {
    name: "Dwadashottari",
    order: ["sun", "jupiter", "ketu", "mercury", "rahu", "mars", "saturn", "moon"],
    years: [7, 9, 11, 13, 15, 17, 19, 21],
    locate: byCount(26, 8, true),
    subOffset: 0,
    subLength: "equal",
  },
  // 105 年。從 Anuradha 數到起點的宿
  panchottari: {
    name: "Panchottari",
    order: ["sun", "mercury", "saturn", "mars", "venus", "moon", "jupiter"],
    years: range(12, 7),
    locate: byCount(16, 7),
    subOffset: 0,
    subLength: "equal",
  },
  // 60 年。從 Ashwini 起每組 3、4 宿交替。這個分法原本以含 Abhijit 的 28 宿計；這裡照 27 宿依序填入，
  // 所以最後一組（Rahu）名義上 4 宿、實際只有 3 宿，餘額仍以 4 宿的弧長計算（起點在 Revati 末尾時已過四分之三）
  shashtihayani: {
    name: "Shashtihayani",
    order: ["jupiter", "sun", "mars", "moon", "mercury", "venus", "saturn", "rahu"],
    years: [10, 10, 10, 6, 6, 6, 6, 6],
    locate: byGroups(0, [3, 4, 3, 4, 3, 4, 3, 4]),
    subOffset: 0,
    subLength: "equal",
  },
  // 100 年。從 Revati 數到起點的宿
  shatabdika: {
    name: "Shatabdika",
    order: ["sun", "moon", "venus", "mercury", "jupiter", "mars", "saturn"],
    years: [5, 5, 10, 10, 20, 20, 30],
    locate: byCount(26, 7),
    subOffset: 0,
    subLength: "equal",
  },
  // 84 年，七個運主各 12 年。從 Swati 數到起點的宿
  chaturashitiSama: {
    name: "Chaturashiti Sama",
    order: ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"],
    years: Array<number>(7).fill(12),
    locate: byCount(14, 7),
    subOffset: 0,
    subLength: "equal",
  },
};

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/** 可以選的體系。順序即選單順序 */
export const DASHA_SYSTEMS: readonly DashaSystemInfo[] = DASHA_SYSTEM_IDS.map((id): DashaSystemInfo => {
  const shared = { id, usesStartPoint: true, maxLevels: null };
  if (id === "vimshottari") return { ...shared, name: "Vimshottari", lordKind: "graha", totalYears: 120 };
  if (id === "kalachakra") return { ...shared, name: "Kalachakra", lordKind: "rashi", totalYears: null };
  if (isRashiDashaId(id)) {
    return { id, name: RASHI_DASHA_NAMES[id], lordKind: "rashi", totalYears: null, usesStartPoint: false, maxLevels: 2 };
  }
  return { ...shared, name: SCHEMES[id].name, lordKind: "graha", totalYears: sum(SCHEMES[id].years) };
});

export function dashaSystemInfo(id: DashaSystemId): DashaSystemInfo {
  return DASHA_SYSTEMS.find((s) => s.id === id)!;
}

/** 某個體系的運主順序與各自的年數（一個循環） */
export function dashaSystemLords(id: GrahaSystemId): { lord: GrahaId; years: number }[] {
  const scheme = SCHEMES[id];
  return scheme.order.map((lord, i) => ({ lord, years: scheme.years[i] }));
}

/** 起點的恆星黃經；選上升點而出生時間不明時回傳 null */
export function dashaStartLongitude(facts: ChartFacts, start: DashaStartPoint): number | null {
  if (start === "lagna") return facts.lagna ? facts.lagna.longitude : null;
  const graha = facts.grahas.find((g) => g.id === start);
  return graha ? graha.longitude : null;
}

function subdivide(
  scheme: GrahaScheme,
  lordIndex: number,
  start: number,
  end: number,
  level: number,
  maxLevel: number,
): DashaPeriod {
  const period: DashaPeriod = { lord: scheme.order[lordIndex], level, start, end, children: [] };
  if (level < maxLevel) {
    const count = scheme.order.length;
    const total = sum(scheme.years);
    const durationMs = end - start;
    let cursor = start;
    for (let i = 0; i < count; i++) {
      const sub = (lordIndex + scheme.subOffset + i) % count;
      const subDuration =
        scheme.subLength === "equal" ? durationMs / count : (durationMs * scheme.years[sub]) / total;
      // 最後一段的結束時間直接取上層的結束時間，避免浮點誤差造成空隙
      const subEnd = i === count - 1 ? end : cursor + subDuration;
      period.children.push(subdivide(scheme, sub, cursor, subEnd, level + 1, maxLevel));
      cursor = subEnd;
    }
  }
  return period;
}

function grahaDasha(
  scheme: GrahaScheme,
  longitude: number,
  birthUtc: number,
  levels: number,
  yearDays: number,
): DashaPeriod[] {
  const yearMs = yearDays * DAY_MS;
  const count = scheme.order.length;
  const { first, elapsed } = scheme.locate(longitude);
  const cycles = Math.max(1, Math.ceil(MIN_SPAN_YEARS / sum(scheme.years)));
  let cursor = birthUtc - elapsed * scheme.years[first] * yearMs;
  const periods: DashaPeriod[] = [];
  for (let i = 0; i < count * cycles; i++) {
    const index = (first + i) % count;
    const duration = scheme.years[index] * yearMs;
    periods.push(subdivide(scheme, index, cursor, cursor + duration, 1, levels));
    cursor += duration;
  }
  return periods;
}

// ── Kalachakra ──────────────────────────────────────────────────────────────
// 起點所在的 pada 決定九個星座的順序；各星座的年數固定，九個合計即該 pada 的總年數。
// 宿每三個一組，Savya 與 Apasavya 交替（Ashwini 三宿為 Savya、Rohini 三宿為 Apasavya……）。
// Savya 組的第一、三宿用 KC_FIRST，第二宿用 KC_SECOND；Apasavya 的順序是 Savya 的鏡像
// （第一宿是 KC_SECOND 倒過來，第二、三宿是 KC_FIRST 倒過來）。
// 起運餘額：起點在 pada 內走過的比例乘以該 pada 的總年數，落在哪個星座就是出生時的主運。
// 一個 pada 的九段走完後，接同一組三宿（十二個 pada）裡的下一個 pada，走到底再回到這一組的第一個。
// 次運：同一個 pada 的九個星座，從主運自己的位置起依序輪一圈，長度按年數比例。

/** Kalachakra 各星座的年數，索引 0 = Mesha */
export const KALACHAKRA_YEARS: readonly number[] = [7, 16, 9, 21, 5, 9, 16, 7, 10, 4, 4, 10];

const KC_FIRST: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8],
  [9, 10, 11, 7, 6, 5, 3, 4, 2],
  [1, 0, 11, 10, 9, 8, 0, 1, 2],
  [3, 4, 5, 6, 7, 8, 9, 10, 11],
];
const KC_SECOND: readonly (readonly number[])[] = [
  [7, 6, 5, 3, 4, 2, 1, 0, 11],
  [10, 9, 8, 0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10, 11, 7, 6, 5],
  [3, 4, 2, 1, 0, 11, 10, 9, 8],
];
const mirrored = (group: readonly (readonly number[])[]) => [3, 2, 1, 0].map((pada) => [...group[pada]].reverse());
/** 一組三宿的十二個 pada 各自的九個星座 */
const KC_SAVYA = [...KC_FIRST, ...KC_SECOND, ...KC_FIRST];
const KC_APASAVYA = [...mirrored(KC_SECOND), ...mirrored(KC_FIRST), ...mirrored(KC_FIRST)];

/** 涵蓋到出生後至少幾年 */
const KALACHAKRA_SPAN_YEARS = 120;

/** 起點所在 pada 的九個星座（0 = Mesha）與在該 pada 內走過的比例 */
export function kalachakraPada(longitude: number): { rashis: readonly number[]; elapsed: number; savya: boolean } {
  const { index, fraction } = nakshatraIndexAndFraction(longitude);
  const pada = Math.min(3, Math.floor(fraction * 4));
  const savya = index % 6 < 3;
  return {
    rashis: (savya ? KC_SAVYA : KC_APASAVYA)[(index % 3) * 4 + pada],
    elapsed: fraction * 4 - pada,
    savya,
  };
}

function kalachakraSubdivide(
  rashis: readonly number[],
  position: number,
  start: number,
  end: number,
  level: number,
  maxLevel: number,
): RashiDashaPeriod {
  const period: RashiDashaPeriod = { lord: rashis[position], level, start, end, children: [], rashis, position };
  if (level < maxLevel) {
    const total = sum(rashis.map((r) => KALACHAKRA_YEARS[r]));
    const durationMs = end - start;
    let cursor = start;
    for (let i = 0; i < 9; i++) {
      const sub = (position + i) % 9;
      const subEnd = i === 8 ? end : cursor + (durationMs * KALACHAKRA_YEARS[rashis[sub]]) / total;
      period.children.push(kalachakraSubdivide(rashis, sub, cursor, subEnd, level + 1, maxLevel));
      cursor = subEnd;
    }
  }
  return period;
}

function kalachakra(longitude: number, birthUtc: number, levels: number, yearDays: number): RashiDashaPeriod[] {
  const yearMs = yearDays * DAY_MS;
  const { index, fraction } = nakshatraIndexAndFraction(longitude);
  const pada = Math.min(3, Math.floor(fraction * 4));
  const cycle = index % 6 < 3 ? KC_SAVYA : KC_APASAVYA;
  const firstPada = (index % 3) * 4 + pada;
  const firstTotal = sum(cycle[firstPada].map((r) => KALACHAKRA_YEARS[r]));
  let cursor = birthUtc - (fraction * 4 - pada) * firstTotal * yearMs;
  const until = birthUtc + KALACHAKRA_SPAN_YEARS * yearMs;
  const periods: RashiDashaPeriod[] = [];
  for (let step = 0; cursor < until; step++) {
    const rashis = cycle[(firstPada + step) % 12];
    for (let position = 0; position < 9; position++) {
      const duration = KALACHAKRA_YEARS[rashis[position]] * yearMs;
      // 起點所在 pada 裡、出生前就結束的星座不列入
      if (cursor + duration > birthUtc) {
        periods.push(kalachakraSubdivide(rashis, position, cursor, cursor + duration, 1, levels));
      }
      cursor += duration;
    }
  }
  return periods;
}

/** 把一個主運平均分成十二個次運，星座順序照 subRashis */
function equalSubPeriods(period: RashiDashaPeriod): RashiDashaPeriod[] {
  const rashis = period.subRashis;
  if (!rashis) return [];
  const part = (period.end - period.start) / rashis.length;
  return rashis.map((lord, position) => ({
    lord,
    level: period.level + 1,
    start: period.start + part * position,
    // 最後一段的結束時間直接取上層的結束時間，避免浮點誤差造成空隙
    end: position === rashis.length - 1 ? period.end : period.start + part * (position + 1),
    children: [],
    rashis,
    position,
  }));
}

/** Narayana 等五種：兩輪主運，levels 為 2 以上時帶出次運 */
function rashiDasha(plan: RashiDashaPlan, levels: number): RashiDashaPeriod[] {
  return plan.spans.map((span) => {
    const main: RashiDashaPeriod = {
      lord: span.rashi,
      level: 1,
      start: span.start,
      end: span.end,
      children: [],
      rashis: plan.order,
      position: plan.order.indexOf(span.rashi),
      subRashis: span.subRashis,
    };
    return levels >= 2 ? { ...main, children: equalSubPeriods(main) } : main;
  });
}

/**
 * 依指定的體系與起點算出 Dasha。
 * @param facts 命盤事實
 * @param system 體系
 * @param start 起點；預設月亮。Narayana 等五種不看這個參數（見 DashaSystemInfo.usesStartPoint）
 * @param yearDays 一年算幾天；預設用命盤的設定
 * @param levels 展開層數（1 = 只有主運）；超過該體系的層數上限時只算到上限
 * @param rashiOptions Narayana 等五種的細部算法選項；不給就用預設值。其他體系不看這個參數
 * @returns 從起算時刻所在的那一段開始（它的 start 早於出生時刻）；
 *          起點選上升而出生時間不明時回傳 null；Narayana 等五種在出生時間不明時一律回傳 null
 */
export function computeDasha(
  facts: ChartFacts,
  system: DashaSystemId,
  start: DashaStartPoint = "moon",
  yearDays: number = facts.meta.dashaYearDays,
  levels = 3,
  rashiOptions: Partial<RashiDashaOptions> = {},
): DashaResult | null {
  if (isRashiDashaId(system)) {
    const plan = rashiDashaPlan(facts, system, yearDays, rashiOptions);
    if (!plan) return null;
    const periods = rashiDasha(plan, levels);
    const { seed, forward, seedBasis, years, lords, lordReasons, cycles, tiedCoLords } = plan;
    const basis: RashiDashaBasis = { seed, forward, seedBasis, years, lords, lordReasons, cycles };
    return { system, lordKind: "rashi", start, yearDays, periods, tiedCoLords, basis };
  }
  const longitude = dashaStartLongitude(facts, start);
  if (longitude === null) return null;
  const birthUtc = facts.meta.utc;
  if (system === "kalachakra") {
    return { system, lordKind: "rashi", start, yearDays, periods: kalachakra(longitude, birthUtc, levels, yearDays) };
  }
  const periods =
    system === "vimshottari"
      ? vimshottari(longitude, birthUtc, levels, yearDays)
      : grahaDasha(SCHEMES[system], longitude, birthUtc, levels, yearDays);
  return { system, lordKind: "graha", start, yearDays, periods };
}

// ── 只展開一層 ──────────────────────────────────────────────────────────────

type GrahaDashaResult = Extract<DashaResult, { lordKind: "graha" }>;
type RashiDashaResult = Extract<DashaResult, { lordKind: "rashi" }>;

interface VimshottariPart {
  period: DashaPeriod;
  /** 這一段的長度（毫秒），由上層的長度按年數比例算出，不是 end 減 start */
  durationMs: number;
}

// 既有的 vimshottari() 是拿「上層傳下來的長度」往下分的，單看一段的 start 與 end 還原不出同樣的浮點數，
// 所以這裡的每一步都照它的算法：子期間的長度是上層長度乘以年數比例，最後一段的結束時間取上層的 start 加長度。
function vimshottariParts(lord: GrahaId, start: number, durationMs: number, level: number): VimshottariPart[] {
  const first = VIMSHOTTARI_ORDER.indexOf(lord);
  const parts: VimshottariPart[] = [];
  let cursor = start;
  for (let i = 0; i < 9; i++) {
    const sub = VIMSHOTTARI_ORDER[(first + i) % 9];
    const subDuration = (durationMs * VIMSHOTTARI_YEARS[sub]) / VIMSHOTTARI_TOTAL;
    parts.push({
      period: { lord: sub, level: level + 1, start: cursor, end: cursor + subDuration, children: [] },
      durationMs: subDuration,
    });
    cursor += subDuration;
  }
  parts[8].period.end = start + durationMs;
  return parts;
}

/** 開始時間不晚於 at 的最後一段 */
function lastStartingBy<T>(items: readonly T[], startOf: (item: T) => number, at: number): T | null {
  let hit: T | null = null;
  for (const item of items) if (startOf(item) <= at) hit = item;
  return hit;
}

function vimshottariChildren(result: GrahaDashaResult, period: DashaPeriod): DashaPeriod[] {
  const top = lastStartingBy(result.periods, (p) => p.start, period.start);
  if (top) {
    // 從主運一路往下重算到指定的那一段，取得它確切的長度
    let node: VimshottariPart = { period: top, durationMs: VIMSHOTTARI_YEARS[top.lord] * (result.yearDays * DAY_MS) };
    while (node.period.level < period.level) {
      const parts = vimshottariParts(node.period.lord, node.period.start, node.durationMs, node.period.level);
      const next = lastStartingBy(parts, (p) => p.period.start, period.start);
      if (!next) break;
      node = next;
    }
    if (node.period.level === period.level && node.period.lord === period.lord && node.period.start === period.start) {
      return vimshottariParts(period.lord, period.start, node.durationMs, period.level).map((p) => p.period);
    }
  }
  // 傳進來的不是這個結果裡的期間：退而用它自己的起訖時間分
  return vimshottariParts(period.lord, period.start, period.end - period.start, period.level).map((p) => p.period);
}

/**
 * 只算某一段的下一層，給逐層展開的樹狀列表用（不必一次把很多層全部算出來）。
 * 回傳的子期間與 computeDasha 多展開一層時同一位置的子期間完全相同；level 是 period.level 加一，children 是空陣列。
 * @param result computeDasha 的結果（levels 傳多少都可以）
 * @param period result 裡的某一段，或前一次呼叫這個函式回傳的某一段
 * @returns period 與 result 的運主種類不合時回傳空陣列
 */
export function dashaChildren(result: GrahaDashaResult, period: DashaPeriod): DashaPeriod[];
export function dashaChildren(result: RashiDashaResult, period: RashiDashaPeriod): RashiDashaPeriod[];
export function dashaChildren(
  result: DashaResult,
  period: DashaPeriod | RashiDashaPeriod,
): (DashaPeriod | RashiDashaPeriod)[];
export function dashaChildren(
  result: DashaResult,
  period: DashaPeriod | RashiDashaPeriod,
): (DashaPeriod | RashiDashaPeriod)[] {
  const level = period.level;
  if ("rashis" in period) {
    if (result.lordKind !== "rashi") return [];
    if (isRashiDashaId(result.system)) return equalSubPeriods(period);
    return kalachakraSubdivide(period.rashis, period.position, period.start, period.end, level, level + 1).children;
  }
  if (result.lordKind !== "graha" || result.system === "kalachakra" || isRashiDashaId(result.system)) return [];
  if (result.system === "vimshottari") return vimshottariChildren(result, period);
  const scheme = SCHEMES[result.system];
  const lordIndex = scheme.order.indexOf(period.lord);
  if (lordIndex < 0) return [];
  return subdivide(scheme, lordIndex, period.start, period.end, level, level + 1).children;
}
