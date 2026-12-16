// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：KP 主宰表與主宰歸屬反查，本命 D1 與 D150（Nadiamsa）各一組，共四塊。
// 各層主星的切法在 core/jyotish/kp.ts；這裡只把命盤已經算好的位置與宮頭接過去，再排成文字。
import {
  KP_LEVELS,
  kpCuspRows,
  kpLords,
  kpPointRows,
  kpRulerLookup,
  kpSubTable,
  type KpCuspRow,
  type KpLevel,
  type KpLords,
  type KpOuterInput,
  type KpPointId,
  type KpPointRow,
  type KpSubject,
} from "@/core/jyotish/kp";
import { VIMSHOTTARI_ORDER } from "@/core/constants";
import type { ChartFacts, GrahaId } from "@/core/types";
import { rashiOf } from "@/core/zodiac";
import { OUTER_ZH, vargaPositionOf, type VargaMethodChoice } from "../chartItems";
import { formatDegree } from "../format";
import { GRAHA_ZH, RASHI_ZH } from "../names";
import { block, row, type ExportBlock } from "./types";

export interface KpExportTable {
  points: KpPointRow[];
  /** 十二個宮頭；出生時間不明或算不出來時為 null */
  cusps: KpCuspRow[] | null;
}

const NADIAMSA = 150;
/** 與 kp.ts 判定段落邊界時相同的容許值 */
const BOUNDARY_EPSILON = 1e-9;
const SUB_TABLE = kpSubTable();
/** 反查時九顆主星的順序：七曜依星期，接著 Rahu、Ketu */
const RULERS: readonly GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];
const LEVEL_NAME: Record<KpLevel, string> = {
  starLord: "星宿主",
  sub: "Sub",
  prati: "Prati",
  sookshma: "Sookshma",
  prana: "Prana",
  deha: "Deha",
};
const HEADER = ["對象", "黃經（度）", "星座", "度數", "KP 編號", "星座主", ...KP_LEVELS.map((level) => LEVEL_NAME[level])];

/** KP 通行的 1 到 249 編號：這個黃經落在 Sub 表的第幾段 */
export function kpNumber(longitude: number): number {
  const hit = SUB_TABLE.find((entry) => longitude + BOUNDARY_EPSILON < entry.end);
  return hit ? hit.number : SUB_TABLE.length;
}

const pointName = (id: KpPointId): string =>
  id === "asc" ? "上升" : id === "uranus" || id === "neptune" || id === "pluto" ? OUTER_ZH[id] : GRAHA_ZH[id];

const subjectName = (subject: KpSubject): string => (subject.kind === "point" ? pointName(subject.id) : `第 ${subject.house} 宮頭`);

function outerInput(chart: ChartFacts, project: (longitude: number) => number): KpOuterInput {
  const outer: KpOuterInput = {};
  for (const o of chart.outer) outer[o.id] = { longitude: project(o.longitude), retrograde: o.retrograde };
  return outer;
}

/** 本命 D1 的 KP 表：上升、九曜、三王星，宮頭用命盤裡已經算好的 Placidus 宮頭 */
export function natalKpTable(chart: ChartFacts): KpExportTable {
  const points = kpPointRows(chart, outerInput(chart, (longitude) => longitude));
  const placidus = chart.houseCusps.placidus;
  const cusps = chart.lagna && placidus && placidus.length === 12 ? kpCuspRows(placidus, 0) : null;
  return { points, cusps };
}

/**
 * D150 的 KP 表（由畫面歸納）：參考站的這一塊，是把每個點在 D150 盤裡的位置（分盤星座 × 30° ＋ 分盤內度數）
 * 當成黃經去查各層主星；宮頭是從 D150 的上升星座 0° 起，每 30° 一宮。三筆示範盤的黃經與各層主星都對得上。
 */
