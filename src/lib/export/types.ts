// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出共用的型別與小工具。每一組區塊各自一個檔案，都從這裡取用。
import type { DashaStartPoint, DashaSystemId } from "@/core/dashaSystems";
import type { ShadbalaRun } from "@/core/jyotish/shadbala-astro";
import type { ChartSpecialPoints, ChartUpagrahas, VarnadaBasis } from "@/core/jyotish/specialChart";
import type { RashiDashaOptions } from "@/core/rashiDashaOptions";
import type { ChartFacts, GrahaId } from "@/core/types";
import type { KarakaOptions, VargaMethodChoice } from "../chartItems";
import type { BhavaPrefs } from "../chartOptions";
import { GRAHA_ABBR, GRAHA_ZH } from "../names";
import type { Profile } from "../storage";

export interface ExportBlock {
  id: string;
  title: string;
  /** 這一塊的全文，第一行是「=== 標題 ===」 */
  text: string;
}

/**
 * 要用到日出日落的本命 D1 資料（虛星、特殊上升點、Sphuta 等）。
 * 算日出要先載入星曆，所以由呼叫端先算好再傳進來；用的是使用者目前的日出定義與演算法選項。
 */
export interface ExportSpecial {
  /** chartUpagrahas() 的結果：十一個虛星（含 Gulika、Maandi）與當天的日出日落 */
  upagrahas: ChartUpagrahas;
  /** chartSpecialPoints() 的結果；出生時間不明或當地當天沒有日出時為 null */
  points: ChartSpecialPoints | null;
  /** 分盤裡的 Varnada 以哪張盤為基準 */
  varnadaBasis?: VarnadaBasis;
}

export interface ExportOptions {
  /** 是否寫出出生日期、時間與地點 */
  includeBirth: boolean;
  /** 「現在」的時間（UTC 毫秒），用來標出目前走到哪一段大運 */
  now: number;
  vargaMethods?: VargaMethodChoice | null;
  nadiamsaNaming?: string | null;
  dashaSystem: DashaSystemId;
  dashaStart: DashaStartPoint;
  karaka?: KarakaOptions;
  /** 星座大運的細部選項；沒傳就用預設 */
  rashiDasha?: Partial<RashiDashaOptions>;
  /** 日出相關的虛星與特殊點；還沒載入或算不出來時為 null，用到它的段落就寫說明文字 */
  special?: ExportSpecial | null;
  /** runShadbala() 的結果（要先載入星曆）；沒有時用到 Shadbala 的區塊只寫說明文字 */
  shadbala?: ShadbalaRun | null;
  /** Bhava 盤的設定（分宮制、基於的分盤、參考點） */
  bhava?: BhavaPrefs | null;
}

/** 產生區塊時拿得到的全部資料 */
export interface ExportContext {
  profile: Profile;
  chart: ChartFacts;
  options: ExportOptions;
}

/** 一組區塊的產生函式；算不出來的那一塊回傳說明文字，不要丟例外 */
export type ExportBlockBuilder = (ctx: ExportContext) => ExportBlock[];

export const bodyName = (id: "lagna" | GrahaId): string => (id === "lagna" ? "上升 (As)" : `${GRAHA_ZH[id]} (${GRAHA_ABBR[id]})`);

/** 表格的一列：欄位之間以「 | 」分隔 */
export const row = (cells: readonly (string | number)[]): string => cells.join(" | ");

export const block = (id: string, title: string, lines: readonly string[]): ExportBlock => ({
  id,
  title,
  text: [`=== ${title} ===`, ...lines].join("\n"),
});
