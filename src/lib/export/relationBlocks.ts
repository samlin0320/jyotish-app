// SPDX-License-Identifier: AGPL-3.0-only
// 匯出的「相位、關係與衍生點」八塊：Rasi Drishti、Argala、Nava Tara、敵友關係拆解、特殊宿、
// Bhrigu Bindu／Sphuta／Yogi、星宿相位、Graha／Chandra／Surya Arudha。
// 這裡只負責把計算結果排成文字；規則與出處寫在各個計算檔的檔頭。
import { GRAHAS } from "@/core/constants";
import { computeArudhas } from "@/core/jyotish/arudha";
import { yogiGrahas } from "@/core/jyotish/derivedPoints";
import { friendshipOf, type CompoundRelation, type NaturalRelation } from "@/core/jyotish/friendship";
import { computeGrahaArudhas, type OwnRashiReason } from "@/core/jyotish/grahaArudha";
import {
  computeArgala,
  computeRashiDrishti,
  type ArgalaItem,
  type ArgalaVerdict,
  type GrahaRashis,
} from "@/core/jyotish/jaiminiAspects";
import type { SpecialKey, SpecialPoint } from "@/core/jyotish/specialPoints";
import {
  computeNakshatraDrishti,
  specialNakshatras,
  taraGroups,
  taraPlacement,
  type NakshatraBody,
} from "@/core/jyotish/tara";
import type { ChartFacts, GrahaId } from "@/core/types";
import { degreeInRashi, rashiOf } from "@/core/zodiac";
import { formatDegree } from "../format";
import { GRAHA_ZH, NAKSHATRA_SANSKRIT, RASHI_ZH } from "../names";
import { block, bodyName, row, type ExportBlock, type ExportBlockBuilder, type ExportContext } from "./types";

const NONE = "-";
/** Tithi 1 到 15 是白分，16 到 30 是黑分 */
const WAXING_TITHIS = 15;
const MODALITY_ZH = ["活動", "固定", "變動"];
const NATURAL_ZH: Record<NaturalRelation, string> = { friend: "友", neutral: "中立", enemy: "敵" };
const COMPOUND_ZH: Record<CompoundRelation, string> = { great_friend: "大友", friend: "友", neutral: "中立", enemy: "敵", great_enemy: "大敵" };
const VERDICT_ZH: Record<Exclude<ArgalaVerdict, "vipareeta">, string> = {
  none: "沒有 Argala",
  unobstructed: "沒有阻擋",
  argala: "Argala 的星較多",
  obstruction: "Virodhargala 的星較多",
  equal: "星數相同，需比較強弱",
};
const REASON_ZH: Record<OwnRashiReason, string> = {
  single: "只有一個自己的星座",
  occupants: "座內的星較多",
  influences: "木星、水星、主星在座內或以 Rasi Drishti 照到它的較多",
  exalted: "座內有旺位的星",
  lordParity: "主星所在星座的奇偶與它不同",
};

const grahaList = (ids: readonly GrahaId[]): string => (ids.length > 0 ? ids.map((id) => GRAHA_ZH[id]).join("、") : NONE);
const rashiList = (rashis: readonly number[]): string => rashis.map((r) => RASHI_ZH[r]).join("、");
/** 星座：序數加名稱，例如「4 巨蟹座」 */
const rashiCell = (rashi: number): string => `${rashi + 1} ${RASHI_ZH[rashi]}`;
/** 星宿：序數加名稱，例如「20 Purva Ashadha」 */
const nakshatraCell = (index: number): string => `${index + 1} ${NAKSHATRA_SANSKRIT[index]}`;
const numberList = (values: readonly number[]): string => values.join("、");
const yesNo = (value: boolean): string => (value ? "是" : "否");
const nakshatraBodyName = (body: NakshatraBody): string => (body === "lagna" ? "上升" : GRAHA_ZH[body]);

