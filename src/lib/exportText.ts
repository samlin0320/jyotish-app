// SPDX-License-Identifier: AGPL-3.0-only
// 命盤資料的純文字匯出：把一張盤拆成一塊一塊的文字，使用者勾選要哪幾塊再複製或列印。
// 文字是給人或語言模型讀的資料表，不含任何解讀；全部在裝置上產生。
import { computeArudhas } from "@/core/jyotish/arudha";
import { SOURCES, computeAshtakavarga, type AshtakavargaSource } from "@/core/jyotish/ashtakavarga";
import { SEVEN_IDS, computeFriendship, type CompoundRelation, type NaturalRelation } from "@/core/jyotish/friendship";
import { computeDasha, dashaSystemInfo } from "@/core/dashaSystems";
import { NADIAMSA_NAMINGS, isNadiamsaNaming, nadiamsaRows } from "@/core/nadiamsaNames";
import { placePoint } from "@/core/jyotish/specialChart";
import type { ChartFacts, GrahaId, OuterPlanetId } from "@/core/types";
import { VARGA_INFO, VARGA_NUMBERS, type VargaNumber } from "@/core/varga";
import { vargaMethodsOf } from "@/core/vargaMethods";
import { houseFrom } from "@/core/zodiac";
import { OUTER_ABBR, OUTER_ZH, charaKarakas, vargaPositionOf, vargaRows, type KarakaOptions, type VargaMethodChoice } from "./chartItems";
import { DASHA_START_LABEL, dashaLordName } from "./dashaView";
import { ashtakavargaDetailBlocks } from "./export/ashtakavargaBlocks";
import { avasthaBlocks } from "./export/avasthaBlocks";
import { existingCalcBlocks } from "./export/existingBlocks";
import { pointSections } from "./export/pointSections";
import { relationBlocks } from "./export/relationBlocks";
import { strengthBlocks } from "./export/strengthBlocks";
import { formatDate, formatDegree, formatDms, formatOffset, formatTime } from "./format";
import {
  AYANAMSA_LABEL,
  DIGNITY_ZH,
  GRAHA_ZH,
  KARANA_SANSKRIT,
  NAKSHATRA_SANSKRIT,
  NAKSHATRA_ZH,
  NITYA_YOGA_SANSKRIT,
  RASHI_SHORT_ZH,
  RASHI_ZH,
  VARA_SANSKRIT,
  VARA_ZH,
  tithiLabel,
} from "./names";
import { block, bodyName, row, type ExportBlock, type ExportBlockBuilder, type ExportOptions } from "./export/types";
import type { Profile } from "./storage";
import { YOGA_TEXT, reasonText } from "./yogaText";

export type { ExportBlock, ExportContext, ExportOptions, ExportSpecial } from "./export/types";

/** 「僅技法」：敵友、Arudha、Yoga、指標星、Ashtakavarga、大運、Shadbala */
export const TECHNIQUE_EXPORT_BLOCKS: readonly string[] = ["friendship", "arudha", "yogas", "karakas", "ashtakavarga", "dasha", "shadbala"];

/** 「常用」：基本資料、本命盤、Navamsa、Dashamsa，加上「僅技法」那七塊 */
export const COMMON_EXPORT_BLOCKS: readonly string[] = ["intro", "varga-1", "varga-9", "varga-10", ...TECHNIQUE_EXPORT_BLOCKS];

/** 一開始就勾選的幾塊 */
export const DEFAULT_EXPORT_BLOCKS: readonly string[] = COMMON_EXPORT_BLOCKS;

/** 「全部分盤」：基本資料、各分盤、月亮盤與 Bhava 盤 */
export const isChartExportBlock = (id: string): boolean => id === "intro" || id === "moon" || id === "bhava" || /^varga-\d+$/.test(id);

