// SPDX-License-Identifier: AGPL-3.0-only
// 用本程式的計算核心算出每一張案例盤，並整理成要輸出的表格。
import { computeChart } from "@/core/chart";
import type { Ephemeris } from "@/core/ephemeris";
import type { ChartFacts, GrahaId, NodeType } from "@/core/types";
import { NAKSHATRA_SANSKRIT } from "@/lib/names";
import type { ValidationCase } from "./cases";
import { BODIES, REFERENCE_COLUMNS, type Body, type OursRow } from "./compare";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export interface ComputedCase {
  case: ValidationCase;
  /** 真實交點的盤 */
  chart: ChartFacts;
  /** 平均交點的羅睺黃經 */
  rahuMean: number;
}

export function computeCases(cases: ValidationCase[], eph: Ephemeris): ComputedCase[] {
  return cases.map((c) => {
    const birth = {
      localDateTime: c.localDateTime,
      timePrecision: "exact" as const,
      tzId: c.place.tzId,
      latitude: c.place.latitude,
      longitude: c.place.longitude,
    };
    const chart = computeChart(birth, { ayanamsa: "lahiri", node: "true" }, eph);
    const mean = computeChart(birth, { ayanamsa: "lahiri", node: "mean" }, eph);
    if (!chart.lagna) throw new Error(`${c.id} 沒有算出上升`);
    return { case: c, chart, rahuMean: graha(mean, "rahu").longitude };
  });
}

function graha(chart: ChartFacts, id: GrahaId) {
  const g = chart.grahas.find((x) => x.id === id);
  if (!g) throw new Error(`盤中找不到 ${id}`);
  return g;
}

/** 把 UTC 時刻換成出生地當時時差下的日期，回傳從 1970-01-01 起算的日數 */
function localDayNumber(utcMs: number, offsetMinutes: number): number {
  return Math.floor((utcMs + offsetMinutes * MINUTE_MS) / DAY_MS);
}

/** 比對用的資料列。node 決定羅睺、計都用真實交點還是平均交點 */
export function toOursRow(computed: ComputedCase, node: NodeType): OursRow {
  const { chart } = computed;
  const rahu = node === "true" ? graha(chart, "rahu").longitude : computed.rahuMean;
  const longitudes = Object.fromEntries(
    BODIES.map((body): [Body, number] => {
      if (body === "lagna") return [body, chart.lagna!.longitude];
      if (body === "rahu") return [body, rahu];
      if (body === "ketu") return [body, (rahu + 180) % 360];
      return [body, graha(chart, body).longitude];
    }),
  ) as Record<Body, number>;
  const moon = graha(chart, "moon");
  const first = chart.dasha.periods[0];
  return {
    id: computed.case.id,
    utcOffsetMinutes: chart.meta.utcOffsetMinutes,
    ayanamsa: chart.meta.ayanamsaValue,
    longitudes,
    moonSpeed: moon.speed,
    sunSpeed: graha(chart, "sun").speed,
    moonNakshatra: moon.nakshatra.index,
    moonPada: moon.nakshatra.pada,
    dashaLord: first.lord,
    dashaEndDay: localDayNumber(first.end, chart.meta.utcOffsetMinutes),
  };
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const SIGN_ABBR = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];

/** 例如 46.4512 → `Ta 16°27'04"`。取到整角秒 */
export function formatSignDms(longitude: number): string {
  const totalSeconds = Math.round((((longitude % 360) + 360) % 360) * 3600) % 1_296_000;
  const sign = Math.floor(totalSeconds / 108_000);
  const rest = totalSeconds % 108_000;
  return `${SIGN_ABBR[sign]} ${pad(Math.floor(rest / 3600))}°${pad(Math.floor((rest % 3600) / 60))}'${pad(rest % 60)}"`;
}

export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const totalSeconds = Math.round(Math.abs(minutes) * 60);
  const base = `${sign}${pad(Math.floor(totalSeconds / 3600))}:${pad(Math.floor((totalSeconds % 3600) / 60))}`;
  return totalSeconds % 60 ? `${base}:${pad(totalSeconds % 60)}` : base;
}

