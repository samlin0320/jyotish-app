// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：Bhava 盤。宮位照 Bhava 盤的設定（分宮制、基於哪張分盤、參考點）劃分，
// 每個點列出它的黃經落在哪一宮；靠近星座頭尾的點可能和整宮制差一宮。
// 劃宮在 core/bhava.ts 與 lib/chartOptions.ts，虛星與特殊點由呼叫端先算好（ExportOptions.special）。
import { houseOfLongitude, type BhavaHouse } from "@/core/bhava";
import { specialPointsInVarga, upagrahasInVarga } from "@/core/jyotish/specialChart";
import type { SpecialPoint } from "@/core/jyotish/specialPoints";
import type { ChartFacts, GrahaId } from "@/core/types";
import { isVargaNumber, type VargaNumber } from "@/core/varga";
import { degreeInRashi, nakshatraOf, norm360, rashiOf } from "@/core/zodiac";
import { OUTER_ZH, vargaPositionOf, type VargaMethodChoice } from "../chartItems";
import { bhavaView, type BhavaPrefs } from "../chartOptions";
import { formatDegree } from "../format";
import { GRAHA_ZH, NAKSHATRA_SANSKRIT, NAKSHATRA_ZH, RASHI_ZH } from "../names";
import { BHAVA_ANCHOR_LABEL, BHAVA_REF_OPTIONS, BHAVA_SYSTEM_LABEL } from "../settingsOptions";
import { UPAGRAHA_NAME, specialPointName } from "./pointSections";
import { block, bodyName, row, type ExportBlock, type ExportSpecial } from "./types";

const ID = "bhava";
const TITLE = "Bhava 盤";
const POINT_HEADER = ["名稱", "星座", "度數", "Bhava 宮位", "星宿", "Pada", "宿主"];

interface Frame {
  houses: BhavaHouse[];
  /** 基於第幾分盤 */
  varga: VargaNumber;
  methodId: string | undefined;
  /** 本命黃經換成這張 Bhava 盤用的黃經（基於分盤時是分盤裡的位置） */
  project(longitude: number): number;
}

function frameOf(chart: ChartFacts, prefs: BhavaPrefs): Frame | null {
  const view = bhavaView(chart, prefs);
  if (!view) return null;
  const varga: VargaNumber = isVargaNumber(prefs.bhavaVarga) ? prefs.bhavaVarga : 1;
  const methods: VargaMethodChoice = prefs.vargaMethods;
  const project = (longitude: number) => (varga === 1 ? norm360(longitude) : vargaPositionOf(longitude, varga, methods).longitude);
  return { houses: view.houses, varga, methodId: methods[String(varga)], project };
}

/** 一個（已經換到這張盤的）黃經：星座、度數、Bhava 宮位、星宿、Pada、宿主 */
function placeCells(frame: Frame, longitude: number): (string | number)[] {
  const nakshatra = nakshatraOf(longitude);
  return [
    RASHI_ZH[rashiOf(longitude)],
    formatDegree(degreeInRashi(longitude)),
    houseOfLongitude(frame.houses, longitude),
    `${NAKSHATRA_SANSKRIT[nakshatra.index]}（${NAKSHATRA_ZH[nakshatra.index]}）`,
    nakshatra.pada,
    GRAHA_ZH[nakshatra.lord],
  ];
}

function settingLines(prefs: BhavaPrefs, frame: Frame): string[] {
  const reference = BHAVA_REF_OPTIONS.find(([id]) => id === prefs.bhavaRef)?.[1] ?? "上升點";
  return [
    `分宮制：${BHAVA_SYSTEM_LABEL[prefs.bhavaSystem]}；基於 D${frame.varga}；參考點：${reference}；${BHAVA_ANCHOR_LABEL[prefs.bhavaAnchor]}。`,
    "「Bhava 宮位」看的是黃經落在哪一宮的範圍裡，不是整宮制的宮位；星座、度數與星宿是這張盤所基於的分盤裡的位置。",
  ];
}