/** 區塊的固定順序；沒列在這裡的排在最後 */
const EXPORT_ORDER: readonly string[] = [
  "intro",
  ...VARGA_NUMBERS.map((n) => `varga-${n}`),
  "moon",
  "bhava",
  "friendship",
  "arudha",
  "yogas",
  "karakas",
  "ashtakavarga",
  "dasha",
  "shadbala",
  "prastara",
  "kakshya",
  "av-reduction",
  "baladi",
  "kp-lords",
  "kp-reverse",
  "kp-lords-d150",
  "kp-reverse-d150",
  "nadiamsa",
  "rasi-drishti",
  "argala",
  "nava-tara",
  "friendship-detail",
  "jagradadi",
  "sayanadi",
  "special-nakshatra",
  "rashi-dasha-narayana",
  "rashi-dasha-sudasa",
  "rashi-dasha-lagna-kendradi",
  "rashi-dasha-drig",
  "rashi-dasha-chara",
  "precise",
  "varga-summary",
  "yoga-rules",
  "yoga-catalog",
  "pushkara",
  "varga-deities",
  "navamsa-64",
  "pachakadi",
  "bhrigu-bindu",
  "nakshatra-drishti",
  "graha-arudha",
  "vaiseshikamsa",
  "mood-avastha",
  "combustion-war",
  "marana-karaka",
  "pinda-map",
  "bhava-bala",
  "ishta-kashta",
  "drishti-strength",
  "vimsopaka",
  "amsa-bala",
  "varga-karakas",
];

/** 各組延伸區塊的產生函式 */
const EXTRA_BUILDERS: readonly ExportBlockBuilder[] = [existingCalcBlocks, ashtakavargaDetailBlocks, avasthaBlocks, relationBlocks, strengthBlocks];

const SOURCE_NAME: Record<AshtakavargaSource, string> = {
  sun: "太陽",
  moon: "月亮",
  mars: "火星",
  mercury: "水星",
  jupiter: "木星",
  venus: "金星",
  saturn: "土星",
  lagna: "上升",
};
const NATURAL_ZH: Record<NaturalRelation, string> = { friend: "友", neutral: "中立", enemy: "敵" };
const COMPOUND_ZH: Record<CompoundRelation, string> = { great_friend: "大友", friend: "友", neutral: "中立", enemy: "敵", great_enemy: "大敵" };


function introBlock(profile: Profile, chart: ChartFacts, options: ExportOptions): ExportBlock {
  const { meta } = chart;
  const lines = [`命盤：${profile.label}`];
  if (options.includeBirth) {
    const [date, time] = profile.birth.localDateTime.split("T");
    const when = profile.birth.timePrecision === "unknown" ? `${date}（時間不明）` : `${date} ${time.slice(0, 5)}`;
    lines.push(`出生：${when}（${profile.birth.tzId}，${formatOffset(meta.utcOffsetMinutes)}）`);
    if (profile.placeName) lines.push(`地點：${profile.placeName}`);
    lines.push(`經緯度：北緯 ${profile.birth.latitude.toFixed(4)}，東經 ${profile.birth.longitude.toFixed(4)}（南緯、西經為負）`);
  } else {
    lines.push("出生資料：匯出時選擇不包含");
  }
  lines.push(
    `黃道：${meta.zodiac === "tropical" ? "回歸黃道" : "恆星黃道"}`,
    // 歲差的數值每年約變 50 角秒，寫出來等於透露出生日期，所以只在勾選時才寫
    `歲差：${AYANAMSA_LABEL[meta.ayanamsa]}${options.includeBirth ? ` ${formatDms(meta.ayanamsa === "custom" ? meta.ayanamsaValue : meta.ayanamsaApplied)}` : ""}`,
    `交點：${meta.node === "true" ? "真實交點" : "平均交點"}　行星位置：${meta.positions === "true" ? "真實位置" : "表面位置"}`,
    "宮位：整宮制（上升所在的星座是第一宮）",
    "格式：各表以「|」分欄；度數是星座內的度與分；宮位從該盤的上升星座起算。",
    ...panchangLines(chart, profile.birth.tzId, options),
  );
  if (!options.special) lines.push("虛星與特殊點：這次沒有算出（要先取得出生當天的日出時刻），各分盤略過這兩段。");
  return block("intro", "基本資料與計算設定", lines);
}

