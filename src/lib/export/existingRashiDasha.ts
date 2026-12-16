// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：五種星座大運（Narayana、Sudasa、Lagna Kendradi、Drig、Chara）各一塊。
// 排法在 core/rashiDasha.ts；這裡列出判定依據、各星座的主星與年數，以及全部主運與它們的次運。
import { computeDasha, type RashiDashaBasis, type RashiDashaPeriod } from "@/core/dashaSystems";
import { RASHI_DASHA_NAMES, sreeLagna, type RashiDashaId, type RashiLordReason, type RashiSeedBasis } from "@/core/rashiDasha";
import { rashiDashaFieldsFor, validRashiDashaOptions, type RashiDashaOptions } from "@/core/rashiDashaOptions";
import { utcToLocal } from "@/core/time";
import type { ChartFacts } from "@/core/types";
import { degreeInRashi, rashiOf } from "@/core/zodiac";
import { formatDate, formatDegree } from "../format";
import { GRAHA_ZH, RASHI_ZH } from "../names";
import { block, row, type ExportBlock, type ExportContext } from "./types";

/** 五塊的順序、代號與對應的體系 */
export const RASHI_DASHA_BLOCKS: readonly { id: string; system: RashiDashaId }[] = [
  { id: "rashi-dasha-narayana", system: "narayana" },
  { id: "rashi-dasha-sudasa", system: "sudasa" },
  { id: "rashi-dasha-lagna-kendradi", system: "lagnaKendradi" },
  { id: "rashi-dasha-drig", system: "drig" },
  { id: "rashi-dasha-chara", system: "chara" },
];

/** 主運與次運兩層 */
const DEPTH = 2;
const NO_LAGNA = "這個體系從上升點起算，出生時間不明時無法計算。";

// 這兩張對照表與大運面板（src/app/chart/dasha-panel.tsx）顯示的說明相同；面板的表沒有匯出，這裡各留一份
const SEED_BASIS_TEXT: Record<RashiSeedBasis, string> = {
  strongerOfLagnaSeventh: "上升星座與第七宮裡較強的一個",
  sreeLagna: "Sree Lagna 所在的星座",
  strongestKendra: "Sree Lagna 的始宮裡最強的星座",
  ninthHouse: "第九宮",
  lagna: "上升星座",
  fourthFromLagna: "從上升星座依順逆方向數的第四個星座",
};
const LORD_REASON_TEXT: Record<RashiLordReason, string> = {
  single: "只有一顆主星",
  traditional: "設定為只用火星、土星",
  bothInSign: "兩顆主星都在這個星座",
  otherInSign: "另一顆主星就在這個星座",
  occupants: "同座的星較多",
  aspects: "木星、水星與所在星座主星的同座或相位較多",
  exalted: "擢升",
  modality: "所在星座的性質較強（變動 > 固定 > 啟動）",
  years: "算出來的年數較長",
  tied: "分不出強弱，用原本的主星",
};

const pad = (n: number): string => String(n).padStart(2, "0");

interface TimeText {
  includeBirth: boolean;
  birthUtc: number;
  tzId: string;
}

/** 勾了「包含出生資料」寫到秒，沒勾只寫日期：整數年的大運寫到秒，等於把出生時刻寫出來 */
function moment(utcMs: number, time: TimeText): string {
  if (!time.includeBirth) return formatDate(utcMs, time.tzId);
  const rounded = Math.round(utcMs / 1000) * 1000;
  const t = utcToLocal(rounded, time.tzId);
  return `${formatDate(rounded, time.tzId)} ${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)}`;
}

/** 出生時正在走的那一段從出生那一刻列起；沒勾「包含出生資料」時不寫出那個日期 */
function startText(start: number, time: TimeText): string {
  if (start > time.birthUtc) return moment(start, time);
  return time.includeBirth ? moment(time.birthUtc, time) : "出生時";
}

function optionLines(system: RashiDashaId, options: RashiDashaOptions): string[] {
  const chosen = rashiDashaFieldsFor(system, options).map((field) => {
    const choice = field.choices.find((c) => c.value === options[field.key]);
    return `${field.label}：${choice ? choice.label : String(options[field.key])}`;
  });
  return chosen.length > 0 ? [`採用的選項：${chosen.join("；")}`] : [];
}

