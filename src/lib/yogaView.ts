// SPDX-License-Identifier: AGPL-3.0-only
// 瑜伽分頁用的輔助：把命盤（本命 D1 或某張分盤）交給規則引擎、篩選條件、分類與出處的名稱。
import { dignityOf } from "@/core/chart";
import type { ChartFacts, GrahaId, GrahaPosition, YogaResult } from "@/core/types";
import type { VargaNumber } from "@/core/varga";
import {
  YOGA_META,
  applyCombustionRule,
  evaluateYogas,
  type CombustionRule,
  type YogaCategory,
  type YogaSource,
} from "@/core/yoga";
import { nakshatraOf, navamsaRashiOf } from "@/core/zodiac";
import { vargaRows } from "./chartItems";
import type { VargaMethodChoice } from "./chartItems";
import { GRAHA_ZH } from "./names";
import { YOGA_TEXT } from "./yogaText";

export type YogaStatusFilter = "matched" | "unmatched" | "all";

export interface YogaFilter {
  status: YogaStatusFilter;
  category: YogaCategory | "all";
  graha: GrahaId | "all";
  source: YogaSource | "all";
  /** 搜尋字串：比對名稱、分類與成立條件 */
  query: string;
}

export const DEFAULT_YOGA_FILTER: YogaFilter = { status: "matched", category: "all", graha: "all", source: "all", query: "" };

export const YOGA_STATUS_LABEL: Record<YogaStatusFilter, string> = { matched: "成立", unmatched: "未成立", all: "全部" };

export const YOGA_CATEGORY_LABEL: Record<YogaCategory, string> = {
  sun: "太陽",
  moon: "月亮",
  raja: "Raja Yoga 與宮主結合",
  mahapurusha: "Pancha Mahapurusha",
  nabhasa: "Nabhasa（形態）",
  other: "其他",
};

export const YOGA_SOURCE_LABEL: Record<YogaSource, string> = {
  bphs: "BPHS",
  textbook: "現代教科書",
  other: "其他文獻或通行說法",
};

/** 展開一條規則時顯示的出處說明 */
export const YOGA_SOURCE_NOTE: Record<YogaSource, string> = {
  bphs: "Brihat Parashara Hora Shastra（BPHS）裡有這個組合；各譯本的條文與章節編號不盡相同，這裡採通行的讀法。",
  textbook: "古典文獻沒有一致的條文，採現代教科書的通行定義（例如 P.V.R. Narasimha Rao《Vedic Astrology: An Integrated Approach》第 11 章）。",
  other: "出自 BPHS 以外的文獻（例如 Phaladeepika、Brihat Jataka）或後世通行的說法，各派定義有出入。",
};

export const COMBUSTION_RULE_LABEL: Record<CombustionRule, string> = {
  threshold: "依與太陽的距離",
  exempt: "逆行水星、順行金星不算",
};

/** 篩選選單裡可選的星體（九曜） */
export const YOGA_FILTER_GRAHAS: GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];

/**
 * 把九曜換到指定分盤：星座、度數、宮位、廟旺都用分盤裡的位置；逆行與燃燒沿用本命 D1 的事實。
 * 分盤是本命 D1（n = 1）時原樣回傳。
 */
export function yogaGrahasInVarga(chart: ChartFacts, n: VargaNumber, methods?: VargaMethodChoice | null): { lagnaRashi: number | null; grahas: GrahaPosition[] } {
  if (n === 1) return { lagnaRashi: chart.lagna?.rashi ?? null, grahas: chart.grahas };
  const rows = vargaRows(chart, n, methods);
  const lagna = rows.find((r) => r.id === "lagna");
  const grahas = chart.grahas.map((g) => {
    const row = rows.find((r) => r.id === g.id)!;
    const { rashi, degree, longitude } = row.position;
    return {
      ...g,
      longitude,
      rashi,
      degree,
      house: row.house,
      dignity: dignityOf(g.id, rashi, degree),
      nakshatra: nakshatraOf(longitude),
      navamsaRashi: navamsaRashiOf(longitude),
      vargottama: false,
    };
  });
  return { lagnaRashi: lagna ? lagna.position.rashi : null, grahas };
}

/** 指定分盤與燃燒條件下的規則結果 */
export function yogasOf(chart: ChartFacts, n: VargaNumber, combustion: CombustionRule, methods?: VargaMethodChoice | null): YogaResult[] {
  const { lagnaRashi, grahas } = yogaGrahasInVarga(chart, n, methods);
  return evaluateYogas({ lagnaRashi, grahas: applyCombustionRule(grahas, combustion) });
}

function matchesQuery(rule: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = YOGA_TEXT[rule];
  if (!text) return rule.toLowerCase().includes(q);
  return [text.name, text.group, text.condition].some((s) => s.toLowerCase().includes(q));
}

/** 依篩選條件留下要顯示的規則；星體篩選比對的是規則檢查到的星體 */
export function filterYogas(yogas: YogaResult[], filter: YogaFilter): YogaResult[] {
  return yogas.filter((y) => {
    const info = YOGA_META[y.rule];
    if (filter.status === "matched" && !y.matched) return false;
    if (filter.status === "unmatched" && y.matched) return false;
    if (filter.category !== "all" && info?.category !== filter.category) return false;
    if (filter.source !== "all" && info?.source !== filter.source) return false;
    if (filter.graha !== "all" && !(y.involved ?? []).includes(filter.graha)) return false;
    return matchesQuery(y.rule, filter.query);
  });
}

/** 「火星、金星」；沒有時回傳空字串 */
export function involvedText(y: YogaResult): string {
  return (y.involved ?? []).map((id) => GRAHA_ZH[id]).join("、");
}
