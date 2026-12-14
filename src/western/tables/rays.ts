// SPDX-License-Identifier: AGPL-3.0-only
// 本命盤「光線」分頁的計算：圍攻（besiegement）、傳遞光線（translation of light）、收集光線（collection of light）。
//
// 判定方式（依參考站公開示範盤的輸出反推，對方沒有公布規則，細節見交接筆記）：
// - 圍攻：一顆星的前後兩側各有一道別人的相位光線把它夾住。
//   每一顆與目標成相位的星，會在目標附近投下一道光線（合相投在自己身上，其餘投在自己 ± 相位角上，
//   取離目標較近的那一側）。光線落在目標黃經之前（度數較小）與之後（度數較大）各挑一道，就是一組圍攻；
//   前後兩側各有多道時，每一種組合都列一列。
// - 傳遞光線：走得比較快的一顆星正在離開與 A 的相位、同時正在接近與 B 的相位，把 A 的光線帶向 B。
//   依 William Lilly 的定義，傳遞的那一顆要比 A 與 B 都快（用每日行度的絕對值比較，逆行只看快慢）。
// - 收集光線：兩顆以上的星同時正在接近與某顆星的相位，那顆星收集了它們的光線。
// 參與的星體由 RayBodySet 決定：七主星或十行星，與對方的「光線:7主星／10主星」選項對應。
// 圍攻的容許度可選「相位容許度」（各相位用自己的容許度）或「固定 5 度」，對應對方的「圍攻:相位容許度／固定5度」。
import { norm360 } from "@/core/zodiac";
import { aspectBetween, signedDifference } from "@/western/aspects";
import { CLASSICAL, PLANETS } from "@/western/constants";
import type { AspectId, Orbs, PlanetId } from "@/western/types";

export type RayBodySet = "classical7" | "planets10";
export type BesiegeOrbMode = "aspect" | "fixed5";

export const RAY_BODY_SETS: readonly RayBodySet[] = ["classical7", "planets10"];
export const BESIEGE_ORB_MODES: readonly BesiegeOrbMode[] = ["aspect", "fixed5"];

/** 固定容許度模式用的度數 */
export const FIXED_BESIEGE_ORB = 5;

export interface RayInput {
  id: PlanetId;
  longitude: number;
  speed: number;
}

/** 依選項挑出要參與的星體，順序固定為日月水金火木土天海冥 */
export function rayBodies(points: RayInput[], set: RayBodySet): RayInput[] {
  const allowed = set === "classical7" ? CLASSICAL : PLANETS;
  return allowed.flatMap((id) => points.filter((p) => p.id === id));
}

/** 圍攻用的容許度 */
export function besiegeOrbs(mode: BesiegeOrbMode, orbs: Orbs): Orbs {
  if (mode === "aspect") return orbs;
  return {
    conjunction: FIXED_BESIEGE_ORB,
    opposition: FIXED_BESIEGE_ORB,
    trine: FIXED_BESIEGE_ORB,
    square: FIXED_BESIEGE_ORB,
    sextile: FIXED_BESIEGE_ORB,
  };
}

export interface Ray {
  /** 投下這道光線的星 */
  id: PlanetId;
  type: AspectId;
  angle: number;
  /** 光線落在黃道上的位置 */
  longitude: number;
  /** 光線相對於目標的位置：正值在目標之後（度數較大），負值在之前 */
  offset: number;
}

/** 某顆星投向目標的那一道光線（取離目標較近的一側） */
export function rayToward(source: RayInput, target: RayInput, orbs: Orbs): Ray | null {
  const aspect = aspectBetween(
    { id: source.id, longitude: source.longitude, speed: source.speed },
    { id: target.id, longitude: target.longitude, speed: target.speed },
    orbs,
  );
  if (!aspect) return null;
  const candidates = aspect.angle === 0 ? [source.longitude] : [source.longitude + aspect.angle, source.longitude - aspect.angle];
  let best: { longitude: number; offset: number } | null = null;
  for (const candidate of candidates) {
    const longitude = norm360(candidate);
    const offset = signedDifference(target.longitude, longitude);
    if (!best || Math.abs(offset) < Math.abs(best.offset)) best = { longitude, offset };
  }
  if (!best) return null;
  return { id: source.id, type: aspect.type, angle: aspect.angle, longitude: best.longitude, offset: best.offset };
}

