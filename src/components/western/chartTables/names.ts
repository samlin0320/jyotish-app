// SPDX-License-Identifier: AGPL-3.0-only
// 本命盤新增的幾個資料分頁專用的中文名稱（繁體、台灣用語）。既有的名稱檔都不改，這裡只補新概念。
import type { Modality } from "@/western/tables/degrees";
import type { ReceptionKind } from "@/western/tables/features";
import type { BesiegeOrbMode, RayBodySet } from "@/western/tables/rays";

export const RECEPTION_KIND_ZH: Record<ReceptionKind, string> = {
  domicile: "本垣",
  exaltation: "曜升",
  triplicity: "三分",
  term: "界",
  face: "十度",
};

export const MODALITY_LABEL_ZH: Record<Modality, string> = {
  0: "本位星座",
  1: "固定星座",
  2: "變動星座",
};

export const RAY_BODY_SET_ZH: Record<RayBodySet, string> = {
  classical7: "七主星",
  planets10: "十行星",
};

export const BESIEGE_ORB_MODE_ZH: Record<BesiegeOrbMode, string> = {
  aspect: "相位容許度",
  fixed5: "固定 5 度",
};

/** −0.26 → 「−0.26°」；用十進位度數，和差距很小的度分比起來好讀 */
export function formatDelta(degree: number): string {
  const sign = degree < 0 ? "−" : "+";
  return `${sign}${Math.abs(degree).toFixed(2)}°`;
}
