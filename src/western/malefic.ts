// SPDX-License-Identifier: AGPL-3.0-only
// 凶星凶宮：以第八宮為中心，找出一張本命盤裡要特別留意的星。純函式，不依賴 React 或瀏覽器。
//
// 規則（使用者提供，並以使用者的範例盤為準）：
//   1.   八宮主：整宮制第八宮那個星座的宮主星。
//   1-1. 落在第八宮裡的星，宮位要用不等宮制（Placidus）。
//   2.   八宮主飛到哪個星座，和它同一個星座的星（旁星）。
//   3.   本命的火星、土星有沒有落陷或入弱（火星：天秤、金牛落陷，巨蟹入弱；土星：巨蟹、獅子落陷，牡羊入弱）。
// 符合其中任何一條的星就是這張盤的「凶星」。
//
// 宮主星的算法跟著使用者的範例：每個星座先看古典守護星，
// 火星的星座另外加冥王星、木星的星座加海王星、土星的星座加天王星。
import { essentialDignityOf, pointOf } from "./chart";
import { PLANETS, SIGN_RULERS } from "./constants";
import type { HouseSystemId, PlanetId, PointId, WesternChart } from "./types";

/** 天生的凶星：火星、土星、天王星、海王星、冥王星 */
export const MALEFIC_PLANETS: PlanetId[] = ["mars", "saturn", "uranus", "neptune", "pluto"];

/** 凶宮 */
export const MALEFIC_HOUSES: number[] = [3, 6, 8, 12];

/** 和古典守護星一起當宮主星的外行星 */
export const COMPANION_RULER: Partial<Record<PlanetId, PlanetId>> = {
  mars: "pluto",
  jupiter: "neptune",
  saturn: "uranus",
};

/** 一個星座的宮主星：古典守護星在前，有搭配的外行星時排在後面 */
export function signRulers(sign: number): PlanetId[] {
  const main = SIGN_RULERS[sign];
  const companion = COMPANION_RULER[main];
  return companion ? [main, companion] : [main];
}

/** 一顆星當宮主星的星座 */
export function ruledSigns(planet: PlanetId): number[] {
  const signs: number[] = [];
  for (let sign = 0; sign < 12; sign++) {
    if (signRulers(sign).includes(planet)) signs.push(sign);
  }
  return signs;
}

/* ---------- 各宮的宮主星（命主星、凶宮主星） ---------- */

export interface HouseRoles {
  /** 第 1 到 12 宮宮頭的星座，索引 0 = 第一宮 */
  cuspSigns: number[];
  /** 各宮的宮主星，索引 0 = 第一宮 */
  rulers: PlanetId[][];
  /** 命主星：第一宮的宮主星 */
  chartRulers: PlanetId[];
  /** 凶宮（3、6、8、12）的宮主星，不重複 */
  maleficHouseRulers: PlanetId[];
}

/** 用這張盤自己的宮頭找出各宮宮主星；沒有宮位時回傳 null */
export function houseRoles(chart: WesternChart): HouseRoles | null {
  const houses = chart.houses;
  if (!houses) return null;
  const cuspSigns = houses.cusps.map((c) => c.sign);
  const rulers = cuspSigns.map(signRulers);
  const maleficHouseRulers = PLANETS.filter((id) => MALEFIC_HOUSES.some((h) => rulers[h - 1].includes(id)));
  return { cuspSigns, rulers, chartRulers: rulers[0], maleficHouseRulers };
}

/** 一顆星是哪幾宮的宮主星（由小到大） */
export function housesRuledBy(roles: HouseRoles | null, id: PointId): number[] {
  if (!roles) return [];
  const out: number[] = [];
  roles.rulers.forEach((list, i) => {
    if (list.includes(id as PlanetId)) out.push(i + 1);
  });
  return out;
}

/* ---------- 凶星的判定 ---------- */

export interface Debility {
  planet: PlanetId;
  sign: number;
  state: "detriment" | "fall";
}

export type MaleficReason =
  /** 規則 1：整宮制第八宮（星座 sign）的宮主星 */
  | { kind: "eighthRuler"; sign: number }
  /** 規則 1-1：落在第八宮（system 是實際採用的不等宮制） */
  | { kind: "inEighth"; system: HouseSystemId }
  /** 規則 2：和八宮主 ruler 同在星座 sign */
  | { kind: "besideRuler"; ruler: PlanetId; sign: number }
  /** 規則 3 */
  | { kind: "detriment"; sign: number }
  | { kind: "fall"; sign: number };