const JULIAN_DAY_OF_UNIX_EPOCH = 2440587.5;
const MS_PER_DAY = 86_400_000;

/** 出生當下的五項曆法要素；日出日落的時刻等於透露出生日期，只在勾選時才寫 */
function panchangLines(chart: ChartFacts, tzId: string, options: ExportOptions): string[] {
  const p = chart.panchang;
  const tithi = tithiLabel(p.tithi);
  const lines = [
    `Panchang：Vara ${VARA_SANSKRIT[p.vara]}（${VARA_ZH[p.vara]}）；Tithi ${tithi.sanskrit}（${tithi.zh}）；Nakshatra ${NAKSHATRA_SANSKRIT[p.nakshatra]}（${NAKSHATRA_ZH[p.nakshatra]}）；Nitya Yoga ${NITYA_YOGA_SANSKRIT[p.yoga]}；Karana ${KARANA_SANSKRIT[p.karana]}`,
  ];
  if (!options.includeBirth) return lines;
  // 有虛星用的那一組日出日落時就寫它：定義跟著設定走，各分盤的虛星與特殊點也是用這一組算的
  const day = options.special?.upagrahas.sunrise;
  if (day) {
    const at = (julianDay: number) => formatTime((julianDay - JULIAN_DAY_OF_UNIX_EPOCH) * MS_PER_DAY, tzId);
    const basis = `${day.mode === "center" ? "太陽中心" : "太陽上緣"}、${day.refraction ? "計入" : "不計"}大氣折射`;
    lines.push(`日出：${at(day.context.sunrise)}　日落：${at(day.context.sunset)}（${basis}；出生時刻之前最近的一次日出）`);
  } else if (p.sunrise !== null) {
    lines.push(`日出：${formatTime(p.sunrise, tzId)}　日落：${p.sunset === null ? "—" : formatTime(p.sunset, tzId)}`);
  }
  return lines;
}

const outerName = (id: OuterPlanetId): string => `${OUTER_ZH[id]} (${OUTER_ABBR[id]})`;

function vargaBlock(chart: ChartFacts, n: VargaNumber, options: ExportOptions): ExportBlock {
  const methods = options.vargaMethods;
  const info = VARGA_INFO[n];
  const title = n === 1 ? "分盤 D1 (Rasi)" : `分盤 D${n} (${info.name})`;
  const lines: string[] = [];
  const list = vargaMethodsOf(n);
  const chosen = list.find((m) => m.id === methods?.[String(n)]);
  if (chosen && chosen !== list[0]) lines.push(`排法：${chosen.label}`);
  if (n === 1) {
    lines.push(row(["星體", "星座", "度數", "宮位", "順逆", "星宿", "Pada", "狀態"]));
    if (chart.lagna) {
      const nak = chart.lagna.nakshatra;
      lines.push(row(["上升 (As)", RASHI_ZH[chart.lagna.rashi], formatDegree(chart.lagna.degree), 1, "-", NAKSHATRA_SANSKRIT[nak.index], nak.pada, "-"]));
    }
    for (const g of chart.grahas) {
      const state = [DIGNITY_ZH[g.dignity], g.combust ? "燃燒" : "", g.vargottama ? "Vargottama" : ""].filter(Boolean).join("、");
      lines.push(
        row([
          bodyName(g.id),
          RASHI_ZH[g.rashi],
          formatDegree(g.degree),
          g.house ?? "-",
          g.retrograde ? "逆" : "順",
          `${NAKSHATRA_SANSKRIT[g.nakshatra.index]}（${NAKSHATRA_ZH[g.nakshatra.index]}）`,
          g.nakshatra.pada,
          state || "-",
        ]),
      );
    }
    for (const o of chart.outer) {
      const house = chart.lagna ? houseFrom(chart.lagna.rashi, o.rashi) : "-";
      const nakshatra = `${NAKSHATRA_SANSKRIT[o.nakshatra.index]}（${NAKSHATRA_ZH[o.nakshatra.index]}）`;
      lines.push(row([outerName(o.id), RASHI_ZH[o.rashi], formatDegree(o.degree), house, o.retrograde ? "逆" : "順", nakshatra, o.nakshatra.pada, "-"]));
    }
  } else {
    lines.push(row(["星體", "星座", "度數", "宮位", "星宿", "Pada"]));
    const rows = vargaRows(chart, n, methods);
    const lagnaRashi = rows.find((r) => r.id === "lagna")?.position.rashi ?? null;
    const outer = chart.outer.map((o) => ({ name: outerName(o.id), position: vargaPositionOf(o.longitude, n, methods) }));
    for (const r of [...rows.map((v) => ({ name: bodyName(v.id), position: v.position })), ...outer]) {
      const place = placePoint(r.position.longitude, lagnaRashi);
      const nakshatra = `${NAKSHATRA_SANSKRIT[place.nakshatra.index]}（${NAKSHATRA_ZH[place.nakshatra.index]}）`;
      lines.push(row([r.name, RASHI_ZH[r.position.rashi], formatDegree(r.position.degree), place.house ?? "-", nakshatra, place.nakshatra.pada]));
    }
  }
  lines.push(...pointSections(options.special, chart.lagna?.longitude ?? null, n, methods?.[String(n)] ?? undefined));
  return block(`varga-${n}`, title, lines);
}

