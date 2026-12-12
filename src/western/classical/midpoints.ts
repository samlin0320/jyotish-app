// SPDX-License-Identifier: AGPL-3.0-only
// 中點（midpoints）：兩兩星體的中點、90 度盤（dial）上的位置，以及落在中點附近的星體（中點樹）。
//
// 採用的做法：
// - 中點取「近中點」，也就是兩點之間較短那一段弧的正中央；它的對面點（+180°）一併列出，
//   兩者在傳統上都算是同一條中點軸。
// - 90 度盤沿用 Ebertin / Witte 的漢堡學派做法：把黃經對 90 取餘數，合、刑、沖三種硬相位在盤上重疊成同一點。
// - 中點樹列出「某顆星落在哪些中點上」。依慣例排除含有這顆星自己的中點組合。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { signedDifference } from "@/western/aspects";
import type { PointId } from "@/western/types";

export interface MidpointInput {
  id: PointId;
  longitude: number;
}

export interface Midpoint {
  a: PointId;
  b: PointId;
  /** 近中點的黃經 */
  longitude: number;
  /** 對面的中點（+180°） */
  opposite: number;
  sign: number;
  degree: number;
  /** 90 度盤上的位置，0 到 90 */
  dial: number;
}

/** 兩個黃經的近中點：走較短那一段弧的正中央 */
export function midpointOf(a: number, b: number): number {
  return norm360(a + signedDifference(a, b) / 2);
}

/** 90 度盤上的位置 */
export function dial90(longitude: number): number {
  const d = norm360(longitude) % 90;
  return d;
}

/** 兩點在 90 度盤上的距離，0 到 45 */
export function dialSeparation(a: number, b: number): number {
  const d = Math.abs(dial90(a) - dial90(b));
  return Math.min(d, 90 - d);
}

function toMidpoint(a: MidpointInput, b: MidpointInput): Midpoint {
  const longitude = midpointOf(a.longitude, b.longitude);
  return {
    a: a.id,
    b: b.id,
    longitude,
    opposite: norm360(longitude + 180),
    sign: rashiOf(longitude),
    degree: degreeInRashi(longitude),
    dial: dial90(longitude),
  };
}

/** 所有兩兩組合的中點，依傳進來的順序排列 */
export function allMidpoints(points: MidpointInput[]): Midpoint[] {
  const list: Midpoint[] = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      list.push(toMidpoint(points[i], points[j]));
    }
  }
  return list;
}

export type MidpointRelation = "conjunction" | "opposition" | "square";

export interface MidpointHit {
  /** 落在中點上的那顆星 */
  point: PointId;
  midpoint: Midpoint;
  relation: MidpointRelation;
  /** 與中點軸的差距（度） */
  orb: number;
}

const RELATIONS: { relation: MidpointRelation; angle: number }[] = [
  { relation: "conjunction", angle: 0 },
  { relation: "opposition", angle: 180 },
  { relation: "square", angle: 90 },
];

/**
 * 找出落在中點上的星體。
 * dial 為 true 時用 90 度盤（合、刑、沖都算）；為 false 時只算合與沖。
 * 依慣例排除含有這顆星自己的中點組合。
 */
export function midpointHits(
  points: MidpointInput[],
  midpoints: Midpoint[],
  orb: number,
  dial = true,
): MidpointHit[] {
  const hits: MidpointHit[] = [];
  for (const midpoint of midpoints) {
    for (const point of points) {
      if (point.id === midpoint.a || point.id === midpoint.b) continue;
      const separation = Math.abs(signedDifference(midpoint.longitude, point.longitude));
      let best: MidpointHit | null = null;
      for (const { relation, angle } of RELATIONS) {
        if (relation === "square" && !dial) continue;
        const delta = Math.abs(separation - angle);
        if (delta > orb) continue;
        if (best && best.orb <= delta) continue;
        best = { point: point.id, midpoint, relation, orb: delta };
      }
      if (best) hits.push(best);
    }
  }
  return hits;
}

/** 某顆星的中點樹：它落在哪些中點上，差距小的排前面 */
export function midpointTree(
  pointId: PointId,
  points: MidpointInput[],
  midpoints: Midpoint[],
  orb: number,
  dial = true,
): MidpointHit[] {
  return midpointHits(points, midpoints, orb, dial)
    .filter((hit) => hit.point === pointId)
    .sort((x, y) => x.orb - y.orb);
}

/** 任一個黃經附近的中點（例如使用者自己輸入的度數） */
export function midpointsNear(longitude: number, midpoints: Midpoint[], orb: number, dial = true): MidpointHit[] {
  return midpointHits([{ id: "asc", longitude }], midpoints, orb, dial).sort((x, y) => x.orb - y.orb);
}
