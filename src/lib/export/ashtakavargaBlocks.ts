// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：Ashtakavarga 延伸的四塊（Prastara 明細、Kakshya、約減與 Pinda、Pinda 對應星宿／星座）。
// 數值都來自 core/jyotish 的 ashtakavarga 與 ashtakavargaDetail，這裡只負責排成文字。
import { SOURCES, ashtakavargaOf, type AshtakavargaResult, type AshtakavargaSource } from "@/core/jyotish/ashtakavarga";
import {
  GRAHA_GUNAKARA,
  KAKSHYA_LORDS,
  KAKSHYA_SPAN,
  RASHI_GUNAKARA,
  kakshyaOf,
  pindaMap,
  prastaraOf,
  reduceBav,
  type AshtakavargaReduction,
} from "@/core/jyotish/ashtakavargaDetail";
import type { ChartFacts } from "@/core/types";
import { formatDegree } from "../format";
import { GRAHA_ZH, NAKSHATRA_SANSKRIT, NAKSHATRA_ZH, RASHI_SHORT_ZH, RASHI_ZH } from "../names";
import { block, bodyName, row, type ExportBlock, type ExportBlockBuilder } from "./types";

type SevenId = Exclude<AshtakavargaSource, "lagna">;

const NO_LAGNA = "八分點需要上升點，出生時間不明時無法計算。";
const SEVEN_TARGETS = SOURCES.filter((s): s is SevenId => s !== "lagna");
const shortName = (id: AshtakavargaSource): string => (id === "lagna" ? "上升" : GRAHA_ZH[id]);
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

const BLOCKS = [
  { id: "prastara", title: "Prastara 貢獻明細" },
  { id: "kakshya", title: "Kakshya 八段" },
  { id: "av-reduction", title: "Ashtakavarga 約減與 Pinda" },
  { id: "pinda-map", title: "Pinda 對應宿／星座" },
] as const;

function prastaraLines(result: AshtakavargaResult): string[] {
  const lines = [
    "每張表是一個對象的 Prastarashtakavarga：一列是一個貢獻來源，1 表示它在那個星座給一點，0 表示不給；最後一列 BAV 是逐星座加總。",
    "採 Parashara 的貢獻表。SAV 是七曜 BAV 的逐星座總和，不含上升那一張。",
    row(["SAV", ...RASHI_SHORT_ZH, "合計"]),
    row(["七曜合計", ...result.sav, result.savTotal]),
  ];
  for (const bav of result.bav) {
    const table = prastaraOf(bav);
    lines.push(`【${bodyName(bav.target)} 的 Prastara】`, row(["貢獻來源", ...RASHI_SHORT_ZH, "合計"]));
    for (const source of table.rows) lines.push(row([bodyName(source.source), ...source.bindus, source.total]));
    lines.push(row(["BAV", ...table.points, bav.total]));
  }
  return lines;
}

function kakshyaLines(chart: ChartFacts, result: AshtakavargaResult): string[] {
  const lines = [
    `每個星座分成八段 Kakshya，每段 3°45′，主星從 0° 起依序是${KAKSHYA_LORDS.map(shortName).join("、")}。`,
    "「給點」是這一段的主星在該對象的 BAV 裡，有沒有在它所在的星座給點：1 是有，0 是沒有。",
    row(["對象", "星座", "度數", "第幾段", "這一段的範圍", "Kakshya 主星", "給點"]),
  ];
  for (const bav of result.bav) {
    const position = bav.target === "lagna" ? chart.lagna : chart.grahas.find((g) => g.id === bav.target);
    if (!position) continue;
    const kakshya = kakshyaOf(bav, position.rashi, position.degree);
    const range = `${formatDegree((kakshya.segment - 1) * KAKSHYA_SPAN)}–${formatDegree(kakshya.segment * KAKSHYA_SPAN)}`;
    lines.push(
      row([bodyName(bav.target), RASHI_ZH[kakshya.rashi], formatDegree(position.degree), kakshya.segment, range, bodyName(kakshya.lord), kakshya.bindu ? 1 : 0]),
    );
  }
  return lines;
}

