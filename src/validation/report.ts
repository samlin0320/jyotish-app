// SPDX-License-Identifier: AGPL-3.0-only
// 把比對結果寫成 Markdown 報告。
import type { GrahaId } from "@/core/types";
import { GRAHA_ZH, NAKSHATRA_SANSKRIT } from "@/lib/names";
import type { Body, CompareResult, ValueDiff } from "./compare";
import { formatOffset, formatSignDms } from "./ours";

const BODY_ZH: Record<Body, string> = { lagna: "上升", ...GRAHA_ZH };

const VERDICT_ZH: Record<CompareResult["verdict"], string> = {
  empty: "尚未填入任何參考值",
  incomplete: "已填的部分全部通過，但還沒填完，不能算驗算完成",
  fail: "未通過",
  pass: "通過",
};

export interface ReportContext {
  referenceFile: string;
  referenceEncoding: string;
  node: "true" | "mean";
  engineVersion: string;
  ephemeris: string;
  /** 報告產生時間，由呼叫端傳入 */
  generatedAt: string;
}

function arcsec(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "+";
  if (abs >= 3600) return `${sign}${(abs / 3600).toFixed(2)}°`;
  if (abs >= 60) return `${sign}${(abs / 60).toFixed(1)}′`;
  return `${sign}${abs.toFixed(1)}″`;
}

function unsigned(value: number): string {
  return arcsec(value).slice(1);
}

