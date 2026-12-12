// SPDX-License-Identifier: AGPL-3.0-only
// 比對驗證工具的指令入口（在 Node 執行，不在瀏覽器）。由 scripts/validation.mjs 載入。
//   export  ：產生案例清單、本程式的計算結果，以及待填的參考值表格
//   compare ：讀取填好的參考值，與本程式的結果比對，寫出報告
import "@/core/testing/setup";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ENGINE_VERSION } from "@/core/constants";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { NodeType } from "@/core/types";
import { buildCases } from "./cases";
import { compare, DEFAULT_OPTIONS, REQUIRED_BODIES } from "./compare";
import { decodeTextBytes, extractValues, mergeReference, splitByCase, type ImportField } from "./importText";
import { decodeCsvBytes, parseCsvRecords, toCsv } from "./csv";
import { casesTable, computeCases, oursTable, referenceTemplateTable, toOursRow, type Table } from "./ours";
import { runReference, writeExampleExport } from "./referenceCommand";
import { renderReport, renderSummary } from "./report";

const USAGE = `用法：
  npm run validate:export
      產生 validation/cases.csv（要輸入參考軟體的資料）、validation/ours.csv（本程式的結果），
      以及待填的 validation/reference.csv。已經存在的 reference.csv 不會被覆寫。

  npm run validate:import -- [資料夾或檔案] [--overwrite]
      從參考軟體的文字輸出擷取各項黃經，填進 validation/reference.csv。
      預設讀取 validation/exports/ 資料夾：一張盤一個檔案，檔名帶案例編號（例如 C001.txt）。
      已經填好的格子不會更動；加上 --overwrite 才會以匯入值取代（會先備份）。

  npm run validate:reference -- <匯出檔.json> [選項]
      讀取參考系統依 validation/reference-system-export.md 匯出的計算結果，用同樣的輸入重算並比對。
      報告寫在 validation/private/report-reference.md。選項同 compare（--node、--tolerance、--dasha-days）。

  npm run validate:compare -- [參考值檔案] [選項]
      比對並寫出 validation/report.md。參考值檔案預設為 validation/reference.csv。
      --node true|mean     參考軟體用的交點，預設 true（真實交點）
      --tolerance <角秒>   黃經的容許差異，預設 60
      --dasha-days <天>    Dasha 結束日的容許差異，預設 1
      --strict             沒填完也視為失敗（結束代碼 1）
`;

interface Io {
  cwd: string;
  log: (text: string) => void;
  error: (text: string) => void;
}

function writeTable(file: string, table: Table): void {
  writeFileSync(file, toCsv(table.header, table.rows), "utf8");
}

async function runExport(io: Io): Promise<number> {
  const dir = path.join(io.cwd, "validation");
  mkdirSync(dir, { recursive: true });
  const eph = await createSwissEphemeris();
  const computed = computeCases(buildCases(), eph);

  writeTable(path.join(dir, "cases.csv"), casesTable(computed));
  writeTable(path.join(dir, "ours.csv"), oursTable(computed));
  writeTable(path.join(dir, "reference-template.csv"), referenceTemplateTable(computed));
  const reference = path.join(dir, "reference.csv");
  const created = !existsSync(reference);
  if (created) writeTable(reference, referenceTemplateTable(computed));
  // 兩張示範盤：基準盤，以及一張在臺灣夏令時間內的盤
  const samples = [computed[0], computed.find((c) => c.case.category === "臺灣夏令時間") ?? computed[1]];
  writeExampleExport(path.join(dir, "reference-export.example.json"), samples);

  const warned = computed.filter((c) => c.chart.meta.warnings.length > 0).length;
  io.log(`已算出 ${computed.length} 張盤（計算核心 ${ENGINE_VERSION}，${computed[0].chart.meta.ephemerisVersion}）。`);
  io.log(`其中 ${warned} 張有提醒事項（例如上升或月亮接近交界），詳見 ours.csv 的 warnings 欄。`);
  io.log("已寫出：");
  io.log("  validation/cases.csv               要輸入參考軟體的出生資料");
  io.log("  validation/ours.csv                本程式的計算結果");
  io.log("  validation/reference-template.csv  空白的參考值表格");
  io.log("  validation/reference-export.example.json  參考系統匯出檔的格式範例");
  io.log(
    created
      ? "  validation/reference.csv           待填的參考值表格（請把參考軟體的數值填在這裡）"
      : "  validation/reference.csv 已經存在，沒有更動。",
  );
  return 0;
}

