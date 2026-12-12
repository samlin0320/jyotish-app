// SPDX-License-Identifier: AGPL-3.0-only
// 映點（antiscia）與反映點（contra-antiscia）。
//
// 採用的做法：映點以 0° 巨蟹—0° 摩羯這條夏至冬至軸為對稱軸，也就是把黃經對 90°／270° 鏡射：
//   映點 = 180° − 黃經（牡羊 10° 的映點在處女 20°，兩者離至點等距）
//   反映點 = 360° − 黃經（以 0° 牡羊—0° 天秤的春分秋分軸鏡射）
// 這是 William Lilly 與傳統占星常用的定義（又稱「同度數的日影」）。映點關係是互相的：
// A 的映點落在 B 上時，B 的映點也落在 A 上。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { signedDifference } from "@/western/aspects";
import type { PointId } from "@/western/types";

export interface AntisciaInput {
  id: PointId;
  longitude: number;
}

/** 映點：以 0° 巨蟹—0° 摩羯軸鏡射 */
export function antiscion(longitude: number): number {
  return norm360(180 - longitude);
}

/** 反映點：以 0° 牡羊—0° 天秤軸鏡射 */
export function contraAntiscion(longitude: number): number {
  return norm360(-longitude);
}

export interface AntisciaRow {
  id: PointId;
  longitude: number;
  antiscion: number;
  antiscionSign: number;
  antiscionDegree: number;
  contra: number;
  contraSign: number;
  contraDegree: number;
}

/** 每顆星的映點與反映點位置 */
export function antisciaRows(points: AntisciaInput[]): AntisciaRow[] {
  return points.map((p) => {
    const a = antiscion(p.longitude);
    const c = contraAntiscion(p.longitude);
    return {
      id: p.id,
      longitude: norm360(p.longitude),
      antiscion: a,
      antiscionSign: rashiOf(a),
      antiscionDegree: degreeInRashi(a),
      contra: c,
      contraSign: rashiOf(c),
      contraDegree: degreeInRashi(c),
    };
  });
}

export type AntisciaKind = "antiscion" | "contra";

export interface AntisciaPair {
  a: PointId;
  b: PointId;
  kind: AntisciaKind;
  /** a 的映點（或反映點）位置 */
  target: number;
  /** 與 b 的差距（度） */
  orb: number;
}

/** 互成映點／反映點的星體對。容許度預設 1 度 */
export function findAntiscia(points: AntisciaInput[], orb = 1): AntisciaPair[] {
  const pairs: AntisciaPair[] = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i];
      const b = points[j];
      for (const kind of ["antiscion", "contra"] as AntisciaKind[]) {
        const target = kind === "antiscion" ? antiscion(a.longitude) : contraAntiscion(a.longitude);
        const delta = Math.abs(signedDifference(target, b.longitude));
        if (delta <= orb) pairs.push({ a: a.id, b: b.id, kind, target, orb: delta });
      }
    }
  }
  return pairs.sort((x, y) => x.orb - y.orb);
}
