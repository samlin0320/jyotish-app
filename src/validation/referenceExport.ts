// SPDX-License-Identifier: AGPL-3.0-only
// 「參考系統匯出檔」的格式定義與讀取。
// 這個格式是我們訂的：請參考系統把每張盤「實際用來計算的輸入」與「算出來的數值」一起匯出成 JSON，
// 我們就能用同樣的輸入重算一次，逐項比對。格式說明見 validation/reference-system-export.md。
// 姓名與備註是選填欄位，只用來讓報告好讀；含真人資料的匯出檔與報告請放在 validation/private/（不進版本庫）。
import { computeChart } from "@/core/chart";
import type { Ephemeris } from "@/core/ephemeris";
import { parseLocalDateTime, localAsUtcMs, zonedToUtc } from "@/core/time";
import type { ChartFacts, GrahaId, NodeType } from "@/core/types";
import { BODIES, type Body, type OursRow } from "./compare";

export const EXPORT_FORMAT = "jyotish-reference-export";
export const EXPORT_VERSION = 1;

export const GRAHA_IDS: GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];

export interface ExportPlanet {
  /** 恆星黃經（已扣除歲差），十進位度數，0 以上、未滿 360，不要四捨五入 */
  longitude: number;
  retrograde?: boolean;
  /** 每日黃經速度（度），有的話才填 */
  speed?: number;
}

export interface ExportDashaPeriod {
  lord: GrahaId;
  /** ISO 8601，UTC，例如 1995-07-26T03:12:45Z */
  start: string;
  end: string;
}

export interface ExportChart {
  /** 穩定的編號（例如聯絡人的 id） */
  id: string;
  /** 選填：姓名或代稱，只用來讓報告好讀 */
  name?: string;
  /** 選填：備註，只用來讓報告好讀 */
  remarks?: string;
  input: {
    /** YYYY-MM-DD，當地民用日期 */
    date: string;
    /** HH:mm 或 HH:mm:ss，當地民用時間 */
    time: string;
    /** 北緯為正 */
    latitude: number;
    /** 東經為正 */
    longitude: number;
    /** 計算時實際採用的 UTC 時差（分鐘），已含日光節約時間。臺灣平常是 480 */
    utcOffsetMinutes: number;
  };
  /** 計算時實際採用的 UTC 時刻，ISO 8601 */
  utc?: string;
  /** 計算時實際採用的儒略日（UT） */
  julianDayUt?: number;
  /** 這張盤採用的歲差值（度） */
  ayanamsaDegrees?: number;
  /** 上升點的恆星黃經，十進位度數 */
  ascendant: number;
  planets: Record<GrahaId, ExportPlanet>;
  moon?: {
    /** 1 到 27 */
    nakshatra: number;
    /** 1 到 4 */
    pada: number;
  };
  /** Vimshottari 的各段 Mahadasha，從出生時所在的那一段開始，依時間順序 */
  vimshottari?: ExportDashaPeriod[];
  /** 這張盤算不出來時填原因，其他計算欄位可以省略 */
  error?: string;
}

export interface ReferenceExport {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  /** 匯出這份檔案的系統名稱 */
  system: string;
  systemVersion?: string;
  /** ISO 8601 */
  exportedAt: string;
  settings: {
    zodiac: "sidereal";
    /** 例如 "Lahiri" */
    ayanamsa: string;
    node: NodeType;
    /** 例如 "whole-sign" */
    houseSystem?: string;
    /** 用來算行星位置的程式庫與版本，例如 "swisseph 2.10.03" 或 "astronomy-engine 2.1.19" */
    ephemeris: string;
    /** Vimshottari 一年以幾天計，例如 365.25 */
    dashaYearDays?: number;
  };
  charts: ExportChart[];
}

export interface ReadResult {
  export: ReferenceExport;
  /** 格式正確、可以比對的盤 */
  charts: ExportChart[];
  /** 被略過的盤與原因 */
  skipped: { id: string; reason: string }[];
}

