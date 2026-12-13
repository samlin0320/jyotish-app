// SPDX-License-Identifier: AGPL-3.0-only
// 把偏好設定換成計算要用的參數：命盤設定、Bhava 宮位。
import { bhavaLayout, houseOfLongitude, type BhavaHouse } from "@/core/bhava";
import type { ChartFacts, ChartSettings } from "@/core/types";
import type { VargaNumber } from "@/core/varga";
import { vargaPositionOf } from "./chartItems";
import type { ModelOptions } from "./chartItems";
import { DEFAULT_PREFS, type Prefs } from "./storage";

/** 偏好設定裡會影響整張盤計算的部分 */
export function chartSettings(prefs: Prefs | null): ChartSettings {
  const p = prefs ?? DEFAULT_PREFS;
  return {
    ayanamsa: p.ayanamsa,
    ...(p.ayanamsa === "custom" ? { customAyanamsa: p.customAyanamsa } : {}),
    node: p.node,
    dashaYearDays: p.dashaYearDays,
    positions: p.positions,
    zodiac: p.zodiac,
  };
}

/** 這些值有任何一個變了就要重算整張盤 */
export function chartSettingsKey(prefs: Prefs | null): string {
  const s = chartSettings(prefs);
  return [s.ayanamsa, s.customAyanamsa ?? "", s.node, s.dashaYearDays, s.positions, s.zodiac].join(":");
}

export interface BhavaView {
  houses: BhavaHouse[];
  /** 本命黃經（D1）落在第幾宮；基於分盤時會先換成分盤裡的位置 */
  houseOf(longitude: number): number;
}

export type BhavaPrefs = Pick<Prefs, "bhavaSystem" | "bhavaVarga" | "bhavaRef" | "bhavaAnchor" | "bhavaNodeReverse" | "vargaMethods">;

/** 依設定排出 Bhava 盤的十二宮；沒有上升時回傳 null */
export function bhavaView(chart: ChartFacts, prefs: BhavaPrefs | null): BhavaView | null {
  if (!chart.lagna) return null;
  const p = prefs ?? DEFAULT_PREFS;
  const n = p.bhavaVarga as VargaNumber;
  // 基於分盤：上升與各星都換成該分盤裡的位置（分盤星座 × 30° + 分盤內度數）
  const project = (longitude: number) => {
    if (n === 1) return longitude;
    const v = vargaPositionOf(longitude, n, p.vargaMethods);
    return v.rashi * 30 + v.degree;
  };
  const ref = p.bhavaRef === "lagna" ? undefined : chart.grahas.find((g) => g.id === p.bhavaRef);
  const houses = bhavaLayout({
    lagna: project(chart.lagna.longitude),
    system: p.bhavaSystem,
    anchor: p.bhavaAnchor,
    reference: ref ? project(ref.longitude) : undefined,
    reverseDegree: p.bhavaNodeReverse && (p.bhavaRef === "rahu" || p.bhavaRef === "ketu"),
    quadrantCusps: n === 1 && p.bhavaSystem !== "equal" && p.bhavaSystem !== "rasi" && p.bhavaSystem !== "pada" ? chart.houseCusps[p.bhavaSystem] : null,
  });
  return { houses, houseOf: (longitude) => houseOfLongitude(houses, project(longitude)) };
}

/** 畫盤用的選項：指標星排法、Bhava 宮位、是否顯示天海冥 */
export function modelOptions(chart: ChartFacts, prefs: Prefs): ModelOptions {
  return {
    scheme: prefs.karakaScheme,
    rahu: prefs.rahuKaraka,
    bhava: bhavaView(chart, prefs),
    showOuter: prefs.showOuterPlanets,
    vargaMethods: prefs.vargaMethods,
  };
}
