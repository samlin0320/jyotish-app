// SPDX-License-Identifier: AGPL-3.0-only
// 從參考軟體的文字輸出（匯出檔，或從畫面複製貼上的文字）擷取各項黃經，填進參考值表格。
// 不綁定特定軟體：只要每一項是「名稱在行首、後面跟著黃經」就認得。
// 原則與手動填表相同：認不出來就留白並回報，不猜。
import { BODIES, REFERENCE_COLUMNS, type Body } from "./compare";
import { parseGraha, signIndex } from "./parse";

export interface ImportedValue {
  /** 0 到 360 */
  degrees: number;
  /** 來源只寫到角分時為 "minute" */
  precision: "second" | "minute";
  /** 寫進 reference.csv 的文字 */
  text: string;
  /** 來源所在的行 */
  line: string;
}

export type ImportField = Body | "ayanamsa";

export interface ImportedCase {
  id: string;
  values: Partial<Record<ImportField, ImportedValue>>;
  /** 同一項在文字中出現兩次且數值不同：採用第一次出現的值 */
  conflicts: { field: ImportField; kept: string; ignored: string }[];
}

interface Token {
  text: string;
  isNumber: boolean;
  start: number;
  end: number;
}

function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  for (const m of line.matchAll(/\p{L}+|\d+(?:\.\d+)?/gu)) {
    tokens.push({ text: m[0], isNumber: /^\d/.test(m[0]), start: m.index, end: m.index + m[0].length });
  }
  return tokens;
}

const LAGNA_NAMES = new Set(["lagna", "lagnam", "ascendant", "asc", "as", "上升", "上升點", "命宮"]);
// 單一個中文字（日、月、火…）太容易跟其他文字混淆，匯入時不當成名稱
const SINGLE_HAN = /^\p{Script=Han}$/u;

function bodyOf(word: string): Body | null {
  if (LAGNA_NAMES.has(word.toLowerCase())) return "lagna";
  if (SINGLE_HAN.test(word)) return null;
  const graha = parseGraha(word);
  return graha?.ok ? graha.value : null;
}

const SIGN_ABBR = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];
/** 整數部分補成兩位：3 → 03、3.15 → 03.15 */
function pad(text: string): string {
  const [whole, fraction] = text.split(".");
  return whole.padStart(2, "0") + (fraction ? `.${fraction}` : "");
}

/**
 * 第三個數字要不要當成「秒」。後面常常還接著別的欄位（例如 Pada 的數字），所以只有在寫法明確時才算：
 * 後面緊跟著秒的記號，或者與「分」之間只隔一個冒號或連字號（16:27:03、16-27-03）。
 */
