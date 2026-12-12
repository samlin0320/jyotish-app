// SPDX-License-Identifier: AGPL-3.0-only
// 大運面板用的輔助：選單名稱、運主名稱、星宿關係、逐層展開。
import { VIMSHOTTARI_ORDER } from "@/core/constants";
import {
  DASHA_START_POINTS,
  DASHA_SYSTEM_IDS,
  YOGINI_NAMES,
  dashaChildren,
  type DashaResult,
  type DashaStartPoint,
  type DashaSystemId,
  type RashiDashaPeriod,
} from "@/core/dashaSystems";
import type { ChartFacts, DashaPeriod, GrahaId } from "@/core/types";
import { GRAHA_ZH, RASHI_ZH } from "./names";

export type AnyDashaPeriod = DashaPeriod | RashiDashaPeriod;

export const DASHA_START_LABEL: Record<DashaStartPoint, string> = {
  moon: "月亮",
  lagna: "上升",
  sun: "太陽",
  mercury: "水星",
  venus: "金星",
  mars: "火星",
  jupiter: "木星",
  saturn: "土星",
  rahu: "北交點（羅睺）",
  ketu: "南交點（計都）",
};

/** 各層的名稱；第六、七層沒有通行的稱呼，用層數 */
export const DASHA_LEVEL_NAME = ["Mahadasha", "Antardasha", "Pratyantardasha", "Sookshma", "Prana", "Deha", "第七層"];

export function validDashaSystem(id: string): DashaSystemId {
  return (DASHA_SYSTEM_IDS as readonly string[]).includes(id) ? (id as DashaSystemId) : "vimshottari";
}

export function validDashaStart(id: string): DashaStartPoint {
  return (DASHA_START_POINTS as readonly string[]).includes(id) ? (id as DashaStartPoint) : "moon";
}

/** 運主的名稱：行星用中文名（Yogini 另外帶上 Yogini 的名字），星座用星座名 */
export function dashaLordName(result: DashaResult, period: AnyDashaPeriod): string {
  if (result.lordKind === "rashi") return RASHI_ZH[period.lord as number];
  const lord = period.lord as GrahaId;
  const yogini = result.system === "yogini" ? YOGINI_NAMES[lord] : undefined;
  return yogini ? `${yogini}（${GRAHA_ZH[lord]}）` : GRAHA_ZH[lord];
}

// Navatara：從月亮所在星宿的宿主起，依 Vimshottari 的順序數到運主是第幾個
const TARA_ZH = ["命", "榮", "衰", "安", "危", "成", "壞", "友", "親"];
const TARA_NAME = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhaka", "Naidhana", "Mitra", "Parama Mitra"];

/** 運主和月亮星宿的關係；運主是星座時沒有 */
export function taraOf(chart: ChartFacts, lord: GrahaId): { zh: string; name: string } {
  const moonLord = chart.grahas.find((g) => g.id === "moon")!.nakshatra.lord;
  const i = (VIMSHOTTARI_ORDER.indexOf(lord) - VIMSHOTTARI_ORDER.indexOf(moonLord) + 9) % 9;
  return { zh: TARA_ZH[i], name: TARA_NAME[i] };
}

/** 樹狀列表最多展開到第幾層 */
export const DASHA_TREE_DEPTH = 7;

/** 某一段的下一層子期間：已經算好的直接用，否則點開時才算 */
export function dashaChildrenOf(result: DashaResult, period: AnyDashaPeriod): AnyDashaPeriod[] {
  if (period.children.length > 0) return period.children;
  if (period.level >= DASHA_TREE_DEPTH) return [];
  return result.lordKind === "graha"
    ? dashaChildren(result, period as DashaPeriod)
    : dashaChildren(result, period as RashiDashaPeriod);
}