const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function checkChart(raw: unknown): string | null {
  if (!isObject(raw)) return "不是物件";
  if (typeof raw.error === "string" && raw.error !== "") return `參考系統回報錯誤：${raw.error}`;
  const input = raw.input;
  if (!isObject(input)) return "缺少 input";
  if (typeof input.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return "input.date 要寫成 YYYY-MM-DD";
  if (typeof input.time !== "string" || !/^\d{2}:\d{2}(:\d{2})?$/.test(input.time)) return "input.time 要寫成 HH:mm 或 HH:mm:ss";
  if (!isNumber(input.latitude) || Math.abs(input.latitude) > 90) return "input.latitude 要是 -90 到 90 的數字";
  if (!isNumber(input.longitude) || Math.abs(input.longitude) > 180) return "input.longitude 要是 -180 到 180 的數字";
  if (!isNumber(input.utcOffsetMinutes) || Math.abs(input.utcOffsetMinutes) > 900) return "input.utcOffsetMinutes 要是分鐘數";
  if (!isNumber(raw.ascendant) || raw.ascendant < 0 || raw.ascendant >= 360) return "ascendant 要是 0 到 360 的數字";
  if (!isObject(raw.planets)) return "缺少 planets";
  for (const id of GRAHA_IDS) {
    const p = raw.planets[id];
    if (!isObject(p) || !isNumber(p.longitude) || p.longitude < 0 || p.longitude >= 360) {
      return `planets.${id}.longitude 要是 0 到 360 的數字`;
    }
  }
  if (raw.vimshottari !== undefined) {
    if (!Array.isArray(raw.vimshottari)) return "vimshottari 要是陣列";
    for (const period of raw.vimshottari) {
      if (!isObject(period) || !GRAHA_IDS.includes(period.lord as GrahaId)) return "vimshottari 的 lord 要是 sun、moon…ketu 之一";
      if (typeof period.start !== "string" || typeof period.end !== "string") return "vimshottari 的 start、end 要是日期字串";
      if (Number.isNaN(Date.parse(period.start)) || Number.isNaN(Date.parse(period.end))) return "vimshottari 的日期看不懂";
    }
  }
  return null;
}

/** 讀取並檢查匯出檔。整份檔案的格式不對時丟出錯誤；個別的盤有問題時略過並回報 */
export function readReferenceExport(text: string): ReadResult {
  let data: unknown;
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (error) {
    throw new Error(`不是有效的 JSON：${(error as Error).message}`);
  }
  if (!isObject(data)) throw new Error("檔案內容不是 JSON 物件");
  if (data.format !== EXPORT_FORMAT) {
    throw new Error(`format 欄位應為 "${EXPORT_FORMAT}"，這份檔案是 ${JSON.stringify(data.format ?? null)}。它可能是通訊錄匯出檔，不是計算結果匯出檔。`);
  }
  if (data.version !== EXPORT_VERSION) throw new Error(`version 欄位應為 ${EXPORT_VERSION}`);
  if (!isObject(data.settings)) throw new Error("缺少 settings");
  if (data.settings.node !== "true" && data.settings.node !== "mean") throw new Error('settings.node 要是 "true" 或 "mean"');
  if (!Array.isArray(data.charts)) throw new Error("缺少 charts 陣列");

  const charts: ExportChart[] = [];
  const skipped: { id: string; reason: string }[] = [];
  const seen = new Set<string>();
  data.charts.forEach((raw, index) => {
    const id = isObject(raw) && typeof raw.id === "string" && raw.id !== "" ? raw.id : `#${index + 1}`;
    const problem = checkChart(raw);
    if (problem) skipped.push({ id, reason: problem });
    else if (seen.has(id)) skipped.push({ id, reason: "編號重複，只採用第一次出現的那一筆" });
    else {
      seen.add(id);
      charts.push(raw as ExportChart);
    }
  });
  return { export: data as unknown as ReferenceExport, charts, skipped };
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const pad = (n: number, width = 2) => String(n).padStart(width, "0");

function isoWithoutZone(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** 這張盤的出生時刻（UTC 毫秒），依匯出檔記載的時差換算 */
export function birthUtcMs(chart: ExportChart): number {
  const time = chart.input.time.length === 5 ? `${chart.input.time}:00` : chart.input.time;
  return localAsUtcMs(parseLocalDateTime(`${chart.input.date}T${time}`)) - chart.input.utcOffsetMinutes * MINUTE_MS;
}

/** 用本程式重算這張盤，採用匯出檔記載的時差（不靠時區資料庫），這樣比的才是計算本身 */
export function computeForExport(chart: ExportChart, node: NodeType, eph: Ephemeris): ChartFacts {
  return computeChart(
    {
      localDateTime: isoWithoutZone(birthUtcMs(chart)),
      timePrecision: "exact",
      tzId: "UTC",
      latitude: chart.input.latitude,
      longitude: chart.input.longitude,
    },
    { ayanamsa: "lahiri", node },
    eph,
  );
}

function localDay(utcMs: number, offsetMinutes: number): number {
  return Math.floor((utcMs + offsetMinutes * MINUTE_MS) / DAY_MS);
}

function dayText(day: number): string {
  const d = new Date(day * DAY_MS);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 本程式的結果，整理成比對用的資料列 */
export function oursRowForExport(chart: ExportChart, facts: ChartFacts): OursRow {
  const find = (id: GrahaId) => facts.grahas.find((g) => g.id === id)!;
  const longitudes = Object.fromEntries(
    BODIES.map((body): [Body, number] => [body, body === "lagna" ? facts.lagna!.longitude : find(body).longitude]),
  ) as Record<Body, number>;
  const moon = find("moon");
  const first = facts.dasha.periods[0];
  return {
    id: chart.id,
    utcOffsetMinutes: chart.input.utcOffsetMinutes,
    ayanamsa: facts.meta.ayanamsaValue,
    longitudes,
    moonSpeed: moon.speed,
    sunSpeed: find("sun").speed,
    moonNakshatra: moon.nakshatra.index,
    moonPada: moon.nakshatra.pada,
    dashaLord: first.lord,
    dashaEndDay: localDay(first.end, chart.input.utcOffsetMinutes),
  };
}

/** 匯出檔裡的參考值，轉成比對函式吃的文字欄位 */
export function referenceRecordForExport(chart: ExportChart): Record<string, string> {
  const record: Record<string, string> = { id: chart.id, lagna: String(chart.ascendant) };
  for (const id of GRAHA_IDS) record[id] = String(chart.planets[id].longitude);
  if (typeof chart.ayanamsaDegrees === "number") record.ayanamsa = String(chart.ayanamsaDegrees);
  if (chart.moon) {
    record.moon_nakshatra = String(chart.moon.nakshatra);
    record.moon_pada = String(chart.moon.pada);
  }
  // 出生時所在的那一段：涵蓋出生時刻的那一段；找不到時取第一段
  const birth = birthUtcMs(chart);
  const periods = chart.vimshottari ?? [];
  const current = periods.find((p) => Date.parse(p.start) <= birth && birth < Date.parse(p.end)) ?? periods[0];
  if (current) {
    record.dasha_lord = current.lord;
    record.dasha_end = dayText(localDay(Date.parse(current.end), chart.input.utcOffsetMinutes));
  }
  return record;
}

export interface DashaSequenceDiff {
  id: string;
  /** 第幾段（從 1 起算） */
  index: number;
  problem: string;
}

/** 逐段比對 Mahadasha 的主星與結束日。只比對兩邊都有的段數 */
export function compareDashaSequence(chart: ExportChart, facts: ChartFacts, toleranceDays: number): DashaSequenceDiff[] {
  const theirs = chart.vimshottari ?? [];
  const birth = birthUtcMs(chart);
  const startIndex = Math.max(
    0,
    theirs.findIndex((p) => Date.parse(p.start) <= birth && birth < Date.parse(p.end)),
  );
  const diffs: DashaSequenceDiff[] = [];
  const offset = chart.input.utcOffsetMinutes;
  for (let i = 0; i + startIndex < theirs.length && i < facts.dasha.periods.length; i++) {
    const mine = facts.dasha.periods[i];
    const other = theirs[i + startIndex];
    if (mine.lord !== other.lord) {
      diffs.push({ id: chart.id, index: i + 1, problem: `主星不同：本程式 ${mine.lord}，參考系統 ${other.lord}` });
      break;
    }
    const days = localDay(Date.parse(other.end), offset) - localDay(mine.end, offset);
    if (Math.abs(days) > toleranceDays) {
      diffs.push({ id: chart.id, index: i + 1, problem: `結束日相差 ${days > 0 ? "+" : "−"}${Math.abs(days)} 天（參考值減本程式）` });
    }
  }
  return diffs;
}

/** 本程式依時區資料庫判定的時差（分鐘）。tzId 由座標查得 */
export function ianaOffsetMinutes(chart: ExportChart, tzId: string): number {
  const time = chart.input.time.length === 5 ? `${chart.input.time}:00` : chart.input.time;
  return zonedToUtc(parseLocalDateTime(`${chart.input.date}T${time}`), tzId).offsetMinutes;
}

/** 把本程式算出的一張盤寫成匯出檔的格式。用來產生範例檔，以及測試讀取流程 */
export function toExportChart(
  id: string,
  input: ExportChart["input"],
  facts: ChartFacts,
): ExportChart {
  const planets = Object.fromEntries(
    facts.grahas.map((g) => [g.id, { longitude: round(g.longitude), retrograde: g.retrograde, speed: round(g.speed) }]),
  ) as Record<GrahaId, ExportPlanet>;
  const moon = facts.grahas.find((g) => g.id === "moon")!;
  return {
    id,
    input,
    utc: new Date(facts.meta.utc).toISOString(),
    julianDayUt: round(facts.meta.julianDay),
    ayanamsaDegrees: round(facts.meta.ayanamsaValue),
    ascendant: round(facts.lagna!.longitude),
    planets,
    moon: { nakshatra: moon.nakshatra.index + 1, pada: moon.nakshatra.pada },
    vimshottari: facts.dasha.periods.map((p) => ({
      lord: p.lord,
      start: new Date(Math.round(p.start)).toISOString(),
      end: new Date(Math.round(p.end)).toISOString(),
    })),
  };
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