function table(header: string[], rows: (string | number)[][]): string {
  const line = (cells: (string | number)[]) => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

function diffRow(d: ValueDiff): (string | number)[] {
  return [
    d.id,
    BODY_ZH[d.body],
    formatSignDms(d.ours),
    formatSignDms(d.reference),
    arcsec(d.diffArcsec),
    d.signDiffers ? "是" : "",
  ];
}

const LIST_LIMIT = 60;

function limited<T>(items: T[]): { shown: T[]; note: string } {
  if (items.length <= LIST_LIMIT) return { shown: items, note: "" };
  return { shown: items.slice(0, LIST_LIMIT), note: `\n\n（共 ${items.length} 筆，只列出前 ${LIST_LIMIT} 筆。）` };
}

export function renderReport(result: CompareResult, context: ReportContext): string {
  const { options } = result;
  const out: string[] = [];
  out.push("# 命盤計算比對報告", "");
  out.push(`**結論：${VERDICT_ZH[result.verdict]}**`, "");
  out.push(
    table(
      ["項目", "內容"],
      [
        ["產生時間", context.generatedAt],
        ["參考值檔案", `${context.referenceFile}（${context.referenceEncoding}）`],
        ["計算核心版本", context.engineVersion],
        ["星曆", context.ephemeris],
        ["交點", context.node === "true" ? "真實交點" : "平均交點"],
        ["容許範圍", `黃經 ${options.toleranceArcsec} 角秒；Dasha 結束日 ${options.dashaToleranceDays} 天`],
        ["已填入資料的盤", `${result.casesStarted} / ${options.expectedCases}`],
        ["九項黃經都填完的盤", `${result.casesComplete} / ${options.expectedCases}`],
        ["已比對 Dasha 結束日的盤", `${result.dashaCompared} / ${options.expectedCases}`],
        ["已比對的黃經數值", result.valuesCompared],
        ["超出容許範圍的黃經", result.failures.length],
        ["超出容許範圍的 Dasha 結束日", result.dashaFailures.length],
      ],
    ),
    "",
  );
  out.push(
    "這份報告只說明本程式與你提供的參考值之間的差異。參考值是否正確、是否正確輸入參考軟體，這個工具無從判斷。",
    "",
  );

  if (result.hints.length > 0) {
    out.push("## 可能的原因", "", "以下是依差異的型態推測的，不是結論：", "");
    for (const hint of result.hints) out.push(`- ${hint}`);
    out.push("");
  }

  if (result.parseErrors.length > 0) {
    const { shown, note } = limited(result.parseErrors);
    out.push("## 看不懂的參考值", "", "這些格子沒有納入比對，請修正後重新執行：", "");
    out.push(table(["案例", "欄位", "問題"], shown.map((e) => [e.id, e.column, e.message])) + note, "");
  }
  if (result.unknownIds.length > 0) {
    out.push("## 不認得的案例編號", "", result.unknownIds.join("、"), "");
  }
  if (result.duplicateIds.length > 0) {
    out.push("## 重複的案例編號", "", `只採用第一次出現的那一列：${result.duplicateIds.join("、")}`, "");
  }

  if (result.stats.length > 0) {
    out.push("## 各項黃經的差異", "");
    out.push(
      table(
        ["項目", "已比對", "平均差", "最大差", "超出容許範圍"],
        result.stats.map((s) => [
          BODY_ZH[s.body],
          s.compared,
          unsigned(s.meanAbsArcsec),
          unsigned(s.maxAbsArcsec),
          s.overTolerance,
        ]),
      ),
      "",
    );
  }

  if (result.failures.length > 0) {
    const { shown, note } = limited(result.failures);
    out.push("## 超出容許範圍的黃經", "", "差異為參考值減本程式的值，由大到小排列。", "");
    out.push(table(["案例", "項目", "本程式", "參考值", "差異", "跨星座"], shown.map(diffRow)) + note, "");
  }

  if (result.timeOffsetEstimates.length > 0) {
    const { shown, note } = limited(result.timeOffsetEstimates);
    out.push(
      "## 月亮差異換算成時間",
      "",
      "月亮每天移動約 13 度，所以月亮的差異可以換算成「兩邊的出生時刻差了多久」。正值表示參考軟體用的時刻比較晚。",
      "",
    );
    out.push(table(["案例", "相當於"], shown.map((t) => [t.id, `${t.minutes > 0 ? "+" : "−"}${Math.abs(t.minutes).toFixed(1)} 分鐘`])) + note, "");
  }

  if (result.offsetMismatches.length > 0) {
    const { shown, note } = limited(result.offsetMismatches);
    out.push("## UTC 時差不同", "", "兩邊對這個時間、地點採用的時差不一樣，行星位置的差異多半由此而來。", "");
    out.push(
      table(
        ["案例", "本程式", "參考軟體"],
        shown.map((o) => [o.id, formatOffset(o.ours), formatOffset(o.reference)]),
      ) + note,
      "",
    );
  }

  if (result.signCrossings.length > 0) {
    const { shown, note } = limited(result.signCrossings);
    out.push(
      "## 在容許範圍內，但落在不同星座",
      "",
      "差異很小，只是剛好在星座交界的兩側。這不算未通過，但這些盤的宮位與分盤會跟參考軟體不同，值得留意。",
      "",
    );
    out.push(table(["案例", "項目", "本程式", "參考值", "差異", "跨星座"], shown.map(diffRow)) + note, "");
  }

  const nak = (i: number) => `${i + 1} ${NAKSHATRA_SANSKRIT[i]}`;
  if (result.nakshatraMismatches.length > 0) {
    out.push("## 月宿不同", "");
    out.push(table(["案例", "本程式", "參考值"], result.nakshatraMismatches.map((m) => [m.id, nak(m.ours), nak(m.reference)])), "");
  }
  if (result.padaMismatches.length > 0) {
    out.push("## 月亮的 Pada 不同", "");
    out.push(table(["案例", "本程式", "參考值"], result.padaMismatches.map((m) => [m.id, m.ours, m.reference])), "");
  }
  const lord = (g: GrahaId) => GRAHA_ZH[g];
  if (result.dashaLordMismatches.length > 0) {
    out.push("## 出生時的 Mahadasha 主星不同", "");
    out.push(table(["案例", "本程式", "參考值"], result.dashaLordMismatches.map((m) => [m.id, lord(m.ours), lord(m.reference)])), "");
  }
  if (result.dashaFailures.length > 0) {
    const sorted = [...result.dashaFailures].sort((a, b) => Math.abs(b.diffDays) - Math.abs(a.diffDays));
    const { shown, note } = limited(sorted);
    out.push("## Dasha 結束日超出容許範圍", "", "差異為參考值減本程式的值。", "");
    out.push(table(["案例", "差異（天）"], shown.map((d) => [d.id, d.diffDays > 0 ? `+${d.diffDays}` : `−${Math.abs(d.diffDays)}`])) + note, "");
  }
  if (result.ayanamsaDiffs.length > 0) {
    const worst = result.ayanamsaDiffs.reduce((a, b) => (Math.abs(b.diffArcsec) > Math.abs(a.diffArcsec) ? b : a));
    out.push("## Ayanamsa", "", `已比對 ${result.ayanamsaDiffs.length} 張盤，差異最大的是 ${worst.id}：${arcsec(worst.diffArcsec)}。`, "");
  }

  return `${out.join("\n").trimEnd()}\n`;
}

/** 印在終端機上的簡短摘要 */
export function renderSummary(result: CompareResult): string {
  const lines = [
    `結論：${VERDICT_ZH[result.verdict]}`,
    `已填入資料的盤：${result.casesStarted} / ${result.options.expectedCases}（九項黃經都填完：${result.casesComplete}）`,
    `已比對的黃經數值：${result.valuesCompared}，超出容許範圍：${result.failures.length}`,
    `已比對的 Dasha 結束日：${result.dashaCompared}，超出容許範圍：${result.dashaFailures.length}`,
  ];
  if (result.parseErrors.length > 0) lines.push(`看不懂的參考值：${result.parseErrors.length} 格`);
  for (const hint of result.hints) lines.push(`提示：${hint}`);
  return lines.join("\n");
}
