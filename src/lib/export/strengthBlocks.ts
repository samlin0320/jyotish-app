// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：力量與分盤統計的七塊——分盤主宰名稱、Vaiseshikamsa、宮位力量、Ishta／Kashta、
// 行星相位強度、Vimsopaka Bala、Amsa Bala。計算都在 src/core/jyotish/，這裡只負責排成文字。
import { SEVEN } from "@/core/constants";
import { computeBhavaBala, type BhavaBala } from "@/core/jyotish/bhavaBala";
import { drishtiPairs } from "@/core/jyotish/drishtiStrength";
import { ishtaKashtaOf } from "@/core/jyotish/ishtaKashta";
import type { SevenId, ShadbalaResult } from "@/core/jyotish/shadbala";
import { amsaPlacements, computeAmsaBala, type AmsaBasis, type AmsaGroupResult } from "@/core/jyotish/vaiseshikamsa";
import { vargaDeities } from "@/core/jyotish/vargaDeities";
import {
  computeVimsopaka,
  vargaSignsOf,
  VIMSOPAKA_FULL,
  type VargaGroup,
  type VargaRelation,
  type VargaSigns,
  type VimsopakaGroupResult,
} from "@/core/jyotish/vimsopaka";
import type { ChartFacts, GrahaId } from "@/core/types";
import { vargaPositionOf } from "../chartItems";
import { GRAHA_ZH, RASHI_SHORT_ZH } from "../names";
import { block, bodyName, row, type ExportBlock, type ExportBlockBuilder, type ExportContext } from "./types";

/** 這一組除了命盤以外要用到的資料；strengthBlocks 從 ExportOptions 的同名欄位取 */
export interface StrengthExtras {
  /** runShadbala() 的結果；要先載入星曆，所以由呼叫端算好傳進來。沒給時用到它的兩塊只寫說明 */
  shadbala?: Pick<ShadbalaResult, "planets"> | null;
}

const IDS = SEVEN as SevenId[];
const NO_SHADBALA = "這一塊要用到 Shadbala（星力）的結果，要先載入星曆才算得出來；目前沒有這份資料，所以沒有列出數值。";
const METHOD_NOTE = "各分盤的星座依目前設定的排法。";

const RELATION_LABEL: Record<VargaRelation, string> = {
  own: "自己的星座",
  great_friend: "Adhimitra（大友）",
  friend: "Mitra（友）",
  neutral: "Sama（中立）",
  enemy: "Shatru（敵）",
  great_enemy: "Adhishatru（大敵）",
};
const BASIS_LABEL: Record<AmsaBasis, string> = { own: "自己的星座", exalted: "入旺", moolatrikona: "Moolatrikona" };

/** 固定六位小數；極小的負值不寫成 -0.000000 */
const fixed6 = (value: number): string => (Math.abs(value) < 5e-7 ? 0 : value).toFixed(6);
const degrees = (value: number): string => `${fixed6(value)}°`;
/** 百分比取兩位小數，剛好在一半時進位（toFixed 遇到 60.125 這類值會因浮點誤差捨去） */
const percent2 = (value: number): string => (Math.round(value * 100 + 1e-6) / 100).toFixed(2);
/** 最多四位小數，去掉尾端的零 */
const trimmed = (value: number): string => String(Number(value.toFixed(4)));
const groupLabel = (group: VargaGroup): string => `${group.name}（${group.weights.length} 張）`;

function sevenLongitudes(chart: ChartFacts): Record<SevenId, number> {
  return Object.fromEntries(IDS.map((id) => [id, chart.grahas.find((g) => g.id === id)!.longitude])) as Record<SevenId, number>;
}

function vargaSigns(ctx: ExportContext): VargaSigns {
  const methods = ctx.options.vargaMethods;
  return vargaSignsOf(sevenLongitudes(ctx.chart), (longitude, varga) => vargaPositionOf(longitude, varga, methods).rashi);
}