function moonBlock(chart: ChartFacts): ExportBlock {
  const moon = chart.grahas.find((g) => g.id === "moon")!;
  const lines = [`以月亮所在的${RASHI_ZH[moon.rashi]}為第一宮。`, row(["星體", "星座", "從月亮起算的宮位"])];
  if (chart.lagna) lines.push(row(["上升 (As)", RASHI_ZH[chart.lagna.rashi], houseFrom(moon.rashi, chart.lagna.rashi)]));
  for (const g of chart.grahas) lines.push(row([bodyName(g.id), RASHI_ZH[g.rashi], houseFrom(moon.rashi, g.rashi)]));
  for (const o of chart.outer) lines.push(row([outerName(o.id), RASHI_ZH[o.rashi], houseFrom(moon.rashi, o.rashi)]));
  return block("moon", "月亮盤 (Chandra Lagna)", lines);
}

function summaryBlock(chart: ChartFacts, methods: VargaMethodChoice | null | undefined): ExportBlock {
  const tables = VARGA_NUMBERS.map((n) => vargaRows(chart, n, methods));
  const ids = tables[0].map((r) => r.id);
  const lines = [row(["星體", ...VARGA_NUMBERS.map((n) => `D${n}`)])];
  for (const id of ids) {
    lines.push(row([bodyName(id), ...tables.map((rows) => RASHI_SHORT_ZH[rows.find((r) => r.id === id)!.position.rashi])]));
  }
  return block("varga-summary", "各分盤星座彙總", lines);
}

function preciseBlock(chart: ChartFacts): ExportBlock {
  const deg = (v: number | undefined) => (v === undefined ? "-" : v.toFixed(8));
  const lines = [row(["星體", "黃經（度）", "黃緯（度）", "每日速度（度）"])];
  if (chart.lagna) lines.push(row(["上升 (As)", deg(chart.lagna.longitude), "-", "-"]));
  for (const g of chart.grahas) lines.push(row([bodyName(g.id), deg(g.longitude), deg(g.latitude), deg(g.speed)]));
  for (const o of chart.outer) lines.push(row([o.id, deg(o.longitude), deg(o.latitude), deg(o.speed)]));
  return block("precise", "本命精確坐標", lines);
}

