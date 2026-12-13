// SPDX-License-Identifier: AGPL-3.0-only
// 90 度盤（漢堡學派／Uranian）：把 360° 的黃道壓縮成 0–90°，合、刑、沖三種硬相位在盤上重疊成同一點。
// 這一層只做「分析軸」上的三種接觸：軸接觸（點落在軸上）、中點樹（中點落在軸上）、行星公式（A+B−C 落在軸上）。
//
// 中點與 dial90 沿用 src/western/classical/midpoints.ts，不重寫。
// 本程式算不出漢堡學派的虛星（丘比特、哈得斯、宙斯、克洛諾斯、阿波羅、阿得門圖斯、弗卡奴斯、波塞冬），
// 只能用十大行星、交點、莉莉絲、福點與軸點，這一點在頁面上有說明。
import { norm360 } from "@/core/zodiac";
import { allMidpoints, dial90, type MidpointInput } from "@/western/classical/midpoints";
import type { PointId } from "@/western/types";

/** 預設的軸容許度：±30′，與參考來源畫面上的「中點 ±30′」一致 */
export const DEFAULT_AXIS_ORB = 0.5;
export const MIN_AXIS_ORB = 0.1;
export const MAX_AXIS_ORB = 2;

/** 90 度盤上「間接接觸」的偏移量：半四分／八分之三相那一族 */
export const INDIRECT_OFFSET = 45;

/** 行星公式最多列幾條，避免點數多時列出上千筆 */
export const MAX_FORMULAS = 60;

export type DialContactKind = "direct" | "indirect45";

export interface DialContact {
  kind: DialContactKind;
  /** 與軸（或軸 +45°）的有號差距，單位度。正表示落在軸之後 */
  offset: number;
}

export interface PointContact extends DialContact {
  point: PointId;
  /** 原始黃經 */
  longitude: number;
}

export interface MidpointContact extends DialContact {
  a: PointId;
  b: PointId;
  longitude: number;
}

/** 行星公式 A + B − C：三個點組出來的位置落在軸上 */
export interface FormulaContact extends DialContact {
  a: PointId;
  b: PointId;
  c: PointId;
  longitude: number;
}

/**
 * 把兩個 90 度盤位置的差折到 (−45, 45]。
 * 盤上相隔 90° 就是同一點，所以差距的週期是 90，折到正負一半。
 */
export function dialSignedOffset(axisDial: number, dial: number): number {
  const raw = dial90(dial) - dial90(axisDial);
  return ((((raw + INDIRECT_OFFSET) % 90) + 90) % 90) - INDIRECT_OFFSET;
}

/**
 * 判斷一個位置與軸的接觸種類。
 * - 落在軸上（±orb）是「直接接觸」。
 * - 落在軸 +45°（也就是 45、135、225、315 那一族）上是「45° 間接接觸」。
 * 都不是就回傳 null。
 */
export function classifyContact(axisDial: number, longitude: number, orb: number): DialContact | null {
  const d = dialSignedOffset(axisDial, longitude);
  if (Math.abs(d) <= orb) return { kind: "direct", offset: d };
  const residual = d - Math.sign(d) * INDIRECT_OFFSET;
  if (Math.abs(residual) <= orb) return { kind: "indirect45", offset: residual };
  return null;
}

const byOrb = (x: DialContact, y: DialContact) => Math.abs(x.offset) - Math.abs(y.offset);

/** 軸接觸：哪些點本身落在軸上 */
export function pointContacts(axisDial: number, points: MidpointInput[], orb: number): PointContact[] {
  const found: PointContact[] = [];
  for (const p of points) {
    const contact = classifyContact(axisDial, p.longitude, orb);
    if (contact) found.push({ ...contact, point: p.id, longitude: p.longitude });
  }
  return found.sort(byOrb);
}

/** 中點樹：哪些中點落在軸上 */
export function midpointContacts(axisDial: number, points: MidpointInput[], orb: number): MidpointContact[] {
  const found: MidpointContact[] = [];
  for (const m of allMidpoints(points)) {
    const contact = classifyContact(axisDial, m.longitude, orb);
    if (contact) found.push({ ...contact, a: m.a, b: m.b, longitude: m.longitude });
  }
  return found.sort(byOrb);
}

/**
 * 行星公式：A + B − C 落在軸上。
 * 這是漢堡學派的「行星圖式」（planetary picture）寫法，等價於「A、B 的中點與 C、軸 的中點重合」。
 * A 與 B 可以交換，所以只取 a < b 的組合；C 不與 A、B 相同。
 */
export function formulaContacts(axisDial: number, points: MidpointInput[], orb: number): FormulaContact[] {
  const found: FormulaContact[] = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      for (const c of points) {
        if (c.id === points[i].id || c.id === points[j].id) continue;
        const longitude = norm360(points[i].longitude + points[j].longitude - c.longitude);
        const contact = classifyContact(axisDial, longitude, orb);
        if (contact) {
          found.push({ ...contact, a: points[i].id, b: points[j].id, c: c.id, longitude });
        }
      }
    }
  }
  return found.sort(byOrb).slice(0, MAX_FORMULAS);
}

/** 盤面要畫的每一個點在 90 度盤上的位置 */
export function dialPositions(points: MidpointInput[]): { id: PointId; dial: number; longitude: number }[] {
  return points.map((p) => ({ id: p.id, dial: dial90(p.longitude), longitude: p.longitude }));
}