export interface BesiegeRow {
  target: PlanetId;
  targetLongitude: number;
  /** 落在目標之後（度數較大）的那一道光線 */
  after: Ray;
  /** 落在目標之前（度數較小）的那一道光線 */
  before: Ray;
}

/** 圍攻：目標前後各被一道光線夾住 */
export function besiegements(points: RayInput[], orbs: Orbs): BesiegeRow[] {
  const rows: BesiegeRow[] = [];
  for (const target of points) {
    const after: Ray[] = [];
    const before: Ray[] = [];
    for (const source of points) {
      if (source.id === target.id) continue;
      const ray = rayToward(source, target, orbs);
      if (!ray || ray.offset === 0) continue;
      (ray.offset > 0 ? after : before).push(ray);
    }
    for (const a of after) {
      for (const b of before) {
        rows.push({ target: target.id, targetLongitude: target.longitude, after: a, before: b });
      }
    }
  }
  return rows;
}

export interface TranslationRow {
  /** 傳遞光線的那一顆 */
  by: PlanetId;
  /** 正在離開的那一顆 */
  from: PlanetId;
  /** 正在接近的那一顆 */
  to: PlanetId;
  fromAspect: AspectId;
  toAspect: AspectId;
}

export interface CollectionRow {
  /** 收集光線的那一顆 */
  to: PlanetId;
  /** 正在接近它的那幾顆 */
  from: PlanetId[];
}

interface PhaseLink {
  other: PlanetId;
  type: AspectId;
  applying: boolean;
}

function phaseLinks(target: RayInput, points: RayInput[], orbs: Orbs): PhaseLink[] {
  const links: PhaseLink[] = [];
  for (const source of points) {
    if (source.id === target.id) continue;
    const aspect = aspectBetween(
      { id: target.id, longitude: target.longitude, speed: target.speed },
      { id: source.id, longitude: source.longitude, speed: source.speed },
      orbs,
    );
    if (!aspect || aspect.phase === "exact") continue;
    links.push({ other: source.id, type: aspect.type, applying: aspect.phase === "applying" });
  }
  return links;
}

/** 傳遞光線。傳遞的那一顆要比兩端都快 */
export function translations(points: RayInput[], orbs: Orbs): TranslationRow[] {
  const speedOf = new Map(points.map((p) => [p.id, Math.abs(p.speed)]));
  const rows: TranslationRow[] = [];
  for (const target of points) {
    const own = Math.abs(target.speed);
    const swifter = (id: PlanetId) => own > (speedOf.get(id) ?? 0);
    const links = phaseLinks(target, points, orbs);
    const leaving = links.filter((l) => !l.applying && swifter(l.other));
    const approaching = links.filter((l) => l.applying && swifter(l.other));
    for (const from of leaving) {
      for (const to of approaching) {
        rows.push({ by: target.id, from: from.other, to: to.other, fromAspect: from.type, toAspect: to.type });
      }
    }
  }
  return rows;
}

/** 收集光線 */
export function collections(points: RayInput[], orbs: Orbs): CollectionRow[] {
  const rows: CollectionRow[] = [];
  for (const target of points) {
    const approaching = phaseLinks(target, points, orbs).filter((l) => l.applying);
    if (approaching.length >= 2) rows.push({ to: target.id, from: approaching.map((l) => l.other) });
  }
  return rows;
}

export interface RayReport {
  besiegements: BesiegeRow[];
  translations: TranslationRow[];
  collections: CollectionRow[];
}

/** 一次算出三種光線 */
export function rayReport(points: RayInput[], orbs: Orbs, set: RayBodySet, mode: BesiegeOrbMode): RayReport {
  const bodies = rayBodies(points, set);
  return {
    besiegements: besiegements(bodies, besiegeOrbs(mode, orbs)),
    translations: translations(bodies, orbs),
    collections: collections(bodies, orbs),
  };
}
