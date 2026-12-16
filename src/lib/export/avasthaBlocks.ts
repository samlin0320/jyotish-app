// SPDX-License-Identifier: AGPL-3.0-only
// 匯出的「行星狀態與敏感度數」九塊：Baladi、Jagradadi、Sayanadi、Pushkara／Mrityu Bhaga／Drekkana、
// 第 64 Navamsa／第 22 Drekkana、Pachakadi、Mood Avastha、燃燒與行星戰爭、Marana Karaka Sthana。
// 這裡只負責把計算結果排成文字；規則與出處寫在各個計算檔的檔頭。
import { RASHI_LORDS } from "@/core/constants";
import { BALADI_ORDER, SAYANADI_NAMES, baladiOf, computeSayanadi, jagradadiOf, type BaladiState, type JagradadiBasis, type JagradadiState } from "@/core/jyotish/avastha";
import { SEVEN_IDS, type FriendshipPositions, type NaturalRelation, type SevenId } from "@/core/jyotish/friendship";
import { computeCombustion, computeGrahaYuddha, computeMaranaKaraka, computePachakadi, type PachakadiRole } from "@/core/jyotish/grahaConditions";
import { moodAvasthas, type MoodEntry, type MoodState } from "@/core/jyotish/moodAvastha";
import {
  DREKKANA_22_PLACE,
  NAVAMSA_64_PLACE,
  drekkanaOf,
  isPushkaraNavamsa,
  mrityuBhagaOf,
  nthRashiFrom,
  pushkaraBhagaOf,
  type BhagaCheck,
  type DrekkanaCell,
  type SensitiveBody,
} from "@/core/jyotish/sensitiveDegrees";
import type { ChartFacts, GrahaId, GrahaPosition } from "@/core/types";
import { vargaRows } from "../chartItems";
import { formatDegree } from "../format";
import { GRAHA_ZH, RASHI_ZH } from "../names";
import { block, bodyName, row, type ExportBlock, type ExportBlockBuilder, type ExportContext } from "./types";

const NONE = "-";
const NEEDS_LAGNA = "這一塊需要上升點，出生時間不明時無法計算。";
const NEEDS_SUNRISE = "需要當天的日出時刻；日出資料還沒載入，或當地當天沒有日出，所以無法計算。";

const BALADI_ZH: Record<BaladiState, string> = {
  bala: "Bala（幼年）",
  kumara: "Kumara（少年）",
  yuva: "Yuva（青年）",
  vriddha: "Vriddha（老年）",
  mrita: "Mrita（衰盡）",
};
const JAGRADADI_ZH: Record<JagradadiState, string> = { jagrat: "Jagrat（醒）", swapna: "Swapna（夢）", sushupti: "Sushupti（睡）" };
const BASIS_ZH: Record<JagradadiBasis, string> = {
  own_or_exalted: "自己的星座或旺位",
  debilitated: "落陷",
  enemy: "敵星的星座",
  friend_or_neutral: "友星或中立星的星座",
};
const NATURAL_ZH: Record<NaturalRelation, string> = { friend: "友", neutral: "中立", enemy: "敵" };
const ROLE_NAME: Record<PachakadiRole, string> = { pachaka: "Pachaka", bodhaka: "Bodhaka", karaka: "Karaka", vedhaka: "Vedhaka" };
const MOOD_NAME: Record<MoodState, string> = {
  deepta: "Deepta",
  swastha: "Swastha",
  saanta: "Saanta",
  deena: "Deena",
  duhkhita: "Duhkhita",
  vikala: "Vikala",
  khala: "Khala",
  kopita: "Kopita",
  lajjita: "Lajjita",
  garvita: "Garvita",
  kshudhita: "Kshudhita",
  trishita: "Trishita",
  mudita: "Mudita",
  kshobhita: "Kshobhita",
};

const yesNo = (value: boolean): string => (value ? "是" : "否");
/** 星座：序數加名稱，例如「4 巨蟹座」 */
const rashiCell = (rashi: number): string => `${rashi + 1} ${RASHI_ZH[rashi]}`;
const fixed6 = (value: number): string => value.toFixed(6);
const grahaOf = (chart: ChartFacts, id: GrahaId): GrahaPosition => {
  const graha = chart.grahas.find((g) => g.id === id);
  if (!graha) throw new Error(`命盤缺少 ${id}`);
  return graha;
};
const sevenOf = (chart: ChartFacts): GrahaPosition[] => SEVEN_IDS.map((id) => grahaOf(chart, id));