export function formatDayNumber(day: number): string {
  const d = new Date(day * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 例如 25.0333 → `25°02'N` */
function formatCoordinate(value: number, positive: string, negative: string): string {
  const totalMinutes = Math.round(Math.abs(value) * 60);
  return `${Math.floor(totalMinutes / 60)}°${pad(totalMinutes % 60)}'${value < 0 ? negative : positive}`;
}

function formatUtc(utcMs: number): { date: string; time: string } {
  const d = new Date(utcMs);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`,
  };
}

export interface Table {
  header: string[];
  rows: (string | number)[][];
}

/** 給人看的輸入清單：把這些資料輸入參考軟體 */
export function casesTable(computed: ComputedCase[]): Table {
  return {
    header: [
      "id",
      "category",
      "place",
      "date",
      "time",
      "utc_offset",
      "latitude",
      "longitude",
      "latitude_dms",
      "longitude_dms",
      "tz_id",
      "utc_date",
      "utc_time",
      "note",
    ],
    rows: computed.map(({ case: c, chart }) => {
      const [date, time] = c.localDateTime.split("T");
      const utc = formatUtc(chart.meta.utc);
      return [
        c.id,
        c.category,
        c.place.name,
        date,
        time,
        formatOffset(chart.meta.utcOffsetMinutes),
        c.place.latitude.toFixed(4),
        c.place.longitude.toFixed(4),
        formatCoordinate(c.place.latitude, "N", "S"),
        formatCoordinate(c.place.longitude, "E", "W"),
        c.place.tzId,
        utc.date,
        utc.time,
        c.note,
      ];
    }),
  };
}

/** 本程式的計算結果 */
export function oursTable(computed: ComputedCase[]): Table {
  const bodies = BODIES.filter((b) => b !== "rahu" && b !== "ketu");
  return {
    header: [
      "id",
      "utc_offset",
      "julian_day_ut",
      "ayanamsa",
      "ayanamsa_deg",
      ...bodies.flatMap((b) => [b, `${b}_deg`]),
      "rahu_true",
      "rahu_true_deg",
      "rahu_mean",
      "rahu_mean_deg",
      "retrograde",
      "moon_nakshatra",
      "moon_nakshatra_name",
      "moon_pada",
      "dasha_lord",
      "dasha_end",
      "warnings",
    ],
    rows: computed.map((item) => {
      const row = toOursRow(item, "true");
      const { chart } = item;
      const retro = chart.grahas.filter((g) => g.retrograde && g.id !== "rahu" && g.id !== "ketu").map((g) => g.id);
      return [
        row.id,
        formatOffset(row.utcOffsetMinutes),
        chart.meta.julianDay.toFixed(6),
        formatSignDms(row.ayanamsa).replace(/^Ar /, ""),
        row.ayanamsa.toFixed(6),
        ...bodies.flatMap((b) => [formatSignDms(row.longitudes[b]), row.longitudes[b].toFixed(6)]),
        formatSignDms(row.longitudes.rahu),
        row.longitudes.rahu.toFixed(6),
        formatSignDms(item.rahuMean),
        item.rahuMean.toFixed(6),
        retro.join(" "),
        row.moonNakshatra + 1,
        NAKSHATRA_SANSKRIT[row.moonNakshatra],
        row.moonPada,
        row.dashaLord,
        formatDayNumber(row.dashaEndDay),
        chart.meta.warnings.join(" "),
      ];
    }),
  };
}

/** 空白的參考值表格：每張盤一列，只先填好 id */
export function referenceTemplateTable(computed: ComputedCase[]): Table {
  return {
    header: [...REFERENCE_COLUMNS],
    rows: computed.map(({ case: c }) => [c.id, ...REFERENCE_COLUMNS.slice(1).map(() => "")]),
  };
}

/**
 * 把本程式的結果填進參考值表格的格式。只用來測試比對流程本身（自己跟自己比一定全部通過），
 * 不能當成驗算的證據。
 */
export function selfReferenceRecords(computed: ComputedCase[], node: NodeType): Record<string, string>[] {
  return computed.map((item) => {
    const row = toOursRow(item, node);
    return {
      id: row.id,
      ref_utc_offset: formatOffset(row.utcOffsetMinutes),
      ayanamsa: row.ayanamsa.toFixed(6),
      ...Object.fromEntries(BODIES.map((b) => [b, formatSignDms(row.longitudes[b])])),
      moon_nakshatra: String(row.moonNakshatra + 1),
      moon_pada: String(row.moonPada),
      dasha_lord: row.dashaLord,
      dasha_end: formatDayNumber(row.dashaEndDay),
      notes: "",
    };
  });
}