interface CompareArgs {
  file: string;
  node: NodeType;
  tolerance: number;
  dashaDays: number;
  strict: boolean;
}

function parseCompareArgs(args: string[]): CompareArgs | string {
  const parsed: CompareArgs = {
    file: path.join("validation", "reference.csv"),
    node: "true",
    tolerance: DEFAULT_OPTIONS.toleranceArcsec,
    dashaDays: DEFAULT_OPTIONS.dashaToleranceDays,
    strict: false,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--strict") parsed.strict = true;
    else if (arg === "--node") {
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

/** 專案內的檔案顯示相對路徑，專案外的顯示完整路徑 */
function displayPath(cwd: string, file: string): string {
  const relative = path.relative(cwd, file);
  const inside = !relative.startsWith("..") && !path.isAbsolute(relative);
  return (inside ? relative : file).replaceAll("\\", "/");
}

async function runCompare(args: string[], io: Io): Promise<number> {
  const parsed = parseCompareArgs(args);
  if (typeof parsed === "string") {
    io.error(parsed);
    return 2;
  }
  const file = path.resolve(io.cwd, parsed.file);
  if (!existsSync(file)) {
    io.error(`找不到參考值檔案：${file}\n請先執行 npm run validate:export，再把參考軟體的數值填進 validation/reference.csv。`);
    return 2;
  }
  const { text, encoding } = decodeCsvBytes(readFileSync(file));
  const records = parseCsvRecords(text);
  if (records.length > 0 && !("id" in records[0])) {
    io.error("參考值檔案的第一列必須是欄名，而且要有 id 欄。請以 validation/reference-template.csv 為範本。");
    return 2;
  }

  const eph = await createSwissEphemeris();
  const cases = buildCases();
  const computed = computeCases(cases, eph);
  const ours = computed.map((c) => toOursRow(c, parsed.node));
  const result = compare(ours, records, {
    toleranceArcsec: parsed.tolerance,
    dashaToleranceDays: parsed.dashaDays,
    expectedCases: cases.length,
  });

  const meta = computed[0].chart.meta;
  const report = renderReport(result, {
    referenceFile: displayPath(io.cwd, file),
    referenceEncoding: encoding === "utf-8" ? "UTF-8" : "Big5",
    node: parsed.node,
    engineVersion: ENGINE_VERSION,
    ephemeris: `${meta.ephemeris} ${meta.ephemerisVersion}`,
    generatedAt: new Date().toISOString(),
  });
  const reportFile = path.join(io.cwd, "validation", "report.md");
  mkdirSync(path.dirname(reportFile), { recursive: true });
  writeFileSync(reportFile, report, "utf8");

  io.log(renderSummary(result));
  io.log("完整報告：validation/report.md");
  if (result.verdict === "pass") return 0;
  if (result.verdict === "fail") return 1;
  return parsed.strict ? 1 : 0;
}

const REQUIRED_FIELDS: ImportField[] = [...REQUIRED_BODIES];

function runImport(args: string[], io: Io): number {
  let source = path.join("validation", "exports");
  let overwrite = false;
  for (const arg of args) {
    if (arg === "--overwrite") overwrite = true;
    else if (arg.startsWith("--")) {
      io.error(`不認得的選項：${arg}`);
      return 2;
    } else source = arg;
  }
  const target = path.resolve(io.cwd, source);
  if (!existsSync(target)) {
    io.error(
      `找不到 ${displayPath(io.cwd, target)}。\n請建立這個資料夾，把參考軟體的文字輸出放進去：一張盤一個檔案，檔名帶案例編號（例如 C001.txt）。`,
    );
    return 2;
  }
  const files = statSync(target).isDirectory()
    ? readdirSync(target)
        .filter((name) => !/^readme/i.test(name) && statSync(path.join(target, name)).isFile())
        .sort()
        .map((name) => path.join(target, name))
    : [target];
  if (files.length === 0) {
    io.error(`${displayPath(io.cwd, target)} 裡沒有檔案。`);
    return 2;
  }

  const sources = files.map((file) => ({ name: path.basename(file), text: decodeTextBytes(readFileSync(file)) }));
  const split = splitByCase(sources);
  const caseIds = buildCases().map((c) => c.id);
  const unknown = [...split.blocks.keys()].filter((id) => !caseIds.includes(id)).sort();
  const imported = [...split.blocks]
    .filter(([id]) => caseIds.includes(id))
    .map(([id, text]) => extractValues(id, text))
    .sort((a, b) => a.id.localeCompare(b.id));

  const referenceFile = path.join(io.cwd, "validation", "reference.csv");
  const existing = existsSync(referenceFile) ? parseCsvRecords(decodeCsvBytes(readFileSync(referenceFile)).text) : [];
  const merged = mergeReference(existing, caseIds, imported, overwrite);
  const changed = merged.stats.filled + merged.stats.overwritten > 0;
  if (changed) {
    mkdirSync(path.dirname(referenceFile), { recursive: true });
    // 取代既有的值之前先留一份備份
    if (merged.stats.overwritten > 0) copyFileSync(referenceFile, `${referenceFile}.bak`);
    writeFileSync(referenceFile, toCsv(merged.header, merged.rows), "utf8");
  }

  const complete = imported.filter((c) => REQUIRED_FIELDS.every((f) => c.values[f]));
  const partial = imported.filter((c) => !REQUIRED_FIELDS.every((f) => c.values[f]));
  const allValues = imported.flatMap((c) => Object.values(c.values));
  const minuteOnly = allValues.filter((v) => v.precision === "minute").length;
  const conflicts = imported.flatMap((c) => c.conflicts.map((x) => ({ id: c.id, ...x })));

  io.log(`讀了 ${files.length} 個檔案，認出 ${imported.length} 張盤、${allValues.length} 個數值。`);
  io.log(`九項黃經都認出來的盤：${complete.length}；只認出一部分的盤：${partial.length}。`);
  io.log(
    changed
      ? `已寫進 validation/reference.csv：新填 ${merged.stats.filled} 格${merged.stats.overwritten ? `，取代 ${merged.stats.overwritten} 格（原檔備份為 reference.csv.bak）` : ""}。`
      : "validation/reference.csv 沒有更動。",
  );
  const limit = 15;
  const list = (items: string[]) => items.slice(0, limit).join("\n") + (items.length > limit ? `\n  …其餘 ${items.length - limit} 項` : "");
  if (partial.length > 0) {
    io.log("\n沒有認全的盤（列出缺少的項目）：");
    io.log(list(partial.map((c) => `  ${c.id}：${REQUIRED_FIELDS.filter((f) => !c.values[f]).join("、")}`)));
  }
  if (minuteOnly > 0) {
    io.log(`\n有 ${minuteOnly} 個數值只讀到角分（來源沒有寫秒，或秒的寫法認不出來）。這會讓差異多出最多 1 角分，可能造成誤判。`);
  }
  if (conflicts.length > 0) {
    io.log("\n同一項在同一張盤的文字中出現不同的值，採用先出現的那一個：");
    io.log(list(conflicts.map((c) => `  ${c.id} ${c.field}\n    採用：${c.kept}\n    略過：${c.ignored}`)));
  }
  if (merged.stats.kept.length > 0) {
    io.log(`\n有 ${merged.stats.kept.length} 格已經有不同的值，保留原值沒有取代（加上 --overwrite 才會取代）：`);
    io.log(list(merged.stats.kept.map((k) => `  ${k.id} ${k.column}：原值 ${k.existing}，匯入值 ${k.imported}`)));
  }
  if (split.unassigned.length > 0) {
    io.log("\n看不出是哪一張盤的檔案（檔名要帶案例編號，或在內容裡用單獨一行寫編號）：");
    io.log(list(split.unassigned.map((n) => `  ${n}`)));
  }
  if (split.duplicates.length > 0) io.log(`\n同一個編號出現在不只一處，內容已合併：${split.duplicates.join("、")}`);
  if (unknown.length > 0) io.log(`\n不認得的案例編號：${unknown.join("、")}`);
  io.log("\nDasha 結束日（dasha_end）不在匯入範圍內，仍需手動填寫。接著執行 npm run validate:compare。");
  return imported.length === 0 ? 1 : 0;
}

export async function main(argv: string[], io: Io): Promise<number> {
  const [command, ...rest] = argv;
  if (command === "export") return runExport(io);
  if (command === "import") return runImport(rest, io);
  if (command === "reference") return runReference(rest, io);
  if (command === "compare") return runCompare(rest, io);
  io.log(USAGE);
  return command === undefined || command === "help" || command === "--help" ? 0 : 2;
}