function baladiBlock({ chart }: ExportContext): ExportBlock {
  const lines = [
    `依本命 D1 的星座內度數，每 6° 一段。奇數星座依序是 ${BALADI_ORDER.map((s) => BALADI_ZH[s]).join("、")}；偶數星座順序相反。`,
    row(["星體", "星座", "度數", "狀態"]),
    ...sevenOf(chart).map((g) => row([bodyName(g.id), RASHI_ZH[g.rashi], formatDegree(g.degree), BALADI_ZH[baladiOf(g.rashi, g.degree)]])),
  ];
  return block("baladi", "Baladi Avastha 年齡狀態", lines);
}

function jagradadiBlock({ chart }: ExportContext): ExportBlock {
  const lines = [
    "依本命 D1 的星座與自然敵友：在自己的星座或旺位星座是 Jagrat；在落陷星座或敵星的星座是 Sushupti；其餘是 Swapna。只列七曜。",
    row(["星體", "星座", "星座主星", "對主星的自然關係", "狀態", "依據"]),
  ];
  for (const g of sevenOf(chart)) {
    const result = jagradadiOf(g.id as SevenId, g.rashi, g.degree);
    const relation = result.relation === null ? "自己" : NATURAL_ZH[result.relation];
    lines.push(row([bodyName(g.id), RASHI_ZH[g.rashi], GRAHA_ZH[result.lord], relation, JAGRADADI_ZH[result.state], BASIS_ZH[result.basis]]));
  }
  return block("jagradadi", "Jagradadi 醒夢睡狀態", lines);
}

function sayanadiBlock({ chart, options }: ExportContext): ExportBlock {
  const title = "Sayanadi 活動狀態";
  if (!chart.lagna) return block("sayanadi", title, [NEEDS_LAGNA]);
  const sunrise = options.special?.upagrahas.sunrise;
  if (!sunrise) return block("sayanadi", title, [NEEDS_SUNRISE]);
  const result = computeSayanadi({
    grahas: chart.grahas.map((g) => ({ id: g.id, degree: g.degree, nakshatraIndex: g.nakshatra.index })),
    moonNakshatraIndex: grahaOf(chart, "moon").nakshatra.index,
    minutesSinceSunrise: sunrise.context.minutesSinceSunrise,
    lagnaRashi: chart.lagna.rashi,
  });
  const lines = [
    "序號＝（C × P × A ＋ M ＋ G ＋ L）除以 12 的餘數，餘 0 當作 12。",
    "C＝所在星宿的序號；P＝行星序號（太陽 1 到計都 9）；A＝在星座內的第幾個 3°20′ 段；M＝月亮星宿的序號；G＝出生時是日出後的第幾個 Ghati；L＝上升星座的序號。",
    // G 是日出後的第幾個 Ghati，等於說出出生的時刻（誤差約 24 分鐘）；「合計」又推得回 G，所以兩者都只在勾選出生資料時才寫
    options.includeBirth
      ? `這張盤：M＝${result.moonNakshatra}　G＝${result.ghati}　L＝${result.lagna}`
      : `這張盤：M＝${result.moonNakshatra}　L＝${result.lagna}（G 與合計會透露出生時刻，匯出時選擇不包含出生資料，所以不列）`,
    "Cheshta 細分（Drishti／Cheshta／Vicheshta）要用到姓名第一個音的數值，命盤沒有這項資料，所以不計算。",
    row(options.includeBirth ? ["星體", "C", "P", "A", "合計", "序號", "狀態"] : ["星體", "C", "P", "A", "序號", "狀態"]),
    ...result.rows.map((r) => {
      const head = [bodyName(r.id), r.nakshatra, r.grahaNumber, r.navamsaPart];
      const tail = [r.index, SAYANADI_NAMES[r.index - 1]];
      return row(options.includeBirth ? [...head, r.sum, ...tail] : [...head, ...tail]);
    }),
  ];
  return block("sayanadi", title, lines);
}

interface SensitiveRow {
  body: SensitiveBody;
  name: string;
  longitude: number;
}

const bhagaCell = (check: BhagaCheck): string => `${yesNo(check.hit)}${check.boundary ? "（在邊界上）" : ""}`;
const bhagaDetail = (check: BhagaCheck): string => `${check.center.toFixed(1)}／${fixed6(check.distance)}`;

function drekkanaCell(cell: DrekkanaCell | null): string {
  if (cell === null) return "未收錄";
  const text = cell.classes.length > 0 ? cell.classes.join("、") : "無";
  return cell.basis === "classical" ? `${text}＊` : text;
}