function houseLines(frame: Frame): string[] {
  const at = (longitude: number) => `${RASHI_ZH[rashiOf(longitude)]} ${formatDegree(degreeInRashi(longitude))}`;
  const lines = ["十二宮的範圍：", row(["宮位", "起點", "中點", "終點"])];
  for (const h of frame.houses) lines.push(row([h.house, at(h.start), at(h.middle), at(h.end)]));
  return lines;
}

/** 順逆：羅睺、計都本站不標順逆（平均交點恆逆行，真實交點偶爾順行），寫「-」 */
const direction = (id: GrahaId, retrograde: boolean): string => (id === "rahu" || id === "ketu" ? "-" : retrograde ? "逆" : "順");

function bodyLines(chart: ChartFacts, frame: Frame): string[] {
  const lines = ["星體：", row(["星體", "星座", "度數", "Bhava 宮位", "星宿", "Pada", "宿主", "順逆"])];
  if (chart.lagna) lines.push(row([bodyName("lagna"), ...placeCells(frame, frame.project(chart.lagna.longitude)), "-"]));
  for (const g of chart.grahas) lines.push(row([bodyName(g.id), ...placeCells(frame, frame.project(g.longitude)), direction(g.id, g.retrograde)]));
  for (const o of chart.outer) lines.push(row([OUTER_ZH[o.id], ...placeCells(frame, frame.project(o.longitude)), o.retrograde ? "逆" : "順"]));
  return lines;
}

function pointTable(title: string, frame: Frame, points: readonly SpecialPoint[]): string[] {
  if (points.length === 0) return [];
  return [title, row(POINT_HEADER), ...points.map((p) => row([specialPointName(p.key), ...placeCells(frame, p.longitude)]))];
}

function specialLines(chart: ChartFacts, frame: Frame, special: ExportSpecial | null | undefined): string[] {
  if (!special) return ["虛星與特殊點要先算出當天的日出日落；目前沒有這份資料，所以這一塊只列星體。"];
  const lagna = chart.lagna ? chart.lagna.longitude : null;
  const upagrahas = upagrahasInVarga(special.upagrahas.items, lagna, frame.varga, frame.methodId).items;
  const lines = ["虛星 (Upagraha)：", row(POINT_HEADER)];
  for (const item of upagrahas) lines.push(row([UPAGRAHA_NAME[item.key], ...placeCells(frame, item.longitude)]));
  if (!special.points || lagna === null) return [...lines, "特殊上升點、Varnada 與組合點需要日出時刻，這張盤算不出來。"];
  const points = specialPointsInVarga(special.points.points, lagna, frame.varga, frame.methodId, special.varnadaBasis).points;
  const derived = points.filter((p) => p.group === "derived" && p.key !== "bhriguBindu");
  return [
    ...lines,
    ...pointTable("特殊上升點與其他衍生點：", frame, [...points.filter((p) => p.group === "lagna"), ...points.filter((p) => p.key === "v1"), ...derived]),
    ...pointTable("各宮的 Varnada（V1 是 Varnada Lagna，V2 到 V12 由第 2 到第 12 宮推出）：", frame, points.filter((p) => p.group === "varnada")),
    ...pointTable("組合點（Sphuta）：", frame, [...points.filter((p) => p.key === "bhriguBindu"), ...points.filter((p) => p.group === "sphuta")]),
  ];
}

/** Bhava 盤一塊。prefs 是 Bhava 盤的設定（分宮制、基於的分盤、參考點等） */
export function bhavaBlock(chart: ChartFacts, prefs: BhavaPrefs, special: ExportSpecial | null | undefined): ExportBlock {
  const frame = frameOf(chart, prefs);
  if (!frame) return block(ID, TITLE, ["Bhava 盤以上升點劃分宮位，出生時間不明時無法排出。"]);
  return block(ID, TITLE, [...settingLines(prefs, frame), ...houseLines(frame), ...bodyLines(chart, frame), ...specialLines(chart, frame, special)]);
}