function basisLines(system: RashiDashaId, basis: RashiDashaBasis, tied: readonly number[]): string[] {
  const direction = system === "drig" ? `第一組${basis.forward ? "順" : "逆"}行，三組的方向各自決定` : basis.forward ? "順行" : "逆行";
  const cycles = basis.cycles === 2 ? "排兩輪，第二輪每個星座的年數是 12 減第一輪的年數" : "只排一輪";
  const lines = [`起運星座：${RASHI_ZH[basis.seed]}（${SEED_BASIS_TEXT[basis.seedBasis]}）；${direction}；${cycles}。`];
  if (tied.length > 0) {
    const fallback = tied.map((rashi) => (rashi === 7 ? "火星" : "土星")).join("、");
    lines.push(`${tied.map((rashi) => RASHI_ZH[rashi]).join("、")}的兩顆主星依規則分不出強弱，這張表改用原本的主星（${fallback}）來排。`);
  }
  lines.push("各星座的主星與第一輪年數：", row(["星座", "主星", "年數", "主星怎麼定的"]));
  basis.years.forEach((years, rashi) => {
    lines.push(row([RASHI_ZH[rashi], GRAHA_ZH[basis.lords[rashi]], years, LORD_REASON_TEXT[basis.lordReasons[rashi]]]));
  });
  return lines;
}

/** Sudasa 才有：Sree Lagna 的位置，以及第一段主運在出生前就開始時，它完整的起點 */
function sudasaLines(chart: ChartFacts, first: RashiDashaPeriod | undefined, time: TimeText): string[] {
  const sl = sreeLagna(chart);
  if (sl === null) return [];
  const lines = [`Sree Lagna：${RASHI_ZH[rashiOf(sl)]} ${formatDegree(degreeInRashi(sl))}；它在星座裡走過的比例，就是第一段主運在出生時已經過去的比例。`];
  if (first && first.start < time.birthUtc) {
    lines.push(`第一段主運（${RASHI_ZH[first.lord]}）完整的起點在出生之前：${moment(first.start, time)}；下表從出生時列起。`);
  }
  return lines;
}

function periodLines(periods: readonly RashiDashaPeriod[], time: TimeText, now: number): string[] {
  const lines = ["主運與次運（次運把主運平均分成十二段；次運欄是「-」的那一列是整段主運）：", row(["主運", "次運", "開始", "結束", "現在"])];
  const mark = (p: RashiDashaPeriod) => (now >= p.start && now < p.end ? "←" : "");
  for (const major of periods) {
    if (major.end <= time.birthUtc) continue;
    lines.push(row([RASHI_ZH[major.lord], "-", startText(major.start, time), moment(major.end, time), mark(major)]));
    for (const sub of major.children) {
      if (sub.end <= time.birthUtc) continue;
      lines.push(row([RASHI_ZH[major.lord], RASHI_ZH[sub.lord], startText(sub.start, time), moment(sub.end, time), mark(sub)]));
    }
  }
  return lines;
}

function rashiDashaBlock(id: string, system: RashiDashaId, ctx: ExportContext): ExportBlock {
  const { chart, options, profile } = ctx;
  const title = `${RASHI_DASHA_NAMES[system]} 星座大運`;
  const yearDays = chart.meta.dashaYearDays;
  const result = computeDasha(chart, system, options.dashaStart, yearDays, DEPTH, options.rashiDasha);
  if (!result || result.lordKind !== "rashi" || !result.basis) return block(id, title, [NO_LAGNA]);
  const time: TimeText = { includeBirth: options.includeBirth, birthUtc: chart.meta.utc, tzId: profile.birth.tzId };
  const precision = options.includeBirth ? "時間寫到秒" : "只寫日期，出生時正在走的那一段從「出生時」列起";
  return block(id, title, [
    `本命 D1；一年以 ${yearDays} 天計；以出生地的時區顯示，${precision}。`,
    ...optionLines(system, validRashiDashaOptions(options.rashiDasha)),
    ...basisLines(system, result.basis, result.tiedCoLords ?? []),
    ...(system === "sudasa" ? sudasaLines(chart, result.periods[0], time) : []),
    ...periodLines(result.periods, time, options.now),
  ]);
}

/** 五種星座大運各一塊，順序固定 */
export function rashiDashaBlocks(ctx: ExportContext): ExportBlock[] {
  return RASHI_DASHA_BLOCKS.map(({ id, system }) => rashiDashaBlock(id, system, ctx));
}
