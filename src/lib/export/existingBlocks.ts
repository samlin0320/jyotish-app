// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：計算原本就有、只缺文字的十四塊——Bhava 盤、Shadbala、KP 四塊、五種星座大運、
// Yoga 的條件與目錄、各分盤的指標星排序。這個檔案負責順序與 Shadbala、Yoga、指標星四塊；
// Bhava 盤、KP、星座大運各自在 existingBhava.ts、existingKp.ts、existingRashiDasha.ts。
import { SEVEN } from "@/core/constants";
import { loadShadbalaSwe, runShadbala, type ShadbalaRun } from "@/core/jyotish/shadbala-astro";
import type { KalaBala, PlanetShadbala, SevenId, SthanaBala } from "@/core/jyotish/shadbala";
import type { ChartFacts, GrahaId, YogaResult } from "@/core/types";
import { VARGA_INFO, VARGA_NUMBERS, type VargaNumber } from "@/core/varga";
import { vargaMethodsOf } from "@/core/vargaMethods";
import { YOGA_META, YOGA_RULE_IDS } from "@/core/yoga";
import { KARAKA_ORDER, KARAKA_ORDER_SEVEN, charaKarakas, vargaRows, type KarakaOptions, type VargaMethodChoice } from "../chartItems";
import type { BhavaPrefs } from "../chartOptions";
import { GRAHA_ZH } from "../names";
import { DEFAULT_PREFS, type Profile } from "../storage";
import { YOGA_TEXT, reasonText } from "../yogaText";
import { YOGA_CATEGORY_LABEL, YOGA_SOURCE_LABEL, YOGA_SOURCE_NOTE, involvedText } from "../yogaView";
import { bhavaBlock } from "./existingBhava";
import { kpBlocks } from "./existingKp";
import { rashiDashaBlocks } from "./existingRashiDasha";
import { block, bodyName, row, type ExportBlock, type ExportBlockBuilder, type ExportContext } from "./types";

/**
 * 這一組另外要用到、但共用的 ExportOptions 還沒有的資料。
 * 主工作階段把同名的欄位加進 ExportOptions 之後，existingCalcBlocks 會直接讀到。
 */
export interface ExistingCalcExtras {
  /** Bhava 盤的設定（分宮制、基於的分盤、參考點）；沒給就用預設值 */
  bhava?: BhavaPrefs | null;
  /** runShadbala() 的結果；要先載入星曆，所以由呼叫端算好傳進來。沒給時 Shadbala 那一塊只寫說明 */
  shadbala?: ShadbalaRun | null;
}

const IDS = SEVEN as SevenId[];
const fixed2 = (value: number): string => value.toFixed(2);

// ── Shadbala ────────────────────────────────────────────────────────────────

const STHANA_PARTS: readonly [keyof SthanaBala, string][] = [
  ["uchcha", "Uchcha"],
  ["saptavargaja", "Saptavargaja"],
  ["ojayugma", "Ojayugma"],
  ["kendradi", "Kendradi"],
  ["drekkana", "Drekkana"],
  ["total", "合計"],
];
const KALA_PARTS: readonly [keyof KalaBala, string][] = [
  ["natonnata", "Natonnata"],
  ["paksha", "Paksha"],
  ["tribhaga", "Tribhaga"],
  ["abda", "Abda"],
  ["masa", "Masa"],
  ["vara", "Vara"],
  ["hora", "Hora"],
  ["ayana", "Ayana"],
  ["yuddha", "Yuddha"],
  ["total", "合計"],
];

function shadbalaTotalRow(p: PlanetShadbala): string {
  return row([
    bodyName(p.id),
    fixed2(p.total),
    fixed2(p.rupa),
    fixed2(p.required * 60),
    fixed2(p.required),
    p.passed ? "達標" : "未達標",
    fixed2(p.sthana.total),
    fixed2(p.dig),
    fixed2(p.kala.total),
    `${fixed2(p.cheshta)}${p.cheshtaCounted ? "" : "*"}`,
    fixed2(p.naisargika),
    fixed2(p.drik),
  ]);
}