function karakaBlock(chart: ChartFacts, options: KarakaOptions | undefined): ExportBlock {
  const karakas = charaKarakas(chart.grahas, options);
  const lines = [`方案：${options?.scheme === "7" ? "七顆（不含羅睺）" : "八顆（含羅睺）"}`, row(["指標星", "行星", "星座內度數"])];
  const order = ["Ak", "Amk", "Bk", "Mk", "Pik", "Pk", "Gk", "Dk"];
  const entries = (Object.entries(karakas) as [GrahaId, string][]).sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1]));
  for (const [id, karaka] of entries) {
    const g = chart.grahas.find((x) => x.id === id)!;
    lines.push(row([karaka, bodyName(id), formatDegree(g.degree)]));
  }
  return block("karakas", "Jaimini 指標星 (Chara Karaka)", lines);
}

function friendshipBlock(chart: ChartFacts): ExportBlock {
  const positions = Object.fromEntries(SEVEN_IDS.map((id) => [id, chart.grahas.find((g) => g.id === id)!.rashi])) as Record<(typeof SEVEN_IDS)[number], number>;
  const result = computeFriendship(positions);
  const lines = ["每一列是「這顆星怎麼看另一顆」：自然關係／暫時關係／合成。", row(["主星", "對象", "自然", "暫時", "合成"])];
  for (const cells of result.rows) {
    for (const cell of cells) {
      if (!cell) continue;
      lines.push(row([GRAHA_ZH[cell.of], GRAHA_ZH[cell.toward], NATURAL_ZH[cell.natural], cell.temporal === "friend" ? "友" : "敵", COMPOUND_ZH[cell.compound]]));
    }
  }
  return block("friendship", "七曜敵友關係", lines);
}

function arudhaBlock(chart: ChartFacts): ExportBlock | null {
  if (!chart.lagna) return null;
  const rashis = Object.fromEntries(chart.grahas.map((g) => [g.id, g.rashi])) as Partial<Record<GrahaId, number>>;
  const lines = [row(["名稱", "來源宮位", "宮主", "落點星座", "套用例外"])];
  for (const item of computeArudhas(chart.lagna.rashi, rashis)) {
    lines.push(row([item.key, item.sourceHouse, GRAHA_ZH[item.lord], RASHI_ZH[item.rashi], item.exception ? "是" : "否"]));
  }
  return block("arudha", "Arudha 映射 (D1)", lines);
}

function ashtakavargaBlock(chart: ChartFacts): ExportBlock | null {
  if (!chart.lagna) return null;
  const positions = Object.fromEntries(
    SOURCES.map((s) => [s, s === "lagna" ? chart.lagna!.rashi : chart.grahas.find((g) => g.id === s)!.rashi]),
  ) as Record<AshtakavargaSource, number>;
  const result = computeAshtakavarga(positions);
  const lines = [row(["對象", ...RASHI_SHORT_ZH, "合計"])];
  for (const bav of result.bav) lines.push(row([SOURCE_NAME[bav.target], ...bav.points, bav.total]));
  lines.push(row(["SAV（七曜合計）", ...result.sav, result.savTotal]));
  return block("ashtakavarga", "Ashtakavarga 八分點 (BAV＋SAV)", lines);
}

function yogaBlock(chart: ChartFacts): ExportBlock {
  const name = (rule: string) => YOGA_TEXT[rule]?.name ?? rule;
  const matched = chart.yogas.filter((y) => y.matched);
  const lines = [`檢查了 ${chart.yogas.length} 條規則，成立 ${matched.length} 條。`];
  for (const y of matched) {
    lines.push(`成立：${name(y.rule)}`);
    for (const reason of y.because) lines.push(`  依據：${reasonText(reason)}`);
    for (const note of y.notes) lines.push(`  註記：${reasonText(note)}`);
  }
  const rest = chart.yogas.filter((y) => !y.matched).map((y) => name(y.rule));
  if (rest.length > 0) lines.push(`不成立：${rest.join("、")}`);
  return block("yogas", "Yoga (D1)", lines);
}