function sensitiveRows(chart: ChartFacts, mandi: number | null): SensitiveRow[] {
  const rows: SensitiveRow[] = [];
  if (chart.lagna) rows.push({ body: "lagna", name: bodyName("lagna"), longitude: chart.lagna.longitude });
  for (const g of chart.grahas) rows.push({ body: g.id, name: bodyName(g.id), longitude: g.longitude });
  if (mandi !== null) rows.push({ body: "mandi", name: "Maandi", longitude: mandi });
  return rows;
}

function pushkaraBlock({ chart, options }: ExportContext): ExportBlock {
  const mandi = options.special?.upagrahas.items.find((item) => item.key === "mandi")?.longitude ?? null;
  const lines = [
    "依本命 D1 的黃經。",
    "Pushkara Navamsa：星座內的九個 3°20′ 段，火象星座的第 7、9 段，土象第 3、5 段，風象第 6、8 段，水象第 1、3 段。",
    "Pushkara Bhaga：火象星座第 21 度、土象第 14 度、風象第 24 度、水象第 7 度（第 n 度指 n−1° 到 n°）。",
    "Mrityu Bhaga：每個星體在每個星座各有一個度數（表列的 n 指 n° 到 n+1°）；月亮用 Saravali 一系的度數表。",
    "兩種 Bhaga 都是離那一度的中心不到 0.5° 才算落在其上；「中心／距離」欄是中心的黃經與相距的度數。",
    "Drekkana 類別：標「＊」的是照經典名單補入、沒有核對過的格子；「未收錄」是目前沒有資料的格子；「無」是沒有類別。",
    row(["星體", "黃經", "Pushkara Navamsa", "Pushkara Bhaga", "中心／距離", "Mrityu Bhaga", "中心／距離", "Drekkana", "類別"]),
  ];
  for (const item of sensitiveRows(chart, mandi)) {
    const pushkara = pushkaraBhagaOf(item.longitude);
    const mrityu = mrityuBhagaOf(item.body, item.longitude);
    const drekkana = drekkanaOf(item.longitude);
    lines.push(
      row([
        item.name,
        fixed6(item.longitude),
        yesNo(isPushkaraNavamsa(item.longitude)),
        bhagaCell(pushkara),
        bhagaDetail(pushkara),
        bhagaCell(mrityu),
        bhagaDetail(mrityu),
        `第 ${drekkana.part}`,
        drekkanaCell(drekkana.cell),
      ]),
    );
  }
  if (mandi === null) lines.push(`Maandi：${chart.lagna ? NEEDS_SUNRISE : NEEDS_LAGNA}`);
  return block("pushkara", "Pushkara／Mrityu Bhaga／Drekkana", lines);
}

function navamsa64Block({ chart, options }: ExportContext): ExportBlock {
  const drekkanas = vargaRows(chart, 3, options.vargaMethods);
  const navamsas = vargaRows(chart, 9, options.vargaMethods);
  const lines = [
    `第 22 Drekkana 是該星體 D3 星座起算的第 ${DREKKANA_22_PLACE} 個星座；第 64 Navamsa 是 D9 星座起算的第 ${NAVAMSA_64_PLACE} 個星座。`,
    "D3、D9 用目前選用的分盤算法；主星是七曜的傳統主星。",
    row(["星體", "D3 星座", "第 22 Drekkana", "主星", "D9 星座", "第 64 Navamsa", "主星"]),
  ];
  drekkanas.forEach((d3, i) => {
    const d9 = navamsas[i];
    const drekkana22 = nthRashiFrom(d3.position.rashi, DREKKANA_22_PLACE);
    const navamsa64 = nthRashiFrom(d9.position.rashi, NAVAMSA_64_PLACE);
    lines.push(
      row([
        bodyName(d3.id),
        rashiCell(d3.position.rashi),
        rashiCell(drekkana22),
        GRAHA_ZH[RASHI_LORDS[drekkana22]],
        rashiCell(d9.position.rashi),
        rashiCell(navamsa64),
        GRAHA_ZH[RASHI_LORDS[navamsa64]],
      ]),
    );
  });
  return block("navamsa-64", "64th Navamsa／22nd Drekkana", lines);
}

function pachakadiBlock({ chart }: ExportContext): ExportBlock {
  const positions = Object.fromEntries(SEVEN_IDS.map((id) => [id, grahaOf(chart, id).rashi])) as FriendshipPositions;
  const lines = [
    "每顆七曜各有四個對象；對象落在從它所在星座起算的規定位置（含本座為第 1）時，該關係成立。位置依本命 D1 的星座。",
    row(["星體", "關係", "對象", "規定位置", "規定位置的星座", "實際位置", "成立"]),
    ...computePachakadi(positions).map((r) =>
      row([GRAHA_ZH[r.of], ROLE_NAME[r.role], GRAHA_ZH[r.graha], `第 ${r.place}`, rashiCell(r.rashi), `第 ${r.actual}`, yesNo(r.holds)]),
    ),
  ];
  return block("pachakadi", "Pachakadi 關係", lines);
}