function shadbalaLines(run: ShadbalaRun): string[] {
  const planets = IDS.map((id) => run.planets[id]);
  const lines = [
    "單位是 Shashtiamsa（Virupa），Rupa = 總分 ÷ 60；門檻是古典文獻的最低要求，只當強弱的參考。",
    "太陽的 Ayana Bala 與月亮的 Paksha Bala 算在各自的時間力裡；運動力標 * 的只列出來，不計入總分。",
    row(["行星", "總分", "Rupa", "門檻", "門檻 Rupa", "是否達標", "位置力 Sthana", "方向力 Dig", "時間力 Kala", "運動力 Cheshta", "自然力 Naisargika", "凝視力 Drik"]),
    ...planets.map(shadbalaTotalRow),
    "位置力 (Sthana Bala) 明細：",
    row(["行星", ...STHANA_PARTS.map(([, name]) => name)]),
    ...planets.map((p) => row([bodyName(p.id), ...STHANA_PARTS.map(([key]) => fixed2(p.sthana[key]))])),
    "時間力 (Kala Bala) 明細：",
    row(["行星", ...KALA_PARTS.map(([, name]) => name)]),
    ...planets.map((p) => row([bodyName(p.id), ...KALA_PARTS.map(([key]) => fixed2(p.kala[key]))])),
  ];
  for (const [winner, loser] of run.wars) lines.push(`行星戰爭 (Graha Yuddha)：${GRAHA_ZH[winner]}勝${GRAHA_ZH[loser]}，已計入時間力的 Yuddha。`);
  if (run.sunTimesEstimated) lines.push("這個地點當天取不到日出日落，時間力改以當地 06:00、18:00 估算。");
  return lines;
}

function shadbalaBlock(chart: ChartFacts, run: ShadbalaRun | null | undefined): ExportBlock {
  const id = "shadbala";
  if (!chart.lagna) return block(id, "Shadbala", ["Shadbala 需要上升點與日出時刻，出生時間不明時無法計算。"]);
  if (!run) return block(id, "Shadbala", ["Shadbala 要先載入星曆才算得出來；目前沒有這份資料，所以沒有列出數值。"]);
  return block(id, "Shadbala", shadbalaLines(run));
}

// ── Yoga ────────────────────────────────────────────────────────────────────

const yogaName = (rule: string): string => YOGA_TEXT[rule]?.name ?? rule;

function yogaStatus(rule: string, result: YogaResult | undefined): string {
  if (result) return result.matched ? "成立" : "未成立";
  return YOGA_META[rule]?.needsLagna ? "無法判定（需要上升點）" : "無法判定";
}

function yogaRuleLines(rule: string, result: YogaResult | undefined): string[] {
  const text = YOGA_TEXT[rule];
  const lines = [`- ${yogaName(rule)}${text ? `（${text.group}）` : ""}：${yogaStatus(rule, result)}`];
  if (text) lines.push(`  成立條件：${text.condition}`);
  const subjects: readonly GrahaId[] = result?.involved ?? YOGA_META[rule]?.subjects ?? [];
  if (subjects.length > 0) lines.push(`  檢查的星體：${result ? involvedText(result) : subjects.map((g) => GRAHA_ZH[g]).join("、")}`);
  for (const reason of result?.because ?? []) lines.push(`  這張盤的依據：${reasonText(reason)}`);
  for (const note of result?.notes ?? []) lines.push(`  例外與註記：${reasonText(note)}`);
  return lines;
}

function yogaRulesBlock(chart: ChartFacts): ExportBlock {
  const byRule = new Map(chart.yogas.map((y) => [y.rule, y]));
  const matched = chart.yogas.filter((y) => y.matched).length;
  const lines = [
    `本命 D1；共 ${YOGA_RULE_IDS.length} 條規則，這張盤判定了 ${chart.yogas.length} 條，成立 ${matched} 條。`,
    "每條列出成立條件、檢查的星體、這張盤成立的依據，以及減輕或例外的註記；沒有上升點時，需要宮位的規則無法判定。",
  ];
  for (const rule of YOGA_RULE_IDS) lines.push(...yogaRuleLines(rule, byRule.get(rule)));
  return block("yoga-rules", "Yoga 條件與例外", lines);
}

function yogaCatalogBlock(chart: ChartFacts): ExportBlock {
  const byRule = new Map(chart.yogas.map((y) => [y.rule, y]));
  const lines = [
    `規則目錄，共 ${YOGA_RULE_IDS.length} 條，依判定的順序排列；各派對同一個 Yoga 的定義常有出入，這裡列的是本站採用的版本。`,
    `出處分三類——BPHS：${YOGA_SOURCE_NOTE.bphs}`,
    `現代教科書：${YOGA_SOURCE_NOTE.textbook}`,
    `其他：${YOGA_SOURCE_NOTE.other}`,
    row(["代號", "名稱", "所屬群組", "分類", "出處", "需要上升點", "這張盤"]),
  ];
  for (const rule of YOGA_RULE_IDS) {
    const info = YOGA_META[rule];
    const group = YOGA_TEXT[rule]?.group ?? "-";
    lines.push(
      row([rule, yogaName(rule), group, YOGA_CATEGORY_LABEL[info.category], YOGA_SOURCE_LABEL[info.source], info.needsLagna ? "是" : "否", yogaStatus(rule, byRule.get(rule))]),
    );
  }
  return block("yoga-catalog", "Yoga 目錄與出處", lines);
}