function reductionLines(reductions: readonly AshtakavargaReduction[]): string[] {
  const lines = [
    "先做 Trikona Shodhana（同一組三方星座各減去三者中最小的值），再做 Ekadhipatya Shodhana（同一顆星主管的兩個星座成對約減；判斷星座有沒有星時只看七曜）。",
    `Rasi Gunakara（星座乘數）：${RASHI_SHORT_ZH.map((name, rashi) => `${name} ${RASHI_GUNAKARA[rashi]}`).join("、")}。`,
    `Graha Gunakara（行星乘數）：${SEVEN_TARGETS.map((id) => `${GRAHA_ZH[id]} ${GRAHA_GUNAKARA[id]}`).join("、")}。`,
    "Rasi Pinda 是約減後各星座的點數乘上星座乘數的總和；Graha Pinda 是七曜所在星座的約減後點數乘上該星乘數的總和；Sodhya Pinda 是兩者相加。",
    row(["對象", "階段", ...RASHI_SHORT_ZH, "合計"]),
  ];
  for (const r of reductions) {
    const name = bodyName(r.target);
    lines.push(
      row([name, "原始 BAV", ...r.raw, sum(r.raw)]),
      row([name, "Trikona Shodhana 後", ...r.trikona, sum(r.trikona)]),
      row([name, "Ekadhipatya Shodhana 後", ...r.ekadhipatya, sum(r.ekadhipatya)]),
    );
  }
  lines.push(row(["對象", "Rasi Pinda", "Graha Pinda", "Sodhya Pinda"]));
  for (const r of reductions) lines.push(row([bodyName(r.target), r.rashiPinda, r.grahaPinda, r.sodhyaPinda]));
  return lines;
}

const nakshatraLabel = (number: number): string => `${number} ${NAKSHATRA_SANSKRIT[number - 1]}（${NAKSHATRA_ZH[number - 1]}）`;

function pindaMapLines(result: AshtakavargaResult, reductions: readonly AshtakavargaReduction[]): string[] {
  const lines = [
    "依 P. V. R. Narasimha Rao 教材的算法：每一宮取「Sodhya Pinda × 該星座的原始 BAV」，乘積除以 27 的餘數對應星宿（從 Ashwini 起算）、除以 12 的餘數對應星座（從牡羊座起算）；餘數 0 分別算第 27 宿、第 12 座。",
    "宮位從該星本命所在的星座起算。「同組三宿」是與對應星宿相隔九宿的三個星宿。這裡只列對應關係，不判斷吉凶。",
    row(["星體", "宮位", "星座", "Sodhya Pinda", "BAV", "乘積", "對應星宿", "同組三宿", "對應星座"]),
  ];
  for (const id of SEVEN_TARGETS) {
    const reduction = reductions.find((r) => r.target === id);
    if (!reduction) continue;
    for (const item of pindaMap(reduction, result.positions[id])) {
      lines.push(
        row([
          bodyName(id),
          item.house,
          RASHI_ZH[item.rashi],
          reduction.sodhyaPinda,
          item.bindus,
          item.product,
          nakshatraLabel(item.nakshatra),
          item.trineNakshatras.join("、"),
          `${item.rashiNumber} ${RASHI_ZH[item.rashiNumber - 1]}`,
        ]),
      );
    }
  }
  return lines;
}

/** Ashtakavarga 延伸的四塊，依序：Prastara、Kakshya、約減與 Pinda、Pinda 對應星宿／星座 */
export const ashtakavargaDetailBlocks: ExportBlockBuilder = ({ chart }): ExportBlock[] => {
  const result = ashtakavargaOf(chart);
  if (!result) return BLOCKS.map(({ id, title }) => block(id, title, [NO_LAGNA]));
  const reductions = result.bav.map((bav) => reduceBav(bav, result.positions));
  const lines = [prastaraLines(result), kakshyaLines(chart, result), reductionLines(reductions), pindaMapLines(result, reductions)];
  return BLOCKS.map(({ id, title }, i) => block(id, title, lines[i]));
};
