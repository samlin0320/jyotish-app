// SPDX-License-Identifier: AGPL-3.0-only
// 古典技法頁面用的中文名稱（繁體、台灣用語）。既有的 src/western/names.ts 不改，這裡只補新概念。
import { POINT_ZH } from "@/western/names";
import type { AntisciaKind } from "./antiscia";
import type { DignityKind } from "./dignities";
import type { BuiltinTermId, LotId, LotTermId } from "./lots";
import type { MidpointRelation } from "./midpoints";
import type { FirdariaLord } from "./timeLords";

export const LOT_ZH: Record<LotId, string> = {
  fortune: "福點",
  spirit: "精神點",
  basis: "基礎點",
  exaltation: "擢升點",
  eros: "愛神點",
  necessity: "必需點",
  courage: "勇氣點",
  victory: "勝利點",
  nemesis: "復仇點",
  substance: "物質點",
  assets: "資產點",
  marriage: "婚姻點",
  marriageOfMen: "男婚姻點",
  marriageOfWomen: "女婚姻點",
  divorce: "離婚點",
  sons: "兒子點",
  daughters: "女兒點",
  father: "父親點",
  mother: "母親點",
  faith: "信仰點",
  brothers: "手足點",
  love: "愛情點",
  inheritance: "繼承點",
  sickness: "疾病點",
  betrayal: "背叛點",
  play: "遊戲點",
  peril: "危難點",
  death: "死亡點",
};

/** 阿拉伯點的西方原名，方便對照原文資料 */
export const LOT_LATIN: Record<LotId, string> = {
  fortune: "Lot of Fortune",
  spirit: "Lot of Spirit",
  basis: "Lot of Basis",
  exaltation: "Lot of Exaltation",
  eros: "Lot of Eros",
  necessity: "Lot of Necessity",
  courage: "Lot of Courage",
  victory: "Lot of Victory",
  nemesis: "Lot of Nemesis",
  substance: "Lot of Substance",
  assets: "Lot of Possessions",
  marriage: "Lot of Marriage",
  marriageOfMen: "Lot of Marriage of Men",
  marriageOfWomen: "Lot of Marriage of Women",
  divorce: "Lot of Divorce",
  sons: "Lot of Sons",
  daughters: "Lot of Daughters",
  father: "Lot of the Father",
  mother: "Lot of the Mother",
  faith: "Lot of Faith",
  brothers: "Lot of Brothers",
  love: "Lot of Love",
  inheritance: "Lot of Inheritance",
  sickness: "Lot of Sickness",
  betrayal: "Lot of Betrayal",
  play: "Lot of Play",
  peril: "Lot of Peril",
  death: "Lot of Death",
};

/** 公式裡每一項的中文，包含只有內建公式用得到的宮頭與守護星 */
export const LOT_BUILTIN_TERM_ZH: Record<BuiltinTermId, string> = {
  asc: "上升",
  sun: "太陽",
  moon: "月亮",
  mercury: "水星",
  venus: "金星",
  mars: "火星",
  jupiter: "木星",
  saturn: "土星",
  neptune: "海王星",
  fortune: "福點",
  spirit: "精神點",
  cusp2: "第 2 宮宮頭",
  cusp7: "第 7 宮宮頭",
  cusp8: "第 8 宮宮頭",
  lordOfCusp2: "第 2 宮主星",
  lordOfCusp8: "第 8 宮主星",
  sunExaltation: "太陽曜升度（牡羊 19°）",
  moonExaltation: "月亮曜升度（金牛 3°）",
};

/** 自訂公式的選單用的名稱 */
export const LOT_TERM_ZH: Record<LotTermId, string> = {
  asc: LOT_BUILTIN_TERM_ZH.asc,
  sun: LOT_BUILTIN_TERM_ZH.sun,
  moon: LOT_BUILTIN_TERM_ZH.moon,
  mercury: LOT_BUILTIN_TERM_ZH.mercury,
  venus: LOT_BUILTIN_TERM_ZH.venus,
  mars: LOT_BUILTIN_TERM_ZH.mars,
  jupiter: LOT_BUILTIN_TERM_ZH.jupiter,
  saturn: LOT_BUILTIN_TERM_ZH.saturn,
  fortune: LOT_BUILTIN_TERM_ZH.fortune,
  spirit: LOT_BUILTIN_TERM_ZH.spirit,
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
