// SPDX-License-Identifier: AGPL-3.0-only
// 最小的 CSV 讀寫。支援引號、欄位內的逗號與換行、CRLF，以及開頭的 BOM。

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

/** 第一列當欄名，回傳每一列的「欄名 → 值」 */
export function parseCsvRecords(text: string): Record<string, string>[] {
  const [header, ...body] = parseCsv(text);
  if (!header) return [];
  const names = header.map((h) => h.trim());
  return body.map((cells) => Object.fromEntries(names.map((name, i) => [name, (cells[i] ?? "").trim()])));
}

const BOM = String.fromCharCode(0xfeff);

function escapeCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** 輸出時加上 BOM，Excel 才會把檔案當成 UTF-8 開啟 */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [header, ...rows].map((cells) => cells.map((c) => escapeCell(c == null ? "" : String(c))).join(","));
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

/** 讀取 CSV 檔的位元組：先當 UTF-8，不是的話當 Big5（Excel 在繁體中文 Windows 另存 CSV 的預設編碼） */
export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: "utf-8" | "big5" } {
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("big5").decode(bytes), encoding: "big5" };
  }
}