function isSeconds(line: string, minute: Token, candidate: Token | undefined): candidate is Token {
  if (!candidate || !candidate.isNumber || Number(candidate.text) >= 60) return false;
  const between = line.slice(minute.end, candidate.start);
  if (between === ":" || between === "-") return true;
  return /^\s*(?:["″”秒]|'')/.test(line.slice(candidate.end));
}

interface Reading {
  sign: number | null;
  degree: Token;
  minute: Token;
  second: Token | null;
}

function build(line: string, reading: Reading): ImportedValue | null {
  const deg = Number(reading.degree.text);
  const min = Number(reading.minute.text);
  const sec = reading.second ? Number(reading.second.text) : 0;
  if (!Number.isInteger(deg) || !Number.isInteger(min) || min >= 60 || sec >= 60) return null;
  if (reading.sign === null ? deg >= 360 : deg >= 30) return null;
  const amount = deg + min / 60 + sec / 3600;
  const dms = `${String(deg).padStart(2, "0")}°${pad(reading.minute.text)}'${reading.second ? `${pad(reading.second.text)}"` : ""}`;
  return {
    degrees: reading.sign === null ? amount : reading.sign * 30 + amount,
    precision: reading.second ? "second" : "minute",
    text: reading.sign === null ? dms : `${SIGN_ABBR[reading.sign]} ${dms}`,
    line: line.trim(),
  };
}

/** 從 tokens[from] 開始讀一個黃經。requireSign 為 true 時，沒有星座名稱的寫法一律不收 */
function readLongitude(line: string, tokens: Token[], from: number, requireSign: boolean): ImportedValue | null {
  const [a, b, c, d] = tokens.slice(from, from + 4);
  if (!a || !b) return null;
  const second = (minute: Token, candidate: Token | undefined) => (isSeconds(line, minute, candidate) ? candidate : null);

  // 16 Ta 27' 03"
  if (a.isNumber && !b.isNumber && c?.isNumber && signIndex(b.text) >= 0) {
    return build(line, { sign: signIndex(b.text), degree: a, minute: c, second: second(c, d) });
  }
  // Ta 16°27'03"
  if (!a.isNumber && b.isNumber && c?.isNumber && signIndex(a.text) >= 0) {
    return build(line, { sign: signIndex(a.text), degree: b, minute: c, second: second(c, d) });
  }
  if (a.isNumber && b.isNumber) {
    const sec = second(b, c);
    const after = sec ? d : c;
    // 16°27'03" Taurus
    if (after && !after.isNumber && signIndex(after.text) >= 0) {
      return build(line, { sign: signIndex(after.text), degree: a, minute: b, second: sec });
    }
    // 46°27'03"：沒有星座名稱，必須有度的記號才收，免得把其他表格的數字當成黃經
    if (!requireSign || /^\s*[°º度]/.test(line.slice(a.end))) {
      return build(line, { sign: null, degree: a, minute: b, second: sec });
    }
  }
  return null;
}

function isAyanamsaLabel(word: string): boolean {
  const plain = word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return /^ayanamsh?am?$/.test(plain) || word === "歲差";
}
/** 名稱之後、黃經之前，最多可以隔幾個不相干的字（例如逆行記號、軟體附註的代號） */
const MAX_NOISE_WORDS = 3;

function readLine(line: string): { field: ImportField; value: ImportedValue } | null {
  const tokens = tokenize(line);
  if (tokens.length < 3) return null;

  // Ayanamsa：標籤在前三個字之內，後面接度分秒
  const label = tokens.slice(0, 3).findIndex((t) => !t.isNumber && isAyanamsaLabel(t.text));
  if (label >= 0) {
    const first = tokens.findIndex((t, i) => i > label && t.isNumber);
    const value = first >= 0 ? readLongitude(line, tokens, first, false) : null;
    return value && value.degrees < 40 ? { field: "ayanamsa", value } : null;
  }

  if (tokens[0].isNumber) return null;
  const body = bodyOf(tokens[0].text);
  if (!body) return null;
  // 跳過名稱後面不相干的字，直到遇到數字或星座名稱
  let from = 1;
  while (from < tokens.length && !tokens[from].isNumber && signIndex(tokens[from].text) < 0) from++;
  if (from - 1 > MAX_NOISE_WORDS) return null;
  const value = readLongitude(line, tokens, from, true);
  return value ? { field: body, value } : null;
}

/** 從一張盤的文字擷取數值 */
export function extractValues(id: string, text: string): ImportedCase {
  const result: ImportedCase = { id, values: {}, conflicts: [] };
  for (const line of text.split(/\r?\n/)) {
    const hit = readLine(line);
    if (!hit) continue;
    const existing = result.values[hit.field];
    if (!existing) result.values[hit.field] = hit.value;
    else if (Math.abs(existing.degrees - hit.value.degrees) > 1 / 3600) {
      result.conflicts.push({ field: hit.field, kept: existing.line, ignored: hit.value.line });
    }
  }
  return result;
}

const ID_IN_NAME = /(?:^|[^A-Za-z0-9])(C\d{3})(?![0-9])/i;
const ID_LINE = /^[\s#=\-*[(【]*(C\d{3})[\s\])】=\-*:：]*$/i;

export interface TextSource {
  name: string;
  text: string;
}

export interface SplitResult {
  /** 每個案例編號對應的文字 */
  blocks: Map<string, string>;
  /** 檔名與內容都看不出是哪一張盤的檔案 */
  unassigned: string[];
  /** 同一個編號出現在不只一處 */
  duplicates: string[];
}

/**
 * 把檔案內容分配給各張盤。兩種放法都可以：
 * - 一張盤一個檔案，檔名帶編號（C001.txt、jhora-C001.txt）
 * - 多張盤放在同一個檔案，每張盤之前有一行只寫編號（C001）
 */
export function splitByCase(sources: TextSource[]): SplitResult {
  const blocks = new Map<string, string>();
  const unassigned: string[] = [];
  const duplicates = new Set<string>();
  for (const source of sources) {
    let current = ID_IN_NAME.exec(source.name)?.[1].toUpperCase() ?? null;
    let buffer: string[] = [];
    let assignedAny = false;
    const flush = () => {
      if (current === null || buffer.every((l) => l.trim() === "")) return;
      assignedAny = true;
      if (blocks.has(current)) duplicates.add(current);
      blocks.set(current, `${blocks.get(current) ?? ""}${buffer.join("\n")}\n`);
    };
    for (const line of source.text.split(/\r?\n/)) {
      const marker = ID_LINE.exec(line);
      if (marker) {
        flush();
        current = marker[1].toUpperCase();
        buffer = [];
      } else buffer.push(line);
    }
    flush();
    if (!assignedAny) unassigned.push(source.name);
  }
  return { blocks, unassigned, duplicates: [...duplicates].sort() };
}

export interface MergeStats {
  /** 這次寫進表格的格數 */
  filled: number;
  /** 表格裡已經有值、與匯入值不同，因而保留原值的格子 */
  kept: { id: string; column: string; existing: string; imported: string }[];
  /** 以 overwrite 蓋掉的格數 */
  overwritten: number;
}

/**
 * 把匯入的值併進參考值表格。預設不動已經填好的格子（那可能是你手動確認過的值），
 * overwrite 為 true 時才以匯入值取代。表格中其他欄位（Dasha、備註等）原樣保留。
 */
export function mergeReference(
  existing: Record<string, string>[],
  caseIds: string[],
  imported: ImportedCase[],
  overwrite: boolean,
): { header: string[]; rows: string[][]; stats: MergeStats } {
  const header: string[] = [...REFERENCE_COLUMNS];
  for (const record of existing) for (const key of Object.keys(record)) if (!header.includes(key)) header.push(key);

  const byId = new Map<string, Record<string, string>>();
  for (const record of existing) if (record.id && !byId.has(record.id)) byId.set(record.id, { ...record });
  const order = [...caseIds, ...[...byId.keys()].filter((id) => !caseIds.includes(id))];

  const stats: MergeStats = { filled: 0, kept: [], overwritten: 0 };
  for (const item of imported) {
    const record = byId.get(item.id) ?? { id: item.id };
    byId.set(item.id, record);
    for (const field of [...BODIES, "ayanamsa"] as ImportField[]) {
      const value = item.values[field];
      if (!value) continue;
      const before = (record[field] ?? "").trim();
      if (before === "") {
        record[field] = value.text;
        stats.filled++;
      } else if (before !== value.text) {
        if (overwrite) {
          record[field] = value.text;
          stats.overwritten++;
        } else stats.kept.push({ id: item.id, column: field, existing: before, imported: value.text });
      }
    }
  }
  const rows = order.map((id) => header.map((column) => (column === "id" ? id : (byId.get(id)?.[column] ?? ""))));
  return { header, rows, stats };
}

/** 讀取文字檔的位元組：UTF-8、UTF-16（記事本的「Unicode」）或 Big5 */
export function decodeTextBytes(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  } catch {
    return new TextDecoder("big5").decode(bytes);
  }
}
