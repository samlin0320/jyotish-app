// SPDX-License-Identifier: AGPL-3.0-only
// Sphuta Drishti（行星相位強度）：由兩個黃經的差算出相位值，單位 Virupa（Shashtiamsa）。純函式。
//
// 規則：B. V. Raman《Graha and Bhava Balas》的 Drishti 表（BPHS 26 章的通行算法）。
//   d = 被看的點的黃經 − 看的星的黃經（0 到 360）
//   0–30：0；30–60：(d−30)/2；60–90：d−45；90–120：30+(120−d)/2；120–150：150−d；
//   150–180：2(d−150)；180–300：(300−d)/2；300–360：0。
//   特殊相位：火星在 90–120、210–240 加 15；木星在 120–150、240–270 加 30；土星在 60–90、270–300 加 45。
// 特殊相位加成後可能超過 60。這裡不截斷（參考站的相位強度表與 Bhava Drishti Bala 都不截斷）；
// Shadbala 的 Drik Bala 用的是 shadbala.ts 的 drishtiPinda()，等於這裡的值再以 60 為上限。
import { SEVEN } from "../constants";
import { norm360 } from "../zodiac";
import type { SevenId } from "./shadbala";

const SEVEN_IDS = SEVEN as SevenId[];

interface SpecialDrishti {
  bonus: number;
  /** 加成的角距區間：含起點、不含終點 */
  ranges: readonly (readonly [number, number])[];
}

/** 火、木、土的特殊相位加成 */
export const SPECIAL_DRISHTI: Partial<Record<SevenId, SpecialDrishti>> = {
  mars: { bonus: 15, ranges: [[90, 120], [210, 240]] },
  jupiter: { bonus: 30, ranges: [[120, 150], [240, 270]] },
  saturn: { bonus: 45, ranges: [[60, 90], [270, 300]] },
};

/** 不分行星的一般相位值（0 到 60） */
export function baseDrishti(angle: number): number {
  const d = norm360(angle);
  if (d < 30) return 0;
  if (d < 60) return (d - 30) / 2;
  if (d < 90) return d - 45;
  if (d < 120) return 30 + (120 - d) / 2;
  if (d < 150) return 150 - d;
  if (d < 180) return 2 * (d - 150);
  if (d < 300) return (300 - d) / 2;
  return 0;
}

/** source 這顆星對角距 angle 處的相位值；含特殊相位加成，不截斷 */
export function sphutaDrishti(source: SevenId, angle: number): number {
  const d = norm360(angle);
  const special = SPECIAL_DRISHTI[source];
  const boosted = special?.ranges.some(([from, to]) => d >= from && d < to) ?? false;
  return baseDrishti(d) + (boosted && special ? special.bonus : 0);
}

export interface DrishtiPair {
  from: SevenId;
  to: SevenId;
  /** 被看的星的黃經 − 看的星的黃經，0 到 360 */
  angle: number;
  strength: number;
}

/** 七曜兩兩之間的相位值：每顆星依序看其餘六顆，共 42 筆 */
export function drishtiPairs(longitudes: Readonly<Record<SevenId, number>>): DrishtiPair[] {
  return SEVEN_IDS.flatMap((from) =>
    SEVEN_IDS.filter((to) => to !== from).map((to) => {
      const angle = norm360(longitudes[to] - longitudes[from]);
      return { from, to, angle, strength: sphutaDrishti(from, angle) };
    }),
  );
}