export interface EighthRuler {
  planet: PlanetId;
  /** 八宮主落在哪個星座 */
  sign: number;
  /** 它本身是不是火星、土星、天王星、海王星、冥王星 */
  naturalMalefic: boolean;
  /** 和它同星座的其他行星 */
  beside: PlanetId[];
}

export interface MaleficReport {
  /** 整宮制第八宮的星座；出生時間不明時為 null */
  eighthSign: number | null;
  /** 八宮主（規則 1）以及各自的旁星（規則 2） */
  eighthRulers: EighthRuler[];
  /** 判定「落在第八宮」實際採用的宮位制（高緯度時 Placidus 會退回 Porphyry）；沒有宮位時為 null */
  occupantSystem: HouseSystemId | null;
  /** 不等宮制第八宮宮頭的星座 */
  occupantCuspSign: number | null;
  /** 落在第八宮的行星（規則 1-1） */
  occupants: PlanetId[];
  /** 火星、土星的落陷與入弱（規則 3） */
  debilities: Debility[];
  /** 這張盤的凶星與成立的理由，依行星順序排列 */
  planets: { id: PlanetId; reasons: MaleficReason[] }[];
}

/** 火星、土星的落陷與入弱（規則 3） */
export function maleficDebilities(chart: WesternChart): Debility[] {
  const out: Debility[] = [];
  for (const planet of ["mars", "saturn"] as PlanetId[]) {
    const p = pointOf(chart, planet);
    if (!p) continue;
    const dignity = essentialDignityOf(planet, p.sign);
    if (dignity === "detriment" || dignity === "fall") out.push({ planet, sign: p.sign, state: dignity });
  }
  return out;
}

/**
 * 整張凶星報告。
 * whole 與 placidus 是同一份出生資料分別用整宮制與 Placidus 算出來的本命盤。
 */
export function maleficReport(whole: WesternChart, placidus: WesternChart): MaleficReport {
  const reasons = new Map<PlanetId, MaleficReason[]>();
  const add = (id: PlanetId, reason: MaleficReason) => {
    const list = reasons.get(id) ?? [];
    list.push(reason);
    reasons.set(id, list);
  };

  // 規則 1 與 2：整宮制的八宮主，以及和它同星座的星
  const eighthSign = whole.houses ? whole.houses.cusps[7].sign : null;
  const eighthRulers: EighthRuler[] = [];
  if (eighthSign !== null) {
    for (const planet of signRulers(eighthSign)) {
      const p = pointOf(whole, planet);
      if (!p) continue;
      eighthRulers.push({
        planet,
        sign: p.sign,
        naturalMalefic: MALEFIC_PLANETS.includes(planet),
        beside: PLANETS.filter((id) => id !== planet && pointOf(whole, id)?.sign === p.sign),
      });
    }
    for (const r of eighthRulers) add(r.planet, { kind: "eighthRuler", sign: eighthSign });
  }

  // 規則 1-1：不等宮制裡落在第八宮的星
  const occupantSystem = placidus.houses ? placidus.houses.used : null;
  const occupants = occupantSystem ? PLANETS.filter((id) => pointOf(placidus, id)?.house === 8) : [];
  for (const id of occupants) add(id, { kind: "inEighth", system: occupantSystem! });

  for (const r of eighthRulers) {
    for (const id of r.beside) add(id, { kind: "besideRuler", ruler: r.planet, sign: r.sign });
  }

  // 規則 3
  const debilities = maleficDebilities(whole);
  for (const d of debilities) add(d.planet, { kind: d.state, sign: d.sign });

  return {
    eighthSign,
    eighthRulers,
    occupantSystem,
    occupantCuspSign: placidus.houses ? placidus.houses.cusps[7].sign : null,
    occupants,
    debilities,
    planets: PLANETS.filter((id) => reasons.has(id)).map((id) => ({ id, reasons: reasons.get(id)! })),
  };
}

/** 報告裡被判定為凶星的點 */
export function maleficPointSet(report: MaleficReport): Set<PointId> {
  return new Set<PointId>(report.planets.map((p) => p.id));
}
