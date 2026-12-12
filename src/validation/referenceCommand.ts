// SPDX-License-Identifier: AGPL-3.0-only
// 指令：讀取參考系統的匯出檔（JSON），用同樣的輸入重算每一張盤並比對。
// 匯出檔可能含真人的出生資料，所以報告一律寫到 validation/private/（已排除在版本庫之外）。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import tzlookup from "tz-lookup";
import { ENGINE_VERSION } from "@/core/constants";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { NodeType } from "@/core/types";
import { compare, DEFAULT_OPTIONS } from "./compare";
import { decodeTextBytes } from "./importText";
import { formatOffset, type ComputedCase } from "./ours";
import {
  compareDashaSequence,
  computeForExport,
  EXPORT_FORMAT,
  EXPORT_VERSION,
  ianaOffsetMinutes,
  oursRowForExport,
  readReferenceExport,
  referenceRecordForExport,
  toExportChart,
  type DashaSequenceDiff,
  type ExportChart,
  type ReferenceExport,
} from "./referenceExport";
import { renderReport, renderSummary } from "./report";

interface Io {
  cwd: string;
  log: (text: string) => void;
  error: (text: string) => void;
}

/** 表格裡用的顯示名稱：有姓名就帶姓名，方便辨認是哪一張盤 */
function displayIds(charts: ExportChart[]): Map<string, string> {
  const clean = (text: string) => text.replace(/[|\r\n]/g, " ").trim();
  const labels = new Map<string, string>();
  const used = new Set<string>();
  for (const chart of charts) {
    const name = chart.name ? clean(chart.name) : "";
    let label = name ? `${name}·${chart.id.slice(0, 6)}` : chart.id;
    if (used.has(label)) label = name ? `${name}·${chart.id}` : chart.id;
    used.add(label);
    labels.set(chart.id, label);
  }
  return labels;
}

function table(header: string[], rows: (string | number)[][]): string {
  const line = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

const LIST_LIMIT = 60;
function limited<T>(items: T[]): { shown: T[]; note: string } {
  if (items.length <= LIST_LIMIT) return { shown: items, note: "" };
  return { shown: items.slice(0, LIST_LIMIT), note: `\n\n（共 ${items.length} 筆，只列出前 ${LIST_LIMIT} 筆。）` };
}

function parseArgs(args: string[]): { file: string | null; node: NodeType | null; tolerance: number; dashaDays: number } | string {
  const parsed = {
    file: null as string | null,
    node: null as NodeType | null,
    tolerance: DEFAULT_OPTIONS.toleranceArcsec,
    dashaDays: DEFAULT_OPTIONS.dashaToleranceDays,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--node") {
      const value = args[++i];
      if (value !== "true" && value !== "mean") return "--node 只接受 true 或 mean";
      parsed.node = value;
    } else if (arg === "--tolerance" || arg === "--dasha-days") {
      const value = Number(args[++i]);
      if (!Number.isFinite(value) || value < 0) return `${arg} 後面要接一個不小於 0 的數字`;
      if (arg === "--tolerance") parsed.tolerance = value;
      else parsed.dashaDays = value;
    } else if (arg.startsWith("--")) return `不認得的選項：${arg}`;
    else parsed.file = arg;
  }
  return parsed;
}