function dashaBlock(profile: Profile, chart: ChartFacts, options: ExportOptions): ExportBlock {
  const info = dashaSystemInfo(options.dashaSystem);
  const title = `${info.name} 大運`;
  const result = computeDasha(chart, options.dashaSystem, options.dashaStart, chart.meta.dashaYearDays, 2, options.rashiDasha);
  if (!result) return block("dasha", title, ["這個體系需要上升點，出生時間不明時無法計算。"]);
  const tz = profile.birth.tzId;
  const lines = [
    `${info.usesStartPoint ? `起點：${DASHA_START_LABEL[options.dashaStart]}　` : ""}一年以 ${chart.meta.dashaYearDays} 天計；日期以出生地的時區顯示。`,
    row(["主運", "次運", "開始", "結束", "現在"]),
  ];
  for (const major of result.periods) {
    if (major.end <= chart.meta.utc) continue;
    const children = major.children.length > 0 ? major.children : [major];
    for (const sub of children) {
      if (sub.end <= chart.meta.utc) continue;
      const current = options.now >= sub.start && options.now < sub.end ? "←" : "";
      // 出生時正在走的那一段從出生那天算起；沒有勾「包含出生資料」時不寫出那個日期
      const start = sub.start > chart.meta.utc ? formatDate(sub.start, tz) : options.includeBirth ? formatDate(chart.meta.utc, tz) : "出生時";
      lines.push(row([dashaLordName(result, major), sub === major ? "-" : dashaLordName(result, sub), start, formatDate(sub.end, tz), current]));
    }
  }
  return block("dasha", title, lines);
}

function nadiamsaBlock(chart: ChartFacts, options: ExportOptions): ExportBlock {
  const methods = vargaMethodsOf(150);
  const method = methods.find((m) => m.id === options.vargaMethods?.["150"]) ?? methods[0];
  const naming = isNadiamsaNaming(options.nadiamsaNaming) ? options.nadiamsaNaming : null;
  const namingInfo = NADIAMSA_NAMINGS.find((n) => n.id === naming) ?? NADIAMSA_NAMINGS[0];
  const lines = [`劃分方式：${method.label}　名稱體系：${namingInfo.label}`, row(["星體", "編號", "名稱"])];
  for (const r of nadiamsaRows(chart, method.id, naming)) lines.push(row([bodyName(r.id), r.number, r.name]));
  return block("nadiamsa", "D150 Nadiamsa 名稱", lines);
}

/** 把一張盤拆成可以勾選的文字區塊，順序固定 */
export function buildExportBlocks(profile: Profile, chart: ChartFacts, options: ExportOptions): ExportBlock[] {
  const blocks: (ExportBlock | null)[] = [
    introBlock(profile, chart, options),
    ...VARGA_NUMBERS.map((n) => vargaBlock(chart, n, options)),
    moonBlock(chart),
    summaryBlock(chart, options.vargaMethods),
    preciseBlock(chart),
    karakaBlock(chart, options.karaka),
    friendshipBlock(chart),
    arudhaBlock(chart),
    ashtakavargaBlock(chart),
    yogaBlock(chart),
    dashaBlock(profile, chart, options),
    nadiamsaBlock(chart, options),
    ...EXTRA_BUILDERS.flatMap((build) => build({ profile, chart, options })),
  ];
  const rank = (id: string) => {
    const index = EXPORT_ORDER.indexOf(id);
    return index < 0 ? EXPORT_ORDER.length : index;
  };
  // sort 是穩定排序：沒列在順序表裡的區塊維持原本的先後
  return blocks.filter((b): b is ExportBlock => b !== null).sort((a, b) => rank(a.id) - rank(b.id));
}

/** 依原本的順序把勾選的區塊接成一份文字 */
export function joinExportBlocks(blocks: readonly ExportBlock[], selected: ReadonlySet<string>): string {
  return blocks
    .filter((b) => selected.has(b.id))
    .map((b) => b.text)
    .join("\n\n");
}
