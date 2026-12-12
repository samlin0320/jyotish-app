// SPDX-License-Identifier: AGPL-3.0-only
// KP（Krishnamurti Paddhati）的細分主星。這個檔案只有純函式，不依賴星曆與瀏覽器。
//
// 採用的規則（K. S. Krishnamurti《KP Reader》第一、二冊的 Sub 表，與 Parashara 的 Vimshottari 年數相同）：
// 1. 黃道分成 27 個月宿，每宿 13°20′，宿主依 Ketu、Venus、Sun、Moon、Mars、Rahu、Jupiter、Saturn、Mercury 循環。
// 2. 每一宿依 Vimshottari 的年數比例（7、20、6、10、7、18、16、19、17，合計 120）切成九段，
//    第一段從該宿的宿主開始，依上面的順序往下排，這九段的主星就是 Sub。
// 3. 每個 Sub 再用同樣的比例切成九段，第一段從這個 Sub 的主星開始，得到 Prati（Sub-Sub）；
//    之後 Sookshma、Prana、Deha 都是同樣的切法，各自從上一層的主星開始。
// 4. Sub 表的段數：27 宿各九段共 243 段是數學上的切法；KP 通行的「1 到 249」編號，
//    是把其中跨過星座交界的 6 段（Sun 宿的 Rahu 段與 Jupiter 宿的 Moon 段，各三次）
//    在交界處再切一刀，讓每一段只屬於一個星座主。kpSubTable() 預設給 249 段的版本。
import { NAKSHATRA_SPAN, RASHI_LORDS, VIMSHOTTARI_ORDER, VIMSHOTTARI_TOTAL, VIMSHOTTARI_YEARS } from "../constants";
import type { ChartFacts, GrahaId } from "../types";
import { degreeInRashi, norm360, rashiOf } from "../zodiac";

/** 星宿主以下的五層，由粗到細 */
export const KP_SUB_LEVELS = ["sub", "prati", "sookshma", "prana", "deha"] as const;
export type KpSubLevel = (typeof KP_SUB_LEVELS)[number];

/**
 * 邊界容許值（度）。黃經落在某一段終點前這麼近的距離內，就算進下一段，
 * 避免「26°40′」這種本來剛好在邊界上的值因為浮點誤差被歸到前一段。
 * 最細的 Deha 段約 4×10⁻⁶ 度，這個容許值比它小三個數量級以上。
 */
const BOUNDARY_EPSILON = 1e-9;

export interface KpLords {
  /** 恆星黃經，0 到 360 */
  longitude: number;
  /** 星座，0 = Mesha */
  rashi: number;
  /** 星座內度數 */
  degree: number;
  /** 月宿，0 到 26 */
  nakshatra: number;
  signLord: GrahaId;
  starLord: GrahaId;
  sub: GrahaId;
  prati: GrahaId;
  sookshma: GrahaId;
  prana: GrahaId;
  deha: GrahaId;
}

export interface KpSpan {
  lord: GrahaId;
  /** 起點（度） */
  start: number;
  /** 長度（度） */
  span: number;
}

/**
 * 把一段弧依 Vimshottari 年數比例切成九段，第一段的主星是 firstLord。
 * 九段的長度加起來等於原本的長度。
 */
export function kpDivide(start: number, span: number, firstLord: GrahaId): KpSpan[] {
  const from = VIMSHOTTARI_ORDER.indexOf(firstLord);
  const parts: KpSpan[] = [];
  let cursor = start;
  for (let i = 0; i < 9; i++) {
    const lord = VIMSHOTTARI_ORDER[(from + i) % 9];
    const part = (span * VIMSHOTTARI_YEARS[lord]) / VIMSHOTTARI_TOTAL;
    parts.push({ lord, start: cursor, span: part });
    cursor += part;
  }
  return parts;
}

/** 在切好的九段裡找出黃經所在的那一段 */
function pick(parts: KpSpan[], longitude: number): KpSpan {
  for (let i = 0; i < parts.length - 1; i++) {
    if (longitude + BOUNDARY_EPSILON < parts[i].start + parts[i].span) return parts[i];
  }
  return parts[parts.length - 1];
}