// ── 分盤主宰名稱 ────────────────────────────────────────────────────────────

function vargaDeitiesBlock(chart: ChartFacts): ExportBlock {
  const lines = [
    "名稱依本命黃經落在星座裡的第幾份決定，與分盤星座用哪一種排法無關；每一份含起點、不含終點。",
    "編號是那個名稱在該分盤名稱表裡的序號；D20 奇數座與偶數座各有一份名稱表，D30 是五份不等長。",
    row(["星體", "分盤", "編號", "名稱"]),
  ];
  const bodies: { id: "lagna" | GrahaId; longitude: number }[] = [
    ...(chart.lagna ? [{ id: "lagna" as const, longitude: chart.lagna.longitude }] : []),
    ...chart.grahas.map((g) => ({ id: g.id, longitude: g.longitude })),
  ];
  for (const body of bodies) {
    for (const deity of vargaDeities(body.longitude)) lines.push(row([bodyName(body.id), `D${deity.varga}`, deity.index, deity.name]));
  }
  return block("varga-deities", "分盤主宰名稱", lines);
}

// ── Vaiseshikamsa 與 Amsa Bala ──────────────────────────────────────────────

const AMSA_RULE = "成立條件：行星落在自己的星座、入旺的星座或 Moolatrikona 的星座（只看星座、不看度數），那一張分盤算一次；只算七曜。";

function amsaSummaryRows(groups: readonly AmsaGroupResult[], withVargas: boolean): string[] {
  return groups.flatMap(({ group, planets }) =>
    planets.map((p) => {
      const cells = [groupLabel(group), bodyName(p.id), `${p.count}/${p.total}`, p.title ?? "-"];
      return row(withVargas ? [...cells, p.vargas.map((v) => `D${v}`).join("、") || "-"] : cells);
    }),
  );
}

function vaiseshikamsaBlock(signs: VargaSigns): ExportBlock {
  const lines = [
    `${AMSA_RULE}${METHOD_NOTE}`,
    "沒有另外加入燃燒、行星戰爭、定位星等條件。稱號從兩張起算。",
    "【各組的成立張數與稱號】",
    row(["組別", "星體", "成立張數", "稱號"]),
    ...amsaSummaryRows(computeAmsaBala(signs), false),
    "【逐分盤依據】",
    row(["分盤", "星體", "星座", "星座主星", "依據", "成立"]),
  ];
  for (const p of amsaPlacements(signs)) {
    const basis = p.basis.map((b) => BASIS_LABEL[b]).join("、") || "-";
    lines.push(row([`D${p.varga}`, bodyName(p.id), RASHI_SHORT_ZH[p.rashi], GRAHA_ZH[p.lord], basis, p.qualified ? "是" : "否"]));
  }
  return block("vaiseshikamsa", "Vaiseshikamsa", lines);
}

function amsaBalaBlock(signs: VargaSigns): ExportBlock {
  const lines = [
    "四組分盤裡，七曜各有幾張落在自己的星座、入旺的星座或 Moolatrikona 的星座（只看星座），對應的稱號，以及是哪幾張。",
    `不到兩張沒有稱號。${METHOD_NOTE}`,
    row(["組別", "星體", "張數", "稱號", "成立的分盤"]),
    ...amsaSummaryRows(computeAmsaBala(signs), true),
  ];
  return block("amsa-bala", "Amsa Bala／Vaiseshikamsa 分盤計數", lines);
}

// ── 宮位力量 ────────────────────────────────────────────────────────────────

