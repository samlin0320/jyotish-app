// SPDX-License-Identifier: AGPL-3.0-only
// 把計算結果轉成盤面上要畫的標記。
import { DRISHTI_HOUSES } from "@/core/constants";
import type { MomentFacts } from "@/core/moment";
import type { ChartFacts, GrahaId, GrahaPosition, OuterPlanetId, TransitFacts } from "@/core/types";
import { VARGA_INFO, VARGA_NUMBERS, type VargaNumber, type VargaPosition } from "@/core/varga";
import { vargaPositionWith } from "@/core/vargaMethods";
import type { ChartItem } from "@/components/ChartSvg";
import { GRAHA_ABBR, GRAHA_GLYPH_ZH, GRAHA_SYMBOL, GRAHA_ZH, RASHI_ZH } from "./names";
import type { BhavaView } from "./chartOptions";
import type { TermDisplay } from "./storage";

/**
 * 盤種：d1 到 d150 是分盤，moon 是以月亮為第一宮的本命盤，
 * bhava 是以上升點度數為第一宮中點的等宮盤（星照所在的宮擺放，不照星座）
 */
export type ChartKind = `d${VargaNumber}` | "moon" | "bhava";

export const CHART_KINDS: ChartKind[] = [...VARGA_NUMBERS.map((n) => `d${n}` as ChartKind), "moon", "bhava"];

/** 這個盤種用的是第幾分盤（月亮盤與 Bhava 盤用 D1 的位置） */
export function vargaOf(kind: ChartKind): VargaNumber {
  return kind === "moon" || kind === "bhava" ? 1 : (Number(kind.slice(1)) as VargaNumber);
}

/** 分頁上的短名稱：Rasi、D9、Mo、Bhava */
export function chartKindShort(kind: ChartKind): string {
  if (kind === "bhava") return "Bhava";
  return kind === "moon" ? "Mo" : kind === "d1" ? "Rasi" : `D${vargaOf(kind)}`;
}

/** 完整名稱：D9 Navamsa */
export function chartKindLabel(kind: ChartKind): string {
  if (kind === "bhava") return "Bhava";
  if (kind === "moon") return "Mo";
  if (kind === "d1") return "Rasi";
  const n = vargaOf(kind);
  return `D${n} ${VARGA_INFO[n].name}`;
}

export interface ChartModel {
  kind: ChartKind;
  /** 第一宮所在的星座 */
  refRashi: number;
  /** 是否因為出生時間不明，改以月亮所在星座當第一宮 */
  refIsMoonFallback: boolean;
  items: ChartItem[];
}

export function grahaText(id: GrahaId, term: TermDisplay): string {
  return term === "glyph" ? GRAHA_SYMBOL[id] : term === "zh" ? GRAHA_GLYPH_ZH[id] : GRAHA_ABBR[id];
}

export function lagnaText(term: TermDisplay): string {
  return term === "glyph" ? "Asc" : term === "zh" ? "升" : "As";
}

/**
 * Jaimini 的八個變動指標星（Chara Karaka）：七曜加羅睺，依星座內度數由大到小排列。
 * 羅睺永遠逆行，度數從星座尾端倒著算（30° 減去星座內度數）。計都不列入。
 */
export const KARAKA_ORDER = ["Ak", "Amk", "Bk", "Mk", "Pik", "Pk", "Gk", "Dk"] as const;
/** 只用七曜時沒有 Pik（Pitri Karaka） */
export const KARAKA_ORDER_SEVEN = ["Ak", "Amk", "Bk", "Mk", "Pk", "Gk", "Dk"] as const;

/** 畫盤時的選項：指標星的排法，加上 Bhava 盤的宮位與是否顯示天海冥 */
export interface ModelOptions extends KarakaOptions {
  bhava?: BhavaView | null;
  showOuter?: boolean;
  /** 各分盤選用的算法 */
  vargaMethods?: VargaMethodChoice | null;
}

