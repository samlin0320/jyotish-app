// SPDX-License-Identifier: AGPL-3.0-only
// 古典技法頁面用的中文名稱（繁體、台灣用語）。既有的 src/western/names.ts 不改，這裡只補新概念。
import { POINT_ZH } from "@/western/names";
import type { AntisciaKind } from "./antiscia";
import type { DignityKind } from "./dignities";
import type { LotId, LotTermId } from "./lots";
import type { MidpointRelation } from "./midpoints";
import type { FirdariaLord } from "./timeLords";

export const LOT_ZH: Record<LotId, string> = {
  fortune: "福點",
  spirit: "精神點",
  necessity: "必要點",
  eros: "愛情點",
  courage: "勇氣點",
  victory: "勝利點",
  nemesis: "復仇點",
};

/** 阿拉伯點的西方原名，方便對照原文資料 */
export const LOT_LATIN: Record<LotId, string> = {
  fortune: "Lot of Fortune",
  spirit: "Lot of Spirit",
  necessity: "Lot of Necessity",
  eros: "Lot of Eros",
  courage: "Lot of Courage",
  victory: "Lot of Victory",
  nemesis: "Lot of Nemesis",
};

export const LOT_TERM_ZH: Record<LotTermId, string> = {
  asc: "上升",
  sun: "太陽",
  moon: "月亮",
  mercury: "水星",
  venus: "金星",
  mars: "火星",
  jupiter: "木星",
  saturn: "土星",
  fortune: "福點",
  spirit: "精神點",
};

/** 尊貴表的欄位標題 */
export const DIGNITY_COLUMN_ZH: Record<DignityKind, string> = {
  domicile: "廟",
  exaltation: "旺",
  triplicity: "三分",
  term: "界",
  face: "面",
  detriment: "陷",
  fall: "弱",
};

export const DIGNITY_COLUMN_FULL_ZH: Record<DignityKind, string> = {
  domicile: "入廟（守護）",
  exaltation: "入旺（擢升）",
  triplicity: "三分性",
  term: "界（埃及界）",
  face: "面（十度）",
  detriment: "落陷",
  fall: "入弱",
};

export const MIDPOINT_RELATION_ZH: Record<MidpointRelation, string> = {
  conjunction: "合",
  opposition: "沖",
  square: "刑",
};

export const ANTISCIA_KIND_ZH: Record<AntisciaKind, string> = {
  antiscion: "映點",
  contra: "反映點",
};

/** 法達的主星名稱；交點沿用本命盤的名稱 */
export function firdariaLordZh(lord: FirdariaLord): string {
  return POINT_ZH[lord];
}

/** 2.857 → 「2 年 10 個月」 */
export function formatYears(years: number): string {
  const whole = Math.floor(years + 1e-9);
  const months = Math.round((years - whole) * 12);
  if (months === 0) return `${whole} 年`;
  if (months === 12) return `${whole + 1} 年`;
  return whole === 0 ? `${months} 個月` : `${whole} 年 ${months} 個月`;
}

/** 表格裡用的單字星體代號 */
export const PLANET_CHAR: Record<string, string> = {
  sun: "日",
  moon: "月",
  mercury: "水",
  venus: "金",
  mars: "火",
  jupiter: "木",
  saturn: "土",
  uranus: "天",
  neptune: "海",
  pluto: "冥",
  northNode: "北",
  southNode: "南",
};