export async function runReference(args: string[], io: Io): Promise<number> {
  const parsed = parseArgs(args);
  if (typeof parsed === "string") {
    io.error(parsed);
    return 2;
  }
  if (!parsed.file) {
    io.error("請指定參考系統的匯出檔，例如：npm run validate:reference -- validation/private/reference_export.json");
    return 2;
  }
  const file = path.resolve(io.cwd, parsed.file);
  if (!existsSync(file)) {
    io.error(`找不到檔案：${file}`);
    return 2;
  }
  let read;
  try {
    read = readReferenceExport(decodeTextBytes(readFileSync(file)));
  } catch (error) {
    io.error(`讀不進這份匯出檔：${(error as Error).message}\n格式說明見 validation/reference-system-export.md。`);
    return 2;
  }
  const settings = read.export.settings;
  const node = parsed.node ?? settings.node;
  const total = read.charts.length + read.skipped.length;
  if (read.charts.length === 0) {
    io.error(`檔案裡的 ${total} 張盤都無法比對。第一個問題：${read.skipped[0]?.reason ?? "charts 是空的"}`);
    return 2;
  }

  const eph = await createSwissEphemeris();
  const labels = displayIds(read.charts);
  const label = (id: string) => labels.get(id) ?? id;
  const ours = [];
  const records = [];
  const dashaDiffs: DashaSequenceDiff[] = [];
  const offsetDiffs: { id: string; tzId: string; ours: number; theirs: number }[] = [];
  const failed: { id: string; reason: string }[] = [];
  let ephemerisVersion = "";
  for (const chart of read.charts) {
    let facts;
    try {
      facts = computeForExport(chart, node, eph);
    } catch (error) {
      failed.push({ id: label(chart.id), reason: `本程式算不出這張盤：${(error as Error).message}` });
      continue;
    }
    if (!facts.lagna) {
      failed.push({ id: label(chart.id), reason: "本程式沒有算出上升" });
      continue;
    }
    ephemerisVersion = `${facts.meta.ephemeris} ${facts.meta.ephemerisVersion}`;
    const shown = { ...chart, id: label(chart.id) };
    ours.push(oursRowForExport(shown, facts));
    records.push(referenceRecordForExport(shown));
    dashaDiffs.push(...compareDashaSequence(shown, facts, parsed.dashaDays));
    // 另外檢查：本程式依座標與時區資料庫判定的時差，與參考系統採用的是否相同
    try {
      const tzId = tzlookup(chart.input.latitude, chart.input.longitude);
      const mine = ianaOffsetMinutes(chart, tzId);
      if (Math.abs(mine - chart.input.utcOffsetMinutes) > 0.5) {
        offsetDiffs.push({ id: label(chart.id), tzId, ours: mine, theirs: chart.input.utcOffsetMinutes });
      }
    } catch {
      // 座標查不到時區就略過這項檢查
    }
  }

  const result = compare(ours, records, {
    toleranceArcsec: parsed.tolerance,
    dashaToleranceDays: parsed.dashaDays,
    expectedCases: total,
  });
  const notCompared = [...read.skipped.map((s) => ({ id: s.id, reason: s.reason })), ...failed];

  const out: string[] = [
    renderReport(result, {
      referenceFile: file.replaceAll("\\", "/"),
      referenceEncoding: "JSON",
      node,
      engineVersion: ENGINE_VERSION,
      ephemeris: ephemerisVersion,
      generatedAt: new Date().toISOString(),
    }).trimEnd(),
    "",
    "## 參考系統",
    "",
    table(
      ["項目", "內容"],
      [
        ["系統", `${read.export.system ?? "（未填）"}${read.export.systemVersion ? ` ${read.export.systemVersion}` : ""}`],
        ["匯出時間", read.export.exportedAt ?? "（未填）"],
        ["歲差", settings.ayanamsa ?? "（未填）"],
        ["交點", settings.node === "true" ? "真實交點" : "平均交點"],
        ["星曆", settings.ephemeris ?? "（未填）"],
        ["Dasha 一年的天數", settings.dashaYearDays ?? "（未填）"],
        ["檔案中的盤數", total],
      ],
    ),
    "",
    "每張盤都是用匯出檔記載的日期、時間、座標與 UTC 時差重算的，所以這裡比的是計算本身，不受兩邊時區資料庫差異的影響。",
    "",
  ];
  const warnings: string[] = [];
  if (settings.ayanamsa && !/lahiri|chitra/i.test(settings.ayanamsa)) {
    warnings.push(`參考系統的歲差是「${settings.ayanamsa}」，本程式用的是 Lahiri，行星位置會整體偏移。`);
  }
  if (typeof settings.dashaYearDays === "number" && Math.abs(settings.dashaYearDays - 365.25) > 1e-6) {
    warnings.push(`參考系統的 Dasha 一年以 ${settings.dashaYearDays} 天計，本程式以 365.25 天計，Dasha 日期會有系統性的差異。`);
  }
  if (parsed.node && parsed.node !== settings.node) {
    warnings.push(`匯出檔標示的交點是 ${settings.node}，但這次比對以 --node ${parsed.node} 指定。`);
  }
  if (warnings.length > 0) out.push("## 設定上的差異", "", ...warnings.map((w) => `- ${w}`), "");

  if (notCompared.length > 0) {
    const { shown, note } = limited(notCompared);
    out.push("## 沒有納入比對的盤", "", table(["案例", "原因"], shown.map((s) => [s.id, s.reason])) + note, "");
  }
  if (dashaDiffs.length > 0) {
    const { shown, note } = limited(dashaDiffs);
    out.push(
      "## 各段 Mahadasha 的差異",
      "",
      "逐段比對主星與結束日（上方的結論只看出生時所在的那一段）。",
      "",
      table(["案例", "第幾段", "問題"], shown.map((d) => [d.id, d.index, d.problem])) + note,
      "",
    );
  }
  if (offsetDiffs.length > 0) {
    const { shown, note } = limited(offsetDiffs);
    out.push(
      "## 時差判定不同的盤",
      "",
      "這一節不影響上方的結論。它列出的是：同一個日期、時間、座標，本程式依 IANA 時區資料判定的 UTC 時差，與參考系統實際採用的不同。",
      "常見的原因是歷史上的日光節約時間（例如臺灣 1945 到 1979 年間的夏令時間），或者座標不是實際的出生地。",
      "",
      table(
        ["案例", "日期", "時間", "本程式判定的時區", "本程式", "參考系統"],
        shown.map((o) => {
          const chart = read.charts.find((c) => label(c.id) === o.id)!;
          return [o.id, chart.input.date, chart.input.time, o.tzId, formatOffset(o.ours), formatOffset(o.theirs)];
        }),
      ) + note,
      "",
    );
  }
  // 有備註的話，替出現在問題清單裡的盤附上備註，方便辨認
  const flagged = new Set([
    ...result.failures.map((f) => f.id),
    ...result.dashaFailures.map((f) => f.id),
    ...dashaDiffs.map((d) => d.id),
    ...offsetDiffs.map((o) => o.id),
  ]);
  const withRemarks = read.charts.filter((c) => flagged.has(label(c.id)) && c.remarks);
  if (withRemarks.length > 0) {
    const { shown, note } = limited(withRemarks);
    out.push(
      "## 上述案例的備註",
      "",
      table(["案例", "備註"], shown.map((c) => [label(c.id), (c.remarks ?? "").replace(/[|\r\n]/g, " ")])) + note,
      "",
    );
  }

  const reportDir = path.join(io.cwd, "validation", "private");
  mkdirSync(reportDir, { recursive: true });
  const reportFile = path.join(reportDir, "report-reference.md");
  writeFileSync(reportFile, `${out.join("\n").trimEnd()}\n`, "utf8");

  io.log(`參考系統：${read.export.system ?? "（未填）"}，${total} 張盤，其中 ${ours.length} 張納入比對。`);
  io.log(renderSummary(result));
  if (dashaDiffs.length > 0) io.log(`逐段比對 Mahadasha：${dashaDiffs.length} 處不同。`);
  if (offsetDiffs.length > 0) io.log(`時差判定與本程式不同的盤：${offsetDiffs.length} 張（不影響結論，詳見報告）。`);
  for (const w of warnings) io.log(`注意：${w}`);
  io.log("完整報告：validation/private/report-reference.md（這個資料夾不會進版本庫）");
  return result.verdict === "pass" ? 0 : result.verdict === "fail" ? 1 : 0;
}