// ── 各分盤的指標星排序 ──────────────────────────────────────────────────────

const KARAKA_FULL_NAME: Record<string, string> = { Ak: "Atma", Amk: "Amatya", Bk: "Bhratri", Mk: "Matri", Pik: "Pitri", Pk: "Putra", Gk: "Gnati", Dk: "Dara" };

function vargaKarakaLines(chart: ChartFacts, n: VargaNumber, karaka: KarakaOptions, methods: VargaMethodChoice | null | undefined): string[] {
  const rows = vargaRows(chart, n, methods);
  const degreeOf = (id: GrahaId): number => rows.find((r) => r.id === id)?.position.degree ?? 0;
  const inVarga = chart.grahas.map((g) => ({ ...g, degree: degreeOf(g.id) }));
  const karakas = charaKarakas(inVarga, karaka);
  const reverseRahu = (karaka.rahu ?? "reverse") === "reverse";
  const list = vargaMethodsOf(n);
  const chosen = list.find((m) => m.id === methods?.[String(n)]);
  const method = chosen && chosen !== list[0] ? `（排法：${chosen.label}）` : "";
  const lines = [`【D${n} ${VARGA_INFO[n].name}】${method}`, row(["指標星", "行星", "分盤內度數", "排序用的度數"])];
  for (const name of KARAKA_ORDER) {
    const graha = inVarga.find((g) => karakas[g.id] === name);
    if (!graha) continue;
    const effective = graha.id === "rahu" && reverseRahu ? 30 - graha.degree : graha.degree;
    lines.push(row([name, bodyName(graha.id), graha.degree.toFixed(4), effective.toFixed(4)]));
  }
  return lines;
}

function vargaKarakasBlock(chart: ChartFacts, karaka: KarakaOptions = {}, methods?: VargaMethodChoice | null): ExportBlock {
  const withRahu = (karaka.scheme ?? "8") === "8";
  const rahu = (karaka.rahu ?? "reverse") === "reverse" ? "從星座尾端倒著算（30° 減分盤內度數）" : "照一般算";
  const names = (withRahu ? KARAKA_ORDER : KARAKA_ORDER_SEVEN).map((k) => `${k} = ${KARAKA_FULL_NAME[k]}`).join("、");
  const lines = [
    "每張分盤各自拿盤內度數由大到小排一次 Chara Karaka，供讀那張分盤時對照；判讀本命的指標星仍看 D1 的排序。各星在分盤裡的位置列在各分盤自己的區塊。",
    `方案：${withRahu ? `八顆（含羅睺）；羅睺的度數${rahu}` : "七顆（不含羅睺）"}。${names}。度數是十進位的度。`,
  ];
  for (const n of VARGA_NUMBERS) if (n !== 1) lines.push(...vargaKarakaLines(chart, n, karaka, methods));
  return block("varga-karakas", "各分盤指標星排序", lines);
}

// ── 組裝 ────────────────────────────────────────────────────────────────────

/**
 * 載入星曆、算好 Shadbala，交給 buildExistingCalcBlocks（或放進 ExportOptions 的同名欄位）。
 * @param wasmUrl swisseph.wasm 的網址；瀏覽器端傳 "/swisseph.wasm"，Node 端可省略
 */
export async function loadExistingCalcExtras(profile: Profile, chart: ChartFacts, wasmUrl?: string): Promise<ExistingCalcExtras> {
  const swe = await loadShadbalaSwe(wasmUrl);
  const { latitude, longitude, tzId } = profile.birth;
  return { shadbala: runShadbala(swe, chart, { latitude, longitude, tzId }) };
}

/** 這一組的十四塊，順序固定；extras 是共用選項以外的資料（見 ExistingCalcExtras） */
export function buildExistingCalcBlocks(ctx: ExportContext, extras: ExistingCalcExtras = {}): ExportBlock[] {
  const { chart, options } = ctx;
  return [
    bhavaBlock(chart, extras.bhava ?? DEFAULT_PREFS, options.special),
    shadbalaBlock(chart, extras.shadbala),
    ...kpBlocks(chart, options.vargaMethods),
    ...rashiDashaBlocks(ctx),
    yogaRulesBlock(chart),
    yogaCatalogBlock(chart),
    vargaKarakasBlock(chart, options.karaka, options.vargaMethods),
  ];
}

export const existingCalcBlocks: ExportBlockBuilder = (ctx) => buildExistingCalcBlocks(ctx, { shadbala: ctx.options.shadbala, bhava: ctx.options.bhava });