function bhavaRows(bhavas: readonly BhavaBala[]): string[] {
  const lines = [row(["宮位", "中點黃經", "星座", "宮主", "Bhavadhipati Bala", "Bhava Digbala", "Bhava Drishti Bala", "合計", "Rupa"])];
  for (const b of bhavas) {
    lines.push(
      row([b.house, degrees(b.midpoint), RASHI_SHORT_ZH[b.rashi], GRAHA_ZH[b.lord], fixed6(b.adhipati), b.dig, fixed6(b.drishti), fixed6(b.total), fixed6(b.rupa)]),
    );
  }
  lines.push("【Bhava Drishti Bala 明細】", row(["宮位", "行星", "角距", "相位值", "權重", "吉凶", "計入"]));
  for (const b of bhavas) {
    for (const a of b.aspects) {
      lines.push(row([b.house, bodyName(a.id), degrees(a.angle), fixed6(a.strength), a.weight, a.sign > 0 ? "吉" : "凶", fixed6(a.value)]));
    }
  }
  return lines;
}

function bhavaBalaBlock(chart: ChartFacts, shadbala: StrengthExtras["shadbala"]): ExportBlock {
  const id = "bhava-bala";
  const title = "宮位力量（三項）";
  if (!chart.lagna) return block(id, title, ["宮位力量需要上升點，出生時間不明時無法計算。"]);
  if (!shadbala) return block(id, title, [NO_SHADBALA]);
  const shadbalaTotals = Object.fromEntries(IDS.map((p) => [p, shadbala.planets[p].total])) as Record<SevenId, number>;
  const bhavas = computeBhavaBala({ ascendant: chart.lagna.longitude, longitudes: sevenLongitudes(chart), shadbalaTotals });
  return block(id, title, [
    "本命 D1。三項：Bhavadhipati Bala（宮位中點所在星座的主星的 Shadbala 總分）＋Bhava Digbala＋Bhava Drishti Bala，不併入 Shadbala。",
    "宮位中點採等宮制（從上升點起每 30° 一宮）。單位 Shashtiamsa；Rupa = 合計 ÷ 60。",
    "Bhava Drishti Bala：七曜對宮位中點的 Sphuta Drishti（Raman 的算法，含特殊相位加成，不以 60 為上限）；水星、木星取全值，其餘取四分之一；吉星為正、凶星為負。",
    "角距 = 宮位中點黃經 − 行星黃經。這一項裡水星一律算吉星，月亮漸盈為吉、漸虧為凶。",
    ...bhavaRows(bhavas),
  ]);
}

// ── Ishta／Kashta 與 Rashmi ─────────────────────────────────────────────────

function ishtaKashtaBlock(chart: ChartFacts, shadbala: StrengthExtras["shadbala"]): ExportBlock {
  const id = "ishta-kashta";
  const title = "Ishta／Kashta 與 Rashmi";
  if (!chart.lagna) return block(id, title, ["Ishta／Kashta 要用到 Shadbala 的 Cheshta Bala，出生時間不明時無法計算。"]);
  if (!shadbala) return block(id, title, [NO_SHADBALA]);
  const result = ishtaKashtaOf(shadbala);
  const lines = [
    "本命 D1。U = Uchcha Bala、C = Cheshta Bala，都取自 Shadbala；太陽、月亮的 C 是 Shadbala 明細裡不計入總分的那個值。",
    "平方根法：Ishta = √(U × C)，Kashta = √((60 − U) × (60 − C))。",
    "Rashmi = Bala ÷ 10 ＋ 1（1 到 7）；Subha Rashmi 是 Uchcha Rashmi 與 Cheshta Rashmi 的平均，Asubha Rashmi = 8 − Subha Rashmi。",
    "算術平均法（Parasara）：Ishta = (U ＋ C) ÷ 2，Kashta = 60 − Ishta。",
    row(["星體", "U", "C", "Ishta", "Kashta", "Uchcha Rashmi", "Cheshta Rashmi", "Subha Rashmi", "Asubha Rashmi", "Ishta（算術平均）", "Kashta（算術平均）"]),
  ];
  for (const p of IDS) {
    const r = result[p];
    const values = [r.uchcha, r.cheshta, r.ishta, r.kashta, r.uchchaRashmi, r.cheshtaRashmi, r.subhaRashmi, r.asubhaRashmi, r.parasaraIshta, r.parasaraKashta];
    lines.push(row([bodyName(p), ...values.map(fixed6)]));
  }
  return block(id, title, lines);
}