export interface KarakaOptions {
  /** 8 = 七曜加羅睺（預設），7 = 只用七曜 */
  scheme?: "8" | "7";
  /** 羅睺的度數：reverse = 從星座尾端倒著算（預設），direct = 照一般算 */
  rahu?: "reverse" | "direct";
}

export function charaKarakas(grahas: GrahaPosition[], options: KarakaOptions = {}): Partial<Record<GrahaId, string>> {
  const withRahu = (options.scheme ?? "8") === "8";
  const reverse = (options.rahu ?? "reverse") === "reverse";
  const ranked = grahas
    .filter((g) => g.id !== "ketu" && (withRahu || g.id !== "rahu"))
    .map((g) => ({ id: g.id, degree: g.id === "rahu" && reverse ? 30 - g.degree : g.degree }))
    .sort((a, b) => b.degree - a.degree);
  const order = withRahu ? KARAKA_ORDER : KARAKA_ORDER_SEVEN;
  const out: Partial<Record<GrahaId, string>> = {};
  ranked.forEach((g, i) => {
    out[g.id] = order[i];
  });
  return out;
}

/** 盤面上的度數：7°11′（度不補零） */
export function chartDegree(degree: number): string {
  const totalMinutes = Math.floor(degree * 60 + 1e-9);
  return `${Math.floor(totalMinutes / 60)}°${String(totalMinutes % 60).padStart(2, "0")}′`;
}

export interface VargaRow {
  /** lagna 或行星代號 */
  id: "lagna" | GrahaId;
  position: VargaPosition;
  /** 從這張分盤的上升起算的宮位；沒有上升時為 null */
  house: number | null;
}

/** 每張分盤選用的算法：鍵是分盤號（"9"），值是算法代號；沒列的用預設 */
export type VargaMethodChoice = Readonly<Record<string, string>>;

/** 一個黃經在指定分盤的位置，依設定選用的算法 */
export function vargaPositionOf(longitude: number, n: VargaNumber, methods?: VargaMethodChoice | null): VargaPosition {
  return vargaPositionWith(longitude, n, methods?.[String(n)]);
}

/** 上升與九曜在指定分盤的位置 */
export function vargaRows(chart: ChartFacts, n: VargaNumber, methods?: VargaMethodChoice | null): VargaRow[] {
  const vargaPosition = (longitude: number, vn: VargaNumber) => vargaPositionOf(longitude, vn, methods);
  const lagna = chart.lagna ? vargaPosition(chart.lagna.longitude, n) : null;
  const house = (rashi: number) => (lagna ? ((rashi - lagna.rashi + 12) % 12) + 1 : null);
  const rows: VargaRow[] = [];
  if (lagna) rows.push({ id: "lagna", position: lagna, house: 1 });
  for (const g of chart.grahas) {
    const position = vargaPosition(g.longitude, n);
    rows.push({ id: g.id, position, house: house(position.rashi) });
  }
  return rows;
}