/** 九曜所在的星座；命盤資料不完整時為 null */
function grahaRashisOf(chart: ChartFacts): GrahaRashis | null {
  const entries = GRAHAS.map((id) => [id, chart.grahas.find((g) => g.id === id)?.rashi] as const);
  if (entries.some(([, rashi]) => rashi === undefined)) return null;
  return Object.fromEntries(entries) as Record<GrahaId, number>;
}

/** 上升（有的話）與九曜所在的星宿 */
function nakshatrasOf(chart: ChartFacts): { body: NakshatraBody; nakshatra: number }[] {
  const grahas = chart.grahas.map((g) => ({ body: g.id as NakshatraBody, nakshatra: g.nakshatra.index }));
  return chart.lagna ? [...grahas, { body: "lagna", nakshatra: chart.lagna.nakshatra.index }] : grahas;
}

/** 參照星宿的說明；出生時間不明時沒有上升 */
const referenceNote = (hasLagna: boolean): string =>
  hasLagna ? "以月亮的星宿為準；上升的星宿用同一套數法，並列供參考。" : "以月亮的星宿為準（出生時間不明，沒有上升起算的那一欄）。";

const missing = (id: string, title: string): ExportBlock => block(id, title, ["命盤缺少九曜的位置，這一塊無法計算。"]);

function rashiDrishtiBlock(chart: ChartFacts): ExportBlock {
  const title = "Rasi Drishti 星座相位";
  const positions = grahaRashisOf(chart);
  if (!positions) return missing("rasi-drishti", title);
  const lines = [
    "本命 D1。Jaimini 的星座相位（不是行星相位）：活動星座照固定星座（緊鄰的下一座除外），固定星座照活動星座（緊鄰的上一座除外），變動星座互照；座內的星跟著星座一起照。",
    row(["星座", "性質", "座內的星", "照到的星座", "照到的星"]),
  ];
  for (const item of computeRashiDrishti(positions)) {
    lines.push(row([RASHI_ZH[item.rashi], MODALITY_ZH[item.modality], grahaList(item.occupants), rashiList(item.targets), grahaList(item.aspected)]));
  }
  return block("rasi-drishti", title, lines);
}

const argalaCells = (item: ArgalaItem): string[] => [
  `第 ${item.argalaPlace}（${RASHI_ZH[item.argalaRashi]}）`,
  grahaList(item.argalaGrahas),
  `第 ${item.obstructionPlace}（${RASHI_ZH[item.obstructionRashi]}）`,
  grahaList(item.obstructionGrahas),
  item.verdict === "vipareeta" ? `第 3 座有三顆以上的凶星，形成 Vipareeta Argala（${grahaList(item.vipareetaGrahas)}）` : VERDICT_ZH[item.verdict],
];

function argalaBlock(chart: ChartFacts): ExportBlock {
  const title = "Argala／Virodhargala";
  const positions = grahaRashisOf(chart);
  if (!positions) return missing("argala", title);
  const lines = [
    "本命 D1，以整個星座計數，九曜都算。每個參考星座列四組：第 2 對第 12、第 4 對第 10、第 11 對第 3，以及次要的第 5 對第 9；前者形成 Argala，後者是阻擋它的 Virodhargala。參考星座裡有 Ketu 時逆數。",
    "只比較兩邊的星數：星數相同時要另外比較強弱，星數較少也不代表一定被擋下。第 3 座有三顆以上的凶星時是 Vipareeta Argala，不算阻擋；凶星指太陽、火星、土星、Rahu、Ketu、黑分的月亮，以及同座凶星比吉星多的水星。",
    row(["參考星座", "數法", "Argala 位置", "Argala 的星", "Virodhargala 位置", "Virodhargala 的星", "比較"]),
  ];
  for (const ref of computeArgala(positions, chart.panchang.tithi > WAXING_TITHIS)) {
    for (const item of ref.items) lines.push(row([RASHI_ZH[ref.rashi], ref.reversed ? "逆數（有 Ketu）" : "順數", ...argalaCells(item)]));
  }
  return block("argala", title, lines);
}

