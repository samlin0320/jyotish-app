// SPDX-License-Identifier: AGPL-3.0-only
// 相位判定：合、沖、拱、刑、六合，以及入相／出相。純函式。
import { norm360 } from "@/core/zodiac";
import { ASPECTS } from "./constants";
import type { Aspect, AspectPhase, Orbs, PointId } from "./types";

export interface AspectInput {
  id: PointId;
  longitude: number;
  /** 每日黃經速度（度） */
  speed: number;
}

/** 浮點誤差的容忍值：容許度邊界上的相位仍然算成立 */
const EPSILON = 1e-9;

/** 把角度差折到 -180（不含）到 180（含）之間 */
export function signedDifference(from: number, to: number): number {
  const d = norm360(to - from);
  return d > 180 ? d - 360 : d;
}

/**
 * 判定兩點之間的相位。差距剛好等於容許度時算成立。
 * 同時落在兩種相位的容許度內時（容許度設得很大才會發生），取差距較小的那一種。
 * 入相／出相看兩點的相對速度：角距正朝標準角度靠近是入相，正在遠離是出相。
 */
export function aspectBetween(a: AspectInput, b: AspectInput, orbs: Orbs): Aspect | null {
  const diff = signedDifference(a.longitude, b.longitude);
  const separation = Math.abs(diff);
  let best: Aspect | null = null;
  for (const def of ASPECTS) {
    const deviation = separation - def.angle;
    const orb = Math.abs(deviation);
    if (orb > orbs[def.id] + EPSILON) continue;
    if (best && best.orb <= orb) continue;
    // 角距的變化率：b 相對 a 往前走時，diff 為正則角距變大，為負則變小
    const direction = diff === 0 ? 1 : Math.sign(diff);
    const rate = direction * (b.speed - a.speed);
    let phase: AspectPhase = "exact";
    if (orb > EPSILON && rate !== 0) phase = deviation * rate < 0 ? "applying" : "separating";
    best = { a: a.id, b: b.id, type: def.id, angle: def.angle, separation, orb, phase };
  }
  return best;
}

/**
 * 找出一組點之間的所有相位。
 * skipPair 用來排除不該互相比較的組合（例如上升與天頂彼此之間）。
 */
export function findAspects(
  points: AspectInput[],
  orbs: Orbs,
  skipPair: (a: PointId, b: PointId) => boolean = () => false,
): Aspect[] {
  const found: Aspect[] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (skipPair(points[i].id, points[j].id)) continue;
      const aspect = aspectBetween(points[i], points[j], orbs);
      if (aspect) found.push(aspect);
    }
  }
  return found;
}