export function buildChartModel(
  chart: ChartFacts,
  kind: ChartKind,
  term: TermDisplay,
  /** 轉宮：以第幾宮當作第一宮（1 到 12） */
  firstHouse = 1,
  options: ModelOptions = {},
): ChartModel {
  const karakaOptions = options;
  const n = vargaOf(kind);
  const rows = vargaRows(chart, n, options.vargaMethods);
  const lagna = rows.find((r) => r.id === "lagna") ?? null;
  const moon = rows.find((r) => r.id === "moon")!;
  const baseRashi = kind === "moon" ? moon.position.rashi : (lagna?.position.rashi ?? moon.position.rashi);
  const refRashi = (baseRashi + firstHouse - 1) % 12;
  const karakas = charaKarakas(chart.grahas, karakaOptions);
  // Bhava 盤：星擺在它所在的那一宮對應的格子，度數仍是星座內的度數
  const bhavaCell = (longitude: number, fallback: number) =>
    kind === "bhava" && lagna && options.bhava ? (lagna.position.rashi + options.bhava.houseOf(longitude) - 1) % 12 : fallback;

  const items: ChartItem[] = rows.map((row) => {
    const { degree } = row.position;
    const signRashi = row.position.rashi;
    const natal = row.id === "lagna" ? chart.lagna! : chart.grahas.find((x) => x.id === row.id)!;
    const rashi = bhavaCell(natal.longitude, signRashi);
    if (row.id === "lagna") {
      return {
        key: "lagna",
        rashi,
        text: lagnaText(term),
        sub: chartDegree(degree),
        kind: "lagna",
        ariaLabel: `上升，${RASHI_ZH[signRashi]} ${chartDegree(degree)}`,
        selectable: false,
      };
    }
    const g = chart.grahas.find((x) => x.id === row.id)!;
    return {
      key: g.id,
      rashi,
      text: grahaText(g.id, term),
      sub: chartDegree(degree),
      sup: karakas[g.id],
      grahaId: g.id,
      retrograde: g.retrograde,
      kind: "graha",
      ariaLabel: `${GRAHA_ZH[g.id]}，${RASHI_ZH[signRashi]} ${chartDegree(degree)}${g.retrograde ? "，逆行" : ""}`,
    };
  });
  if (options.showOuter) {
    for (const o of chart.outer) {
      const position = vargaPositionOf(o.longitude, n, options.vargaMethods);
      items.push({
        key: o.id,
        rashi: bhavaCell(o.longitude, position.rashi),
        text: outerText(o.id, term),
        sub: chartDegree(position.degree),
        retrograde: o.retrograde,
        kind: "graha",
        ariaLabel: `${OUTER_ZH[o.id]}，${RASHI_ZH[position.rashi]} ${chartDegree(position.degree)}${o.retrograde ? "，逆行" : ""}`,
        selectable: false,
      });
    }
  }
  return { kind, refRashi, refIsMoonFallback: kind !== "moon" && lagna === null, items };
}

export const OUTER_ZH: Record<OuterPlanetId, string> = { uranus: "天王星", neptune: "海王星", pluto: "冥王星" };
export const OUTER_ABBR: Record<OuterPlanetId, string> = { uranus: "Ur", neptune: "Ne", pluto: "Pl" };
const OUTER_SYMBOL: Record<OuterPlanetId, string> = { uranus: "♅", neptune: "♆", pluto: "♇" };

/** 天海冥在盤上的寫法 */
export function outerText(id: OuterPlanetId, term: TermDisplay): string {
  return term === "glyph" ? OUTER_SYMBOL[id] : term === "zh" ? OUTER_ZH[id].slice(0, 2) : OUTER_ABBR[id];
}

export function buildTransitModel(
  transit: TransitFacts,
  refRashi: number,
  term: TermDisplay,
): { refRashi: number; items: ChartItem[] } {
  return {
    refRashi,
    items: transit.grahas.map((g) => ({
      key: `t-${g.id}`,
      rashi: g.rashi,
      text: grahaText(g.id, term),
      sub: chartDegree(g.degree),
      grahaId: g.id,
      retrograde: g.retrograde,
      kind: "transit" as const,
      ariaLabel: `過運${GRAHA_ZH[g.id]}，${RASHI_ZH[g.rashi]}${g.retrograde ? "，逆行" : ""}`,
      selectable: false,
    })),
  };
}

