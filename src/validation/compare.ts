// SPDX-License-Identifier: AGPL-3.0-only
// 把本程式的結果與參考軟體的數值逐項比對。純函式，不讀寫檔案。
import type { GrahaId } from "@/core/types";
import { parseDate, parseGraha, parseLongitude, parseNakshatra, parseOffset, parsePada, type Parsed } from "./parse";

export const BODIES = [
  "lagna",
  "sun",
  "moon",
  "mars",
  "mercury",
  "jupiter",
  "venus",
  "saturn",
  "rahu",
  "ketu",
] as const;
export type Body = (typeof BODIES)[number];

/** 一張盤要算「填完」，必須有這九項（計都由羅睺決定，可不填） */
export const REQUIRED_BODIES: Body[] = ["lagna", "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu"];
const PLANETS: Body[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

export const REFERENCE_COLUMNS = [
  "id",
  "ref_utc_offset",
  "ayanamsa",
  ...BODIES,
  "moon_nakshatra",
  "moon_pada",
  "dasha_lord",
  "dasha_end",
  "notes",
] as const;

export interface OursRow {
  id: string;
  utcOffsetMinutes: number;
  /** 平均歲差值（度） */
  ayanamsa: number;
  longitudes: Record<Body, number>;
  /** 月亮與太陽的每日速度（度），用來把月亮的差異換算成時間差 */
  moonSpeed: number;
  sunSpeed: number;
  moonNakshatra: number;
  moonPada: number;
  /** 出生時所在的 Mahadasha */
  dashaLord: GrahaId;
  /** 該 Mahadasha 結束的當地日期，從 1970-01-01 起算的日數 */
  dashaEndDay: number;
}

export interface CompareOptions {
  /** 黃經允許的差異（角秒）。規格訂為 1 角分 */
  toleranceArcsec: number;
  /** Dasha 日期允許的差異（天） */
  dashaToleranceDays: number;
  /** 案例總數，全部填完才算完成 */
  expectedCases: number;
}

export const DEFAULT_OPTIONS: CompareOptions = { toleranceArcsec: 60, dashaToleranceDays: 1, expectedCases: 200 };

export interface ValueDiff {
  id: string;
  body: Body;
  ours: number;
  reference: number;
  /** 參考值減本程式的值（角秒），已處理 0/360 交界 */
  diffArcsec: number;
  /** 兩邊落在不同星座 */
  signDiffers: boolean;
}

export interface BodyStats {
  body: Body;
  compared: number;
  meanAbsArcsec: number;
  maxAbsArcsec: number;
  overTolerance: number;
}

export interface CompareResult {
  options: CompareOptions;
  parseErrors: { id: string; column: string; message: string }[];
  unknownIds: string[];
  duplicateIds: string[];
  /** 至少填了一個值的案例數 */
  casesStarted: number;
  /** 九項必填黃經都填了的案例數 */
  casesComplete: number;
  valuesCompared: number;
  stats: BodyStats[];
  failures: ValueDiff[];
  /** 差異在容許範圍內，但剛好跨過星座交界 */
  signCrossings: ValueDiff[];
  offsetMismatches: { id: string; ours: number; reference: number }[];
  ayanamsaDiffs: { id: string; diffArcsec: number }[];
  nakshatraMismatches: { id: string; ours: number; reference: number }[];
  padaMismatches: { id: string; ours: number; reference: number }[];
  dashaLordMismatches: { id: string; ours: GrahaId; reference: GrahaId }[];
  dashaCompared: number;
  dashaFailures: { id: string; diffDays: number }[];
  /** 月亮超出容許範圍時，換算成相當於多少分鐘的出生時間差（不足 1 分鐘的不列） */
  timeOffsetEstimates: { id: string; minutes: number }[];
  hints: string[];
  verdict: "empty" | "incomplete" | "fail" | "pass";
}

/** 參考值減本程式的值，折到 −180 到 180 度後換成角秒 */
export function signedDiffArcsec(reference: number, ours: number): number {
  const d = ((((reference - ours) % 360) + 540) % 360) - 180;
  return d * 3600;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function compare(
  ours: OursRow[],
  reference: Record<string, string>[],
  options: CompareOptions = DEFAULT_OPTIONS,
): CompareResult {
  const byId = new Map(ours.map((o) => [o.id, o]));
  const result: CompareResult = {
    options,
    parseErrors: [],
    unknownIds: [],
    duplicateIds: [],
    casesStarted: 0,
    casesComplete: 0,
    valuesCompared: 0,
    stats: [],
    failures: [],
    signCrossings: [],
    offsetMismatches: [],
    ayanamsaDiffs: [],
    nakshatraMismatches: [],
    padaMismatches: [],
    dashaLordMismatches: [],
    dashaCompared: 0,
    dashaFailures: [],
    timeOffsetEstimates: [],
    hints: [],
    verdict: "empty",
  };
  const diffs: ValueDiff[] = [];
  const seen = new Set<string>();

  for (const row of reference) {
    const id = (row.id ?? "").trim();
    if (!id) continue;
    const mine = byId.get(id);
    if (!mine) {
      result.unknownIds.push(id);
      continue;
    }
    if (seen.has(id)) {
      result.duplicateIds.push(id);
      continue;
    }
    seen.add(id);

    let any = false;
    function read<T>(column: string, parser: (raw: string) => Parsed<T> | null): T | null {
      const parsed = parser(row[column] ?? "");
      if (parsed === null) return null;
      any = true;
      if (!parsed.ok) {
        result.parseErrors.push({ id, column, message: parsed.error });
        return null;
      }
      return parsed.value;
    }

    let filled = 0;
    for (const body of BODIES) {
      const value = read(body, parseLongitude);
      if (value === null) continue;
      if (REQUIRED_BODIES.includes(body)) filled++;
      const oursValue = mine.longitudes[body];
      diffs.push({
        id,
        body,
        ours: oursValue,
        reference: value,
        diffArcsec: signedDiffArcsec(value, oursValue),
        signDiffers: Math.floor(value / 30) !== Math.floor(oursValue / 30),
      });
    }
    if (filled === REQUIRED_BODIES.length) result.casesComplete++;

    const offset = read("ref_utc_offset", parseOffset);
    if (offset !== null && Math.abs(offset - mine.utcOffsetMinutes) > 0.5) {
      result.offsetMismatches.push({ id, ours: mine.utcOffsetMinutes, reference: offset });
    }
    const ayanamsa = read("ayanamsa", parseLongitude);
    if (ayanamsa !== null) {
      result.ayanamsaDiffs.push({ id, diffArcsec: signedDiffArcsec(ayanamsa, mine.ayanamsa) });
    }
    const nakshatra = read("moon_nakshatra", parseNakshatra);
    if (nakshatra !== null && nakshatra !== mine.moonNakshatra) {
      result.nakshatraMismatches.push({ id, ours: mine.moonNakshatra, reference: nakshatra });
    }
    const pada = read("moon_pada", parsePada);
    if (pada !== null && pada !== mine.moonPada) {
      result.padaMismatches.push({ id, ours: mine.moonPada, reference: pada });
    }
    const lord = read("dasha_lord", parseGraha);
    if (lord !== null && lord !== mine.dashaLord) {
      result.dashaLordMismatches.push({ id, ours: mine.dashaLord, reference: lord });
    }
    const dashaEnd = read("dasha_end", parseDate);
    if (dashaEnd !== null) {
      result.dashaCompared++;
      const diffDays = dashaEnd - mine.dashaEndDay;
      if (Math.abs(diffDays) > options.dashaToleranceDays) result.dashaFailures.push({ id, diffDays });
    }
    if (any) result.casesStarted++;
  }

  result.valuesCompared = diffs.length;
  for (const body of BODIES) {
    const mineDiffs = diffs.filter((d) => d.body === body);
    if (mineDiffs.length === 0) continue;
    const abs = mineDiffs.map((d) => Math.abs(d.diffArcsec));
    result.stats.push({
      body,
      compared: mineDiffs.length,
      meanAbsArcsec: abs.reduce((s, x) => s + x, 0) / abs.length,
      maxAbsArcsec: Math.max(...abs),
      overTolerance: abs.filter((x) => x > options.toleranceArcsec).length,
    });
  }
  result.failures = diffs
    .filter((d) => Math.abs(d.diffArcsec) > options.toleranceArcsec)
    .sort((a, b) => Math.abs(b.diffArcsec) - Math.abs(a.diffArcsec));
  result.signCrossings = diffs.filter((d) => d.signDiffers && Math.abs(d.diffArcsec) <= options.toleranceArcsec);

  // 出生時刻不同時，月亮移動得比太陽多得多；兩邊整體偏移（例如 ayanamsa 不同）時，月亮與太陽偏得一樣多。
  // 所以用「月亮的差異減太陽的差異」來估計時間差，整體偏移就不會被誤認成時間差。
  for (const f of result.failures) {
    if (f.body !== "moon") continue;
    const mine = byId.get(f.id)!;
    const sun = diffs.find((d) => d.id === f.id && d.body === "sun");
    const relative = sun ? f.diffArcsec - sun.diffArcsec : f.diffArcsec;
    const speed = sun ? mine.moonSpeed - mine.sunSpeed : mine.moonSpeed;
    if (!(speed > 0)) continue;
    const minutes = (relative / 3600 / speed) * 1440;
    if (Math.abs(minutes) >= 1) result.timeOffsetEstimates.push({ id: f.id, minutes });
  }

  result.hints = buildHints(result, diffs);

  const hasFailure =
    result.failures.length > 0 ||
    result.dashaFailures.length > 0 ||
    result.dashaLordMismatches.length > 0 ||
    result.nakshatraMismatches.length > 0 ||
    result.padaMismatches.length > 0 ||
    result.parseErrors.length > 0;
  if (result.casesStarted === 0 && result.parseErrors.length === 0) result.verdict = "empty";
  else if (hasFailure) result.verdict = "fail";
  else if (result.casesComplete < options.expectedCases || result.dashaCompared < options.expectedCases) {
    result.verdict = "incomplete";
  } else result.verdict = "pass";
  return result;
}

/** 從差異的型態推測可能的原因。這些只是提示，不是結論。 */
function buildHints(result: CompareResult, diffs: ValueDiff[]): string[] {
  const hints: string[] = [];
  const tolerance = result.options.toleranceArcsec;
  const round = (x: number) => (Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(1));

  // 排除出生時間對不上的案例後，看七曜是否整體偏向同一邊
  const timeSuspects = new Set(result.timeOffsetEstimates.filter((t) => Math.abs(t.minutes) >= 2).map((t) => t.id));
  const slow = diffs.filter((d) => PLANETS.includes(d.body) && d.body !== "moon" && !timeSuspects.has(d.id));
  if (slow.length >= 6) {
    const center = median(slow.map((d) => d.diffArcsec));
    const near = slow.filter((d) => Math.abs(d.diffArcsec - center) <= 5).length / slow.length;
    if (Math.abs(center) > 5 && near >= 0.8) {
      hints.push(
        `太陽與五顆行星幾乎都偏了約 ${round(center)} 角秒（參考值減本程式）。整體一致的偏移，通常代表兩邊的 ayanamsa 定義或設定不同，不是星曆本身的誤差。`,
      );
    }
  }

  const planetStats = result.stats.filter((s) => PLANETS.includes(s.body));
  const planetCompared = planetStats.reduce((s, x) => s + x.compared, 0);
  const planetOver = planetStats.reduce((s, x) => s + x.overTolerance, 0);
  const rahu = result.stats.find((s) => s.body === "rahu");
  if (rahu && rahu.compared >= 3 && rahu.overTolerance / rahu.compared >= 0.5 && planetOver / Math.max(planetCompared, 1) < 0.1) {
    hints.push(
      "羅睺大多超出容許範圍，但七曜正常：請確認兩邊用的是同一種交點（真實交點或平均交點），兩者可以相差一度多。",
    );
  }

  const hourLike = result.timeOffsetEstimates.filter((t) => {
    const m = Math.abs(t.minutes);
    return [30, 60, 90, 120].some((x) => Math.abs(m - x) <= 3);
  });
  if (hourLike.length > 0) {
    hints.push(
      `有 ${hourLike.length} 張盤的月亮差異，相當於出生時間差了半小時的整數倍（${hourLike
        .slice(0, 5)
        .map((t) => `${t.id}：${t.minutes > 0 ? "+" : ""}${t.minutes.toFixed(0)} 分鐘`)
        .join("、")}）。這通常是時區或日光節約時間的判定不同，請對照 cases.csv 的 utc_offset 欄。`,
    );
  }

  const lagna = result.stats.find((s) => s.body === "lagna");
  if (lagna && lagna.overTolerance > 0 && planetOver === 0) {
    hints.push(
      "只有上升超出容許範圍：上升每 4 秒鐘移動約 1 角分，請確認兩邊輸入的經緯度與時間（含秒）完全相同。",
    );
  }

  if (result.ayanamsaDiffs.length > 0) {
    const worst = Math.max(...result.ayanamsaDiffs.map((a) => Math.abs(a.diffArcsec)));
    if (worst > tolerance) {
      hints.push(`參考軟體的 ayanamsa 與本程式最多相差 ${round(worst)} 角秒，超過容許範圍，行星位置會跟著整體偏移。`);
    }
  }

  if (result.dashaFailures.length > 0 && result.failures.every((f) => f.body !== "moon")) {
    hints.push(
      "月亮位置一致，但 Dasha 結束日期不同：請確認參考軟體的 Dasha 年長度設定。本程式一年以 365.25 天計。",
    );
  }
  return hints;
}