/**
 * 恆星黃經的各層主星：星座主、星宿主、Sub、Prati、Sookshma、Prana、Deha。
 */
export function kpLords(siderealLongitude: number): KpLords {
  let lon = norm360(siderealLongitude);
  // 貼近月宿交界時先靠到交界上，月宿、星座與以下各層才會一致
  const nearest = Math.round(lon / NAKSHATRA_SPAN) * NAKSHATRA_SPAN;
  if (Math.abs(lon - nearest) < BOUNDARY_EPSILON) lon = norm360(nearest);

  const nakshatra = Math.min(26, Math.floor(lon / NAKSHATRA_SPAN + 1e-12));
  const starLord = VIMSHOTTARI_ORDER[nakshatra % 9];

  let current: KpSpan = { lord: starLord, start: nakshatra * NAKSHATRA_SPAN, span: NAKSHATRA_SPAN };
  const chain: GrahaId[] = [];
  for (let level = 0; level < KP_SUB_LEVELS.length; level++) {
    current = pick(kpDivide(current.start, current.span, current.lord), lon);
    chain.push(current.lord);
  }

  // 星座用同一個容許值判定，落在星座交界上的值歸到後一個星座
  const rashi = rashiOf(lon + BOUNDARY_EPSILON);
  return {
    longitude: lon,
    rashi,
    degree: Math.max(0, degreeInRashi(lon + BOUNDARY_EPSILON) - BOUNDARY_EPSILON),
    nakshatra,
    signLord: RASHI_LORDS[rashi],
    starLord,
    sub: chain[0],
    prati: chain[1],
    sookshma: chain[2],
    prana: chain[3],
    deha: chain[4],
  };
}

export interface KpSubEntry {
  /** 編號，從 1 起 */
  number: number;
  rashi: number;
  nakshatra: number;
  signLord: GrahaId;
  starLord: GrahaId;
  sub: GrahaId;
  start: number;
  end: number;
}

/**
 * 整個黃道的 Sub 表。
 * splitAtSigns 為 true（預設）時是 KP 通行的 249 段：跨星座的 Sub 在星座交界處再切開；
 * 為 false 時是 27 × 9 = 243 段。
 */
export function kpSubTable(splitAtSigns = true): KpSubEntry[] {
  const table: KpSubEntry[] = [];
  const push = (nakshatra: number, sub: GrahaId, start: number, end: number) => {
    const rashi = rashiOf(start + BOUNDARY_EPSILON);
    table.push({
      number: table.length + 1,
      rashi,
      nakshatra,
      signLord: RASHI_LORDS[rashi],
      starLord: VIMSHOTTARI_ORDER[nakshatra % 9],
      sub,
      start,
      end,
    });
  };
  for (let nakshatra = 0; nakshatra < 27; nakshatra++) {
    const starLord = VIMSHOTTARI_ORDER[nakshatra % 9];
    for (const part of kpDivide(nakshatra * NAKSHATRA_SPAN, NAKSHATRA_SPAN, starLord)) {
      const end = part.start + part.span;
      // 這一段裡面有沒有星座交界（30 的倍數），而且不是剛好落在兩端
      const boundary = Math.ceil((part.start + 1e-7) / 30) * 30;
      if (splitAtSigns && boundary < end - 1e-7) {
        push(nakshatra, part.lord, part.start, boundary);
        push(nakshatra, part.lord, boundary, end);
      } else {
        push(nakshatra, part.lord, part.start, end);
      }
    }
  }
  return table;
}

/** KP 表另外列出的三王星。它們不當任何一層的主星，只是被查的對象 */
export const KP_OUTER = ["uranus", "neptune", "pluto"] as const;
export type KpOuterId = (typeof KP_OUTER)[number];

export type KpPointId = "asc" | GrahaId | KpOuterId;

export interface KpPointRow extends KpLords {
  id: KpPointId;
  retrograde: boolean;
}