/** 用本程式的結果產生一份範例匯出檔，讓參考系統的開發者（或 AI）看到確切的格式 */
export function writeExampleExport(file: string, computed: ComputedCase[]): void {
  const example: ReferenceExport = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    system: "範例（由 jyotish-app 的計算核心產生，僅示範格式）",
    systemVersion: ENGINE_VERSION,
    exportedAt: "2026-01-01T00:00:00.000Z",
    settings: {
      zodiac: "sidereal",
      ayanamsa: "Lahiri",
      node: "true",
      houseSystem: "whole-sign",
      ephemeris: `${computed[0].chart.meta.ephemeris} ${computed[0].chart.meta.ephemerisVersion}`,
      dashaYearDays: 365.25,
    },
    charts: computed.map(({ case: c, chart }) => {
      const [date, time] = c.localDateTime.split("T");
      return {
        ...toExportChart(
          c.id,
          {
            date,
            time,
            latitude: Math.round(c.place.latitude * 1e6) / 1e6,
            longitude: Math.round(c.place.longitude * 1e6) / 1e6,
            utcOffsetMinutes: chart.meta.utcOffsetMinutes,
          },
          chart,
        ),
        name: `範例盤 ${c.id}`,
        remarks: c.note,
      };
    }),
  };
  writeFileSync(file, `${JSON.stringify(example, null, 2)}\n`, "utf8");
}