/** 雙盤外圈的標記：同一張命盤的另一張分盤，依分盤裡的星座放進外圈 */
export function buildVargaOuterItems(
  chart: ChartFacts,
  n: VargaNumber,
  term: TermDisplay,
  /** 輔助科技讀出來的外盤名稱；省略時是「外盤 D9」這種寫法 */
  name = `外盤 D${n} `,
  methods?: VargaMethodChoice | null,
): ChartItem[] {
  return vargaRows(chart, n, methods).map((row) => {
    const { rashi, degree } = row.position;
    if (row.id === "lagna") {
      return {
        key: "o-lagna",
        rashi,
        text: lagnaText(term),
        kind: "lagna" as const,
        ariaLabel: `${name}上升，${RASHI_ZH[rashi]} ${chartDegree(degree)}`,
        selectable: false,
      };
    }
    const g = chart.grahas.find((x) => x.id === row.id)!;
    return {
      key: `o-${g.id}`,
      rashi,
      text: grahaText(g.id, term),
      grahaId: g.id,
      retrograde: g.retrograde,
      kind: "transit" as const,
      ariaLabel: `${name}${GRAHA_ZH[g.id]}，${RASHI_ZH[rashi]} ${chartDegree(degree)}${g.retrograde ? "，逆行" : ""}`,
      selectable: false,
    };
  });
}

/** 單一張盤的標記：某一刻（或合盤）的上升與九曜，帶度數與指標星 */
export function buildMomentItems(
  facts: { lagna: MomentFacts["lagna"] | null; grahas: MomentFacts["grahas"] },
  term: TermDisplay,
  name: string,
  karakas: Partial<Record<string, string>> = {},
): ChartItem[] {
  const items: ChartItem[] = [];
  if (facts.lagna) {
    items.push({
      key: "lagna",
      rashi: facts.lagna.rashi,
      text: lagnaText(term),
      sub: chartDegree(facts.lagna.degree),
      kind: "lagna",
      ariaLabel: `${name}盤上升，${RASHI_ZH[facts.lagna.rashi]} ${chartDegree(facts.lagna.degree)}`,
      selectable: false,
    });
  }
  for (const g of facts.grahas) {
    items.push({
      key: g.id,
      rashi: g.rashi,
      text: grahaText(g.id, term),
      sub: chartDegree(g.degree),
      sup: karakas[g.id],
      grahaId: g.id,
      retrograde: g.retrograde,
      kind: "graha",
      ariaLabel: `${name}盤${GRAHA_ZH[g.id]}，${RASHI_ZH[g.rashi]} ${chartDegree(g.degree)}${g.retrograde ? "，逆行" : ""}`,
      selectable: false,
    });
  }
  return items;
}

/** 雙圈盤外圈的標記：某一刻的上升與九曜，依星座放進外圈 */
export function buildOuterItems(moment: MomentFacts, term: TermDisplay, name: string): ChartItem[] {
  return [
    {
      key: "o-lagna",
      rashi: moment.lagna.rashi,
      text: lagnaText(term),
      kind: "lagna" as const,
      ariaLabel: `${name}上升，${RASHI_ZH[moment.lagna.rashi]} ${chartDegree(moment.lagna.degree)}`,
      selectable: false,
    },
    ...moment.grahas.map((g) => ({
      key: `o-${g.id}`,
      rashi: g.rashi,
      text: grahaText(g.id, term),
      grahaId: g.id,
      retrograde: g.retrograde,
      kind: "transit" as const,
      ariaLabel: `${name}${GRAHA_ZH[g.id]}，${RASHI_ZH[g.rashi]} ${chartDegree(g.degree)}${g.retrograde ? "，逆行" : ""}`,
      selectable: false,
    })),
  ];
}

/** 這顆星的 Drishti 落在哪些星座（只計七曜；羅睺、計都各派說法不一，不計） */
export function drishtiTargets(g: GrahaPosition): number[] {
  return (DRISHTI_HOUSES[g.id] ?? []).map((n) => (g.rashi + n - 1) % 12);
}

/** 哪些星的 Drishti 落在指定星座 */
export function drishtiSources(grahas: GrahaPosition[], rashi: number): GrahaId[] {
  return grahas.filter((g) => drishtiTargets(g).includes(rashi)).map((g) => g.id);
}