// ── 行星相位強度 ────────────────────────────────────────────────────────────

function drishtiStrengthBlock(chart: ChartFacts): ExportBlock {
  const lines = [
    "本命 D1 七曜之間的 Sphuta Drishti（Raman 的算法），單位 Virupa。角距 = 被看的星的黃經 − 看的星的黃經。",
    "特殊相位：火星在 90°–120°、210°–240° 加 15；木星在 120°–150°、240°–270° 加 30；土星在 60°–90°、270°–300° 加 45。加成後可能超過 60，不截斷。",
    row(["看的星", "被看的星", "角距", "相位值"]),
  ];
  for (const pair of drishtiPairs(sevenLongitudes(chart))) {
    lines.push(row([bodyName(pair.from), bodyName(pair.to), degrees(pair.angle), fixed6(pair.strength)]));
  }
  return block("drishti-strength", "行星相位強度", lines);
}

// ── Vimsopaka Bala ──────────────────────────────────────────────────────────

function vimsopakaTotals(groups: readonly VimsopakaGroupResult[]): string[] {
  const lines = ["【各組合計】", row(["星體", ...groups.map(({ group }) => groupLabel(group))])];
  for (const id of IDS) {
    const cells = groups.map(({ planets }) => {
      const score = planets.find((p) => p.id === id);
      return score ? `${score.total.toFixed(4)}（${percent2(score.percent)}%）` : "-";
    });
    lines.push(row([bodyName(id), ...cells]));
  }
  return lines;
}

function vimsopakaDetail({ group, planets }: VimsopakaGroupResult): string[] {
  const lines = [`【${groupLabel(group)}明細】`, row(["星體", "分盤", "星座", "星座主星", "關係", "權重", "關係分", "得分"])];
  for (const planet of planets) {
    for (const item of planet.items) {
      lines.push(
        row([bodyName(planet.id), `D${item.varga}`, RASHI_SHORT_ZH[item.rashi], GRAHA_ZH[item.lord], RELATION_LABEL[item.relation], item.weight, item.points, trimmed(item.score)]),
      );
    }
  }
  return lines;
}

function vimsopakaBlock(signs: VargaSigns): ExportBlock {
  const groups = computeVimsopaka(signs);
  return block("vimsopaka", "Vimsopaka Bala 分盤力量", [
    `四組分盤各自滿分 ${VIMSOPAKA_FULL}。關係分：自己的星座 20、Adhimitra 18、Mitra 15、Sama 10、Shatru 7、Adhishatru 5；得分 = 權重 × 關係分 ÷ 20，各分盤相加。`,
    `關係是行星對所在星座主星的複合關係：自然關係取行星怎麼看星座主星，暫時關係取兩者在那一張分盤裡的位置。入旺不另外給分。${METHOD_NOTE}`,
    ...vimsopakaTotals(groups),
    ...groups.flatMap(vimsopakaDetail),
  ]);
}

// ── 組裝 ────────────────────────────────────────────────────────────────────

/** 這一組的七塊，順序固定；extras 見 StrengthExtras（測試可以直接傳入） */
export function buildStrengthBlocks(ctx: ExportContext, extras: StrengthExtras = {}): ExportBlock[] {
  const { chart } = ctx;
  const signs = vargaSigns(ctx);
  return [
    vargaDeitiesBlock(chart),
    vaiseshikamsaBlock(signs),
    bhavaBalaBlock(chart, extras.shadbala),
    ishtaKashtaBlock(chart, extras.shadbala),
    drishtiStrengthBlock(chart),
    vimsopakaBlock(signs),
    amsaBalaBlock(signs),
  ];
}

export const strengthBlocks: ExportBlockBuilder = (ctx) => buildStrengthBlocks(ctx, { shadbala: ctx.options.shadbala });