export function nadiamsaKpTable(chart: ChartFacts, methods?: VargaMethodChoice | null): KpExportTable {
  const project = (longitude: number) => vargaPositionOf(longitude, NADIAMSA, methods).longitude;
  const points = kpPointRows(chart, outerInput(chart, project)).map((point): KpPointRow => {
    const natal = point.id === "asc" ? chart.lagna : chart.grahas.find((g) => g.id === point.id);
    return natal ? { id: point.id, retrograde: point.retrograde, ...kpLords(project(natal.longitude)) } : point;
  });
  if (!chart.lagna) return { points, cusps: null };
  const first = rashiOf(project(chart.lagna.longitude));
  const cusps = Array.from({ length: 12 }, (_, i): KpCuspRow => ({ house: i + 1, ...kpLords(((first + i) % 12) * 30) }));
  return { points, cusps };
}

function lordCells(lords: KpLords): (string | number)[] {
  return [
    lords.longitude.toFixed(8),
    RASHI_ZH[lords.rashi],
    formatDegree(lords.degree),
    kpNumber(lords.longitude),
    GRAHA_ZH[lords.signLord],
    ...KP_LEVELS.map((level) => GRAHA_ZH[lords[level]]),
  ];
}

function lordsBlock(id: string, title: string, intro: readonly string[], table: KpExportTable): ExportBlock {
  const lines = [
    ...intro,
    `各層主星依 Vimshottari 的年數比例逐層細分：星宿主 → Sub → Prati → Sookshma → Prana → Deha；主星的順序是${VIMSHOTTARI_ORDER.map((g) => GRAHA_ZH[g]).join("、")}。KP 編號是 1 到 249 的 Sub 序號。`,
    row(HEADER),
  ];
  for (const point of table.points) lines.push(row([`${pointName(point.id)}${point.retrograde ? "（逆行）" : ""}`, ...lordCells(point)]));
  if (table.cusps) for (const cusp of table.cusps) lines.push(row([`第 ${cusp.house} 宮頭`, ...lordCells(cusp)]));
  else lines.push("沒有宮頭：出生時間不明，或這個緯度算不出宮頭。");
  return block(id, title, lines);
}

function reverseBlock(id: string, title: string, intro: readonly string[], table: KpExportTable): ExportBlock {
  const lines = [...intro, "每顆主星在每一層管到哪些星體與宮頭；那一層沒有管到任何對象時不列。", row(["主星", "層", "歸它管的星體與宮頭"])];
  for (const ruler of RULERS) {
    const lookup = kpRulerLookup(ruler, table.points, table.cusps ?? []);
    for (const level of KP_LEVELS) {
      if (lookup[level].length === 0) continue;
      lines.push(row([GRAHA_ZH[ruler], LEVEL_NAME[level], lookup[level].map(subjectName).join("、")]));
    }
  }
  return block(id, title, lines);
}

/** KP 的四塊：本命主宰表、本命反查、D150 主宰表、D150 反查 */
export function kpBlocks(chart: ChartFacts, methods?: VargaMethodChoice | null): ExportBlock[] {
  const natal = natalKpTable(chart);
  const nadiamsa = nadiamsaKpTable(chart, methods);
  const natalIntro = ["本命 D1 的位置；宮頭使用 Placidus 分宮制。"];
  const nadiamsaIntro = [
    "D150（Nadiamsa）盤的位置：每個點先換成 D150 盤裡的星座與度數，再把「星座 × 30° ＋ 度數」當成黃經來查。",
    "宮頭從 D150 的上升星座 0° 起，每 30° 一宮。",
  ];
  return [
    lordsBlock("kp-lords", "KP 主宰表", natalIntro, natal),
    reverseBlock("kp-reverse", "KP 主宰歸屬反查", natalIntro, natal),
    lordsBlock("kp-lords-d150", "KP 主宰表（D150）", nadiamsaIntro, nadiamsa),
    reverseBlock("kp-reverse-d150", "KP 主宰歸屬反查（D150）", nadiamsaIntro, nadiamsa),
  ];
}
