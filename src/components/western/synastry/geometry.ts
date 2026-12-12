// SPDX-License-Identifier: AGPL-3.0-only
// 合盤圓盤共用的幾何計算：極座標換算與符號錯開。只算座標，不畫圖、不做占星計算。
// 畫法與本命盤的圓盤一致（上升在正左方、星座逆時針），但那個元件的函式沒有對外開放，所以這裡另寫一份。
import type { PointId, PointKind } from "@/western/types";

export const norm360 = (x: number) => ((x % 360) + 360) % 360;

/** 圓盤上要畫出來的一個點。行星與組合盤的中點都符合這個形狀 */
export interface WheelMark {
  id: PointId;
  kind: PointKind;
  longitude: number;
  sign: number;
  degree: number;
  retrograde: boolean;
  /** 落在**這張圓盤**所用宮位制的第幾宮；沒有宮位時為 null */
  house: number | null;
}

/**
 * 產生黃經到畫面座標的換算函式。
 * base 是要擺在正左方的黃經（通常是上升點）；角度往逆時針方向增加。
 */
export function polarFactory(center: number, base: number) {
  return (longitude: number, radius: number): [number, number] => {
    const t = ((180 + longitude - base) * Math.PI) / 180;
    return [center + radius * Math.cos(t), center - radius * Math.sin(t)];
  };
}

/**
 * 把擠在一起的角度推開，回傳每個點的顯示角度（仍以 base 為 0 的相對角度）。
 * 點太多時自動縮小間距，避免互相推擠到繞不回來。
 */
export function spreadAngles(items: { id: PointId; angle: number }[], minGap: number): Map<PointId, number> {
  const sorted = [...items].sort((x, y) => x.angle - y.angle);
  const n = sorted.length;
  const out = new Map<PointId, number>();
  if (n === 0) return out;
  const gap = Math.min(minGap, (360 / n) * 0.92);
  const angles = sorted.map((s) => s.angle);
  for (let iteration = 0; iteration < 400; iteration++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (i === j) break;
      const between = angles[j] - angles[i] + (j === 0 ? 360 : 0);
      if (between < gap - 1e-6) {
        const push = (gap - between) / 2;
        angles[i] -= push;
        angles[j] += push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  sorted.forEach((s, i) => out.set(s.id, angles[i]));
  return out;
}