const moodCell = (entry: MoodEntry): string =>
  entry.triggers.length > 0 ? `${MOOD_NAME[entry.state]}（${entry.triggers.map((id) => GRAHA_ZH[id]).join("、")}）` : MOOD_NAME[entry.state];

function moodBlock({ chart }: ExportContext): ExportBlock {
  const rows = moodAvasthas({ grahas: chart.grahas, lagnaRashi: chart.lagna ? chart.lagna.rashi : null });
  const lines = [
    "依本命 D1：Deeptadi（Deepta、Swastha、Saanta、Deena、Duhkhita、Vikala、Khala、Kopita）與 Lajjitadi（Lajjita、Garvita、Kshudhita、Trishita、Mudita、Kshobhita）。",
    "各狀態分開判定，可以同時成立；括號內是讓它成立的星。同座指同一個星座；相位用七曜的完整 Graha Drishti，Rahu、Ketu 不投相位；敵友用自然關係。",
    "吉星固定取木星、金星，凶星固定取太陽、火星、土星、Rahu、Ketu。Vikala 取「同座有兩顆以上凶星」，Kopita 取「與太陽相距不到 6°」。",
    ...(chart.lagna ? [] : ["出生時間不明，沒有宮位，所以不判定 Lajjita。"]),
    row(["星體", "狀態"]),
    ...rows.map((r) => row([bodyName(r.id), r.entries.length > 0 ? r.entries.map(moodCell).join("；") : NONE])),
  ];
  return block("mood-avastha", "Mood Avasthas（Lajjitadi）", lines);
}

function combustionBlock({ chart }: ExportContext): ExportBlock {
  const lines = [
    "燃燒：與太陽的黃經角距嚴格小於門檻才算；水星、金星逆行時門檻較小。",
    row(["星體", "與太陽的角距", "門檻", "逆行", "燃燒"]),
    ...computeCombustion(chart.grahas).map((r) => row([bodyName(r.id), `${fixed6(r.distance)}°`, `${r.orb}°`, yesNo(r.retrograde), yesNo(r.combust)])),
    "Graha Yuddha：火星、水星、木星、金星、土星兩兩黃經相距 1° 以內算交戰。金星參戰就是勝方；其餘以黃緯偏北的一方為勝；黃緯相同時不判定。",
  ];
  const wars = computeGrahaYuddha(chart.grahas);
  if (wars.length === 0) lines.push("沒有相距 1° 以內的組合。");
  else lines.push(row(["交戰的兩星", "角距", "勝方"]));
  for (const war of wars) {
    lines.push(row([war.pair.map((id) => GRAHA_ZH[id]).join("、"), `${fixed6(war.distance)}°`, war.winner ? GRAHA_ZH[war.winner] : "不判定"]));
  }
  return block("combustion-war", "燃燒與行星戰爭", lines);
}

function maranaKarakaBlock({ chart }: ExportContext): ExportBlock {
  const title = "Marana Karaka Sthana";
  if (!chart.lagna) return block("marana-karaka", title, [NEEDS_LAGNA]);
  const houses = Object.fromEntries(chart.grahas.flatMap((g) => (g.house === null ? [] : [[g.id, g.house]]))) as Partial<Record<GrahaId, number>>;
  const lines = [
    "依本命 D1 的整宮制宮位。水星的 Marana Karaka 宮位另有第 4 宮的說法，這裡取第 7 宮。",
    row(["星體", "所在宮位", "Marana Karaka 宮位", "符合"]),
    ...computeMaranaKaraka(houses).map((r) => row([bodyName(r.id), `第 ${r.house}`, `第 ${r.sthana}`, yesNo(r.matches)])),
  ];
  return block("marana-karaka", title, lines);
}

/** 行星狀態與敏感度數的九塊，順序固定 */
export const avasthaBlocks: ExportBlockBuilder = (ctx) => [
  baladiBlock(ctx),
  jagradadiBlock(ctx),
  sayanadiBlock(ctx),
  pushkaraBlock(ctx),
  navamsa64Block(ctx),
  pachakadiBlock(ctx),
  moodBlock(ctx),
  combustionBlock(ctx),
  maranaKarakaBlock(ctx),
];