function navaTaraBlock(chart: ChartFacts): ExportBlock {
  const title = "Nava Tara 九組宿";
  const moon = chart.grahas.find((g) => g.id === "moon");
  if (!moon) return missing("nava-tara", title);
  const moonRef = moon.nakshatra.index;
  const lagnaRef = chart.lagna?.nakshatra.index ?? null;
  const withLagna = <T,>(cells: T[], extra: (ref: number) => T[]): T[] => (lagnaRef === null ? cells : [...cells, ...extra(lagnaRef)]);
  const lines = [
    `本命 D1。從參照星宿起算（參照星宿本身是第 1），27 宿循環，每九宿一輪分成九類。${referenceNote(lagnaRef !== null)}星宿以 1 到 27 的序數表示（1 = Ashwini）。`,
    row(withLagna(["Tara", "月亮起算的三宿"], () => ["上升起算的三宿"])),
  ];
  const lagnaGroups = lagnaRef === null ? [] : taraGroups(lagnaRef);
  const oneBased = (nakshatras: readonly number[]) => numberList(nakshatras.map((n) => n + 1));
  taraGroups(moonRef).forEach((group, i) => {
    lines.push(row(withLagna([group.tara, oneBased(group.nakshatras)], () => [oneBased(lagnaGroups[i].nakshatras)])));
  });
  lines.push(row(withLagna(["星體", "所在星宿", "月亮起算", "Tara"], () => ["上升起算", "Tara"])));
  for (const { body, nakshatra } of nakshatrasOf(chart)) {
    const fromMoon = taraPlacement(moonRef, nakshatra);
    const cells: (string | number)[] = [bodyName(body), nakshatraCell(nakshatra), fromMoon.count, fromMoon.tara];
    lines.push(
      row(
        withLagna(cells, (ref) => {
          const fromLagna = taraPlacement(ref, nakshatra);
          return [fromLagna.count, fromLagna.tara];
        }),
      ),
    );
  }
  return block("nava-tara", title, lines);
}

function friendshipDetailBlock(chart: ChartFacts): ExportBlock {
  const title = "七曜敵友關係拆解";
  if (!grahaRashisOf(chart)) return missing("friendship-detail", title);
  const lines = [
    "本命 D1。每一列是「主星怎麼看對象」。位置是對象所在的星座從主星所在的星座起算的序數（含本座為第 1）：第 2、3、4、10、11、12 是暫時友，其餘是暫時敵。自然關係加上暫時關係，得到五級的合成關係。",
    row(["主星", "對象", "位置", "自然", "暫時", "合成"]),
  ];
  for (const cells of friendshipOf(chart).rows) {
    for (const cell of cells) {
      if (!cell) continue;
      const temporal = cell.temporal === "friend" ? "友" : "敵";
      lines.push(row([GRAHA_ZH[cell.of], GRAHA_ZH[cell.toward], cell.place, NATURAL_ZH[cell.natural], temporal, COMPOUND_ZH[cell.compound]]));
    }
  }
  return block("friendship-detail", title, lines);
}

function specialNakshatraBlock(chart: ChartFacts): ExportBlock {
  const title = "特殊宿";
  const moon = chart.grahas.find((g) => g.id === "moon");
  if (!moon) return missing("special-nakshatra", title);
  const fromLagna = chart.lagna ? specialNakshatras(chart.lagna.nakshatra.index) : null;
  const lines = [
    `本命 D1。從參照星宿起算（含本宿為第 1），27 宿循環。${referenceNote(fromLagna !== null)}`,
    row(fromLagna ? ["名稱", "起算序數", "月亮起算落在", "上升起算落在"] : ["名稱", "起算序數", "月亮起算落在"]),
  ];
  specialNakshatras(moon.nakshatra.index).forEach((item, i) => {
    const cells: (string | number)[] = [item.name, item.count, nakshatraCell(item.nakshatra)];
    lines.push(row(fromLagna ? [...cells, nakshatraCell(fromLagna[i].nakshatra)] : cells));
  });
  return block("special-nakshatra", title, lines);
}