/** 三王星的恆星黃經與順逆，由呼叫端從星曆算好傳進來 */
export type KpOuterInput = Partial<Record<KpOuterId, { longitude: number; retrograde: boolean }>>;

/** 行星在 KP 表裡的排列順序：七曜、三王星、Rahu、Ketu */
const POINT_ORDER: (GrahaId | KpOuterId)[] = [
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
  "rahu",
  "ketu",
];

/**
 * 行星表：上升、九曜與三王星（有給的話）的各層主星。
 * shift 是要加到命盤恆星黃經（上升與九曜）上的修正量（度）：換用另一種歲差時，
 * 等於「原本的歲差減新的歲差」；沿用命盤本身的歲差時為 0。
 * 三王星的黃經由呼叫端直接給最後的值，不再加 shift。
 */
export function kpPointRows(chart: ChartFacts, outer: KpOuterInput = {}, shift = 0): KpPointRow[] {
  const rows: KpPointRow[] = [];
  if (chart.lagna) rows.push({ id: "asc", retrograde: false, ...kpLords(chart.lagna.longitude + shift) });
  for (const id of POINT_ORDER) {
    const graha = chart.grahas.find((g) => g.id === id);
    if (graha) {
      rows.push({ id, retrograde: graha.retrograde, ...kpLords(graha.longitude + shift) });
      continue;
    }
    const extra = outer[id as KpOuterId];
    if (extra) rows.push({ id, retrograde: extra.retrograde, ...kpLords(extra.longitude) });
  }
  return rows;
}

export interface KpCuspRow extends KpLords {
  /** 宮位，1 到 12 */
  house: number;
}

/**
 * 宮頭表。tropicalCusps 是十二個宮頭的回歸黃經（索引 0 = 第一宮），
 * ayanamsa 是要扣掉的歲差（度，含章動的實際扣除量）。
 */
export function kpCuspRows(tropicalCusps: number[], ayanamsa: number): KpCuspRow[] {
  return tropicalCusps.slice(0, 12).map((cusp, i) => ({ house: i + 1, ...kpLords(cusp - ayanamsa) }));
}

/** 六層歸屬，由粗到細：星宿主、Sub、Prati、Sookshma、Prana、Deha */
export const KP_LEVELS = ["starLord", "sub", "prati", "sookshma", "prana", "deha"] as const;
export type KpLevel = (typeof KP_LEVELS)[number];

export type KpSubject = { kind: "point"; id: KpPointId } | { kind: "cusp"; house: number };

/**
 * 主宰歸屬反查：指定一顆主星，列出每一層有哪些星體與宮頭歸它管。
 * 順序照傳入的順序，星體在前、宮頭在後。
 */
export function kpRulerLookup(ruler: GrahaId, points: KpPointRow[], cusps: KpCuspRow[]): Record<KpLevel, KpSubject[]> {
  const result = {} as Record<KpLevel, KpSubject[]>;
  for (const level of KP_LEVELS) {
    result[level] = [
      ...points.filter((p) => p[level] === ruler).map((p): KpSubject => ({ kind: "point", id: p.id })),
      ...cusps.filter((c) => c[level] === ruler).map((c): KpSubject => ({ kind: "cusp", house: c.house })),
    ];
  }
  return result;
}

/**
 * Placidus 以「黃道上各點在地平線上、下停留的時間」分宮。
 * 緯度到了極圈（90° 減黃赤交角）以內，黃道上有些度數永遠不升起或不落下，Placidus 就沒有定義。
 */
export function placidusDefined(latitude: number, obliquity: number): boolean {
  return Math.abs(latitude) < 90 - obliquity;
}

/** 十二個宮頭是否依黃道順序排成一圈（每一宮的跨度大於 0，總和 360） */
export function cuspsInOrder(cusps: number[]): boolean {
  if (cusps.length !== 12) return false;
  let total = 0;
  for (let i = 0; i < 12; i++) {
    const span = norm360(cusps[(i + 1) % 12] - cusps[i]);
    if (!(span > 0)) return false;
    total += span;
  }
  return Math.abs(total - 360) < 1e-6;
}
