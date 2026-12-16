// SPDX-License-Identifier: AGPL-3.0-only
// 古典技法那一頁的分頁代號。盤種列的「法達」「小限」沒有自己的頁面，
// 是連到古典技法頁並用 ?tab= 指定要開哪一個分頁（見 registry.ts）。
import type { ChartKindId } from "./registry";

export const TECHNIQUE_TAB_IDS = ["dignities", "lots", "stars", "antiscia", "midpoints", "firdaria", "profection"] as const;
export type TechniqueTabId = (typeof TECHNIQUE_TAB_IDS)[number];

export const DEFAULT_TECHNIQUE_TAB: TechniqueTabId = "dignities";

/** 網址上的 ?tab= 換成分頁代號；沒有帶或不認得的值回到第一個分頁 */
export function techniqueTabFromQuery(value: string | null | undefined): TechniqueTabId {
  return TECHNIQUE_TAB_IDS.find((id) => id === value) ?? DEFAULT_TECHNIQUE_TAB;
}

/** 這個分頁在盤種列上對應哪一個盤種；不是盤種的分頁回傳 null */
export function chartKindOfTechniqueTab(tab: TechniqueTabId): ChartKindId | null {
  return tab === "firdaria" || tab === "profection" ? tab : null;
}