/** 這一塊列的點、名稱與算法，依序排列 */
const DERIVED_ROWS: readonly { key: SpecialKey; name: string; formula: string }[] = [
  { key: "bhriguBindu", name: "Bhrigu Bindu", formula: "Rahu 順著黃道到月亮的中點" },
  { key: "tithiSphuta", name: "Tithi Sphuta", formula: "月亮 − 太陽" },
  { key: "yogaSphuta", name: "Yoga Sphuta", formula: "月亮 + 太陽" },
  { key: "rahuTithiSphuta", name: "Rahu Tithi Sphuta", formula: "Rahu − 太陽" },
  { key: "beejaSphuta", name: "Beeja Sphuta", formula: "太陽 + 木星 + 金星" },
  { key: "kshetraSphuta", name: "Kshetra Sphuta", formula: "月亮 + 木星 + 火星" },
  { key: "pranaSphuta", name: "Prana Sphuta", formula: "上升 × 5 + Gulika" },
  { key: "dehaSphuta", name: "Deha Sphuta", formula: "月亮 × 8 + Gulika" },
  { key: "mrityuSphuta", name: "Mrityu Sphuta", formula: "Gulika × 7 + 太陽" },
  { key: "sookshmaTriSphuta", name: "Sookshma Tri Sphuta", formula: "Prana + Deha + Mrityu" },
  { key: "triSphuta", name: "Tri Sphuta", formula: "上升 + 月亮 + Gulika" },
  { key: "chatusSphuta", name: "Chatus Sphuta", formula: "Tri Sphuta + 太陽" },
  { key: "panchaSphuta", name: "Pancha Sphuta", formula: "Chatus Sphuta + Rahu" },
  { key: "yogi", name: "Yogi 點", formula: "太陽 + 月亮 + 93°20′" },
  { key: "avayogi", name: "Avayogi 點", formula: "Yogi 點 + 186°40′" },
];

function yogiLines(points: readonly SpecialPoint[]): string[] {
  const yogi = points.find((p) => p.key === "yogi");
  const avayogi = points.find((p) => p.key === "avayogi");
  if (!yogi || !avayogi) return [];
  const grahas = yogiGrahas(yogi.longitude, avayogi.longitude);
  return [
    `Yogi 星：${GRAHA_ZH[grahas.yogi]}（Yogi 點所在星宿的宿主）`,
    `Avayogi 星：${GRAHA_ZH[grahas.avayogi]}（Avayogi 點所在星宿的宿主）`,
    `Duplicate Yogi：${GRAHA_ZH[grahas.duplicateYogi]}（Yogi 點所在星座的主星）`,
  ];
}

function bhriguBinduBlock(ctx: ExportContext): ExportBlock {
  const title = "Bhrigu Bindu／Sphuta／Yogi";
  const points = ctx.options.special?.points?.points;
  if (!points) return block("bhrigu-bindu", title, ["這一塊要用到出生當天的日出與 Gulika；資料還沒有載入，或出生時間不明、當地當天沒有日出，所以沒有列出。"]);
  const lines = [
    "本命 D1。每一項都在算式算完之後才化成 0 到 360 度。式子裡的 Gulika 是目前設定代入的那一個（Gulika 或 Maandi，以及它取段落的起點、中點或終點）。",
    row(["名稱", "黃經（度）", "星座", "星座內度數", "算法"]),
  ];
  for (const def of DERIVED_ROWS) {
    const point = points.find((p) => p.key === def.key);
    if (!point) {
      lines.push(row([def.name, NONE, NONE, NONE, `${def.formula}（缺 Gulika，沒有計算）`]));
      continue;
    }
    lines.push(row([def.name, point.longitude.toFixed(6), RASHI_ZH[rashiOf(point.longitude)], formatDegree(degreeInRashi(point.longitude)), def.formula]));
  }
  return block("bhrigu-bindu", title, [...lines, ...yogiLines(points)]);
}

function nakshatraDrishtiBlock(chart: ChartFacts): ExportBlock {
  const title = "Nakshatra 星宿相位";
  const nakshatras = Object.fromEntries(nakshatrasOf(chart).map(({ body, nakshatra }) => [body, nakshatra])) as Partial<Record<NakshatraBody, number>>;
  const lines = [
    "本命 D1。七曜各自的星宿相位：從所在的星宿起算（含本宿為第 1），27 宿循環，照到固定序數的星宿（序數含 1 的星也照到自己所在的星宿）；Rahu、Ketu 不列。這和 Sarvatobhadra Chakra 的 Vedha、Latta 以及行星相位是不同的東西。星宿以 1 到 27 的序數表示。",
    row(["星體", "所在星宿", "起算序數", "照到的星宿", "落在那些星宿的星體"]),
  ];
  for (const item of computeNakshatraDrishti(nakshatras)) {
    const aspected = item.aspected.length > 0 ? item.aspected.map(nakshatraBodyName).join("、") : NONE;
    lines.push(row([bodyName(item.graha), nakshatraCell(item.nakshatra), numberList(item.counts), numberList(item.targets.map((n) => n + 1)), aspected]));
  }
  return block("nakshatra-drishti", title, lines);
}

/** 從某個參考星座起算的十二個 Arudha Pada（A1 到 A12） */
function padaLines(heading: string, referenceRashi: number, positions: GrahaRashis): string[] {
  const lines = [heading, row(["名稱", "來源星座", "主星", "主星所在", "距離", "落點", "套用例外", "結果"])];
  computeArudhas(referenceRashi, positions).forEach((item, i) => {
    lines.push(
      row([`A${i + 1}`, rashiCell(item.sourceRashi), GRAHA_ZH[item.lord], rashiCell(item.lordRashi), item.distance, rashiCell(item.reflected), yesNo(item.exception), rashiCell(item.rashi)]),
    );
  });
  return lines;
}

function grahaArudhaLines(positions: GrahaRashis): string[] {
  const lines = [
    "【Graha Arudha】從星體所在的星座數到它自己的星座，再從自己的星座數同樣的距離；有兩個自己的星座時取較強的那一個（Rahu 取水瓶座、Ketu 取天蠍座）。落點是星體所在的星座或它的第七座時，同樣改取落點起算的第十座。",
    row(["星體", "所在星座", "採用的自己的星座", "依據", "距離", "落點", "套用例外", "結果"]),
  ];
  for (const item of computeGrahaArudhas(positions)) {
    lines.push(
      row([bodyName(item.graha), rashiCell(item.grahaRashi), rashiCell(item.ownRashi), REASON_ZH[item.reason], item.distance, rashiCell(item.reflected), yesNo(item.exception), rashiCell(item.rashi)]),
    );
  }
  return lines;
}

function grahaArudhaBlock(chart: ChartFacts): ExportBlock {
  const title = "Graha／Chandra／Surya Arudha";
  const positions = grahaRashisOf(chart);
  if (!positions) return missing("graha-arudha", title);
  const lines = [
    "本命 D1。Arudha Pada：從來源星座數到它的主星所在的星座（含頭尾），再從主星所在的星座數同樣的距離；落點是來源星座或它的第七座時，改取落點起算的第十座。主星用七曜（天蠍座歸火星、水瓶座歸土星）。星座前面的數字是序數（1 = 牡羊座）。",
  ];
  if (chart.lagna) lines.push(...padaLines("【從上升起算】", chart.lagna.rashi, positions));
  lines.push(...padaLines("【從月亮起算：Chandra Arudha】", positions.moon, positions));
  lines.push(...padaLines("【從太陽起算：Surya Arudha】", positions.sun, positions));
  lines.push(...grahaArudhaLines(positions));
  return block("graha-arudha", title, lines);
}

/** D 組：相位、關係與衍生點的八塊，順序固定 */
export const relationBlocks: ExportBlockBuilder = (ctx) => [
  rashiDrishtiBlock(ctx.chart),
  argalaBlock(ctx.chart),
  navaTaraBlock(ctx.chart),
  friendshipDetailBlock(ctx.chart),
  specialNakshatraBlock(ctx.chart),
  bhriguBinduBlock(ctx),
  nakshatraDrishtiBlock(ctx.chart),
  grahaArudhaBlock(ctx.chart),
];
