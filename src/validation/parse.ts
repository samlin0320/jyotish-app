// SPDX-License-Identifier: AGPL-3.0-only
// 解析使用者從參考軟體抄來的值。各家軟體的寫法不同，這裡盡量寬鬆，但遇到看不懂的值一定回報錯誤，不猜。
import type { GrahaId } from "@/core/types";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const fail = (error: string): Parsed<never> => ({ ok: false, error });

/** 去掉大小寫、空白、標點與變音符號，方便比對名稱 */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z\p{Script=Han}]/gu, "");
}

function lookup(table: string[][], token: string): number {
  const key = normalize(token);
  if (!key) return -1;
  return table.findIndex((names) => names.some((n) => normalize(n) === key));
}

// 兩個字母的縮寫採常見寫法（Ar、Ta、Ge、Cn、Le、Vi、Li、Sc、Sg、Cp、Aq、Pi）
const SIGNS: string[][] = [
  ["Aries", "Ari", "Ar", "Mesha", "Mesa", "牡羊", "牡羊座", "白羊", "白羊座"],
  ["Taurus", "Tau", "Ta", "Vrishabha", "Vrisha", "Vrsabha", "金牛", "金牛座"],
  ["Gemini", "Gem", "Ge", "Mithuna", "雙子", "雙子座"],
  ["Cancer", "Can", "Cn", "Karka", "Karkata", "Kataka", "巨蟹", "巨蟹座"],
  ["Leo", "Le", "Simha", "獅子", "獅子座"],
  ["Virgo", "Vir", "Vi", "Kanya", "處女", "處女座"],
  ["Libra", "Lib", "Li", "Tula", "天秤", "天秤座"],
  ["Scorpio", "Sco", "Sc", "Vrishchika", "Vrischika", "Vrscika", "天蠍", "天蠍座"],
  ["Sagittarius", "Sag", "Sg", "Dhanu", "Dhanus", "射手", "射手座", "人馬", "人馬座"],
  ["Capricorn", "Cap", "Cp", "Makara", "摩羯", "摩羯座", "山羊", "山羊座"],
  ["Aquarius", "Aqu", "Aq", "Kumbha", "水瓶", "水瓶座", "寶瓶", "寶瓶座"],
  ["Pisces", "Pis", "Pi", "Meena", "Mina", "雙魚", "雙魚座"],
];

/** 星座名稱或縮寫對應的序號（0 = 牡羊），不認得時回傳 -1 */
export function signIndex(word: string): number {
  return lookup(SIGNS, word);
}

const IGNORED_WORDS = new Set(["r", "rx", "retro", "retrograde", "逆", "逆行", "deg", "d", "m", "s", "min", "sec", "度", "分", "秒"]);

/**
 * 解析黃經，回傳 0 到 360 的度數。接受：
 * - 絕對度數：`46.4512`、`46°27'04"`
 * - 星座加座內度數：`16 Ta 27' 03.15"`、`Ta 16°27'`、`16°27′03″ Taurus`、`金牛 16°27′`、`Vrishabha 16-27-03`
 * 逆行記號（R、(R)、Rx、℞）會被忽略。
 */
export function parseLongitude(raw: string): Parsed<number> | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^[-−]/.test(text)) return fail(`「${text}」是負數，黃經應為 0 到 360`);
  const numbers = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  // 逆行記號與單位字不算星座名稱
  const words = (text.match(/\p{L}+/gu) ?? []).filter(
    (w) => !IGNORED_WORDS.has(w.toLowerCase()),
  );
  if (numbers.length === 0 || numbers.length > 3) return fail(`「${text}」看不出度數`);

  const [deg, min = 0, sec = 0] = numbers;
  if (numbers.length > 1 && !Number.isInteger(deg)) return fail(`「${text}」的度數有小數，後面卻還有分`);
  if (min >= 60 || sec >= 60) return fail(`「${text}」的分或秒超過 60`);
  const amount = deg + min / 60 + sec / 3600;

  if (words.length === 0) {
    if (amount >= 360) return fail(`「${text}」超過 360 度`);
    return ok(amount);
  }
  if (words.length > 1) return fail(`「${text}」有多個文字，看不出是哪個星座`);
  const sign = lookup(SIGNS, words[0]);
  if (sign < 0) return fail(`「${text}」中的「${words[0]}」不是認得的星座名稱`);
  if (amount >= 30) return fail(`「${text}」的座內度數超過 30`);
  return ok(sign * 30 + amount);
}

const NAKSHATRAS: string[][] = [
  ["Ashwini", "Aswini", "Asvini", "Aswi"],
  ["Bharani", "Bhar"],
  ["Krittika", "Krithika", "Kritika", "Karthika", "Krit"],
  ["Rohini", "Rohi"],
  ["Mrigashira", "Mrigasira", "Mrigashirsha", "Mrgasira", "Mrig"],
  ["Ardra", "Aridra", "Arudra", "Ardr"],
  ["Punarvasu", "Puna"],
  ["Pushya", "Pushyami", "Pusya", "Push"],
  ["Ashlesha", "Aslesha", "Aslesa", "Asre", "Ashl"],
  ["Magha", "Makha", "Magh"],
  ["Purva Phalguni", "Poorva Phalguni", "Pubba", "PPha"],
  ["Uttara Phalguni", "Uttaraphalguni", "UPha"],
  ["Hasta", "Hast"],
  ["Chitra", "Chitta", "Citra", "Chit"],
  ["Swati", "Svati", "Swat"],
  ["Vishakha", "Visakha", "Visa", "Vish"],
  ["Anuradha", "Anu", "Anur"],
  ["Jyeshtha", "Jyeshta", "Jyestha", "Jye", "Jyes"],
  ["Mula", "Moola", "Mool"],
  ["Purva Ashadha", "Poorva Ashadha", "Purvashadha", "Poorvashadha", "PSha"],
  ["Uttara Ashadha", "Uttarashadha", "USha"],
  ["Shravana", "Sravana", "Sravanam", "Srav", "Shra"],
  ["Dhanishta", "Dhanishtha", "Dhanista", "Sravishta", "Dhan"],
  ["Shatabhisha", "Satabhisha", "Shatabhishak", "Satabhisham", "Sata", "Shat"],
  ["Purva Bhadrapada", "Poorva Bhadrapada", "Poorvabhadra", "Purvabhadra", "PBha"],
  ["Uttara Bhadrapada", "Uttarabhadra", "UBha"],
  ["Revati", "Reva"],
];

/** 月宿：1 到 27 的序號或名稱，回傳 0 到 26 */
export function parseNakshatra(raw: string): Parsed<number> | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    return n >= 1 && n <= 27 ? ok(n - 1) : fail(`月宿序號「${text}」應為 1 到 27`);
  }
  const index = lookup(NAKSHATRAS, text);
  return index >= 0 ? ok(index) : fail(`認不出月宿名稱「${text}」，請改填 1 到 27 的序號`);
}

export function parsePada(raw: string): Parsed<number> | null {
  const text = raw.trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? ok(n) : fail(`Pada「${text}」應為 1 到 4`);
}

const GRAHA_NAMES: [GrahaId, string[]][] = [
  ["sun", ["Sun", "Su", "Surya", "Ravi", "太陽", "日"]],
  ["moon", ["Moon", "Mo", "Chandra", "月亮", "月"]],
  ["mars", ["Mars", "Mar", "Ma", "Mangala", "Mangal", "Kuja", "火星", "火"]],
  ["mercury", ["Mercury", "Mer", "Me", "Budha", "Budh", "水星", "水"]],
  ["jupiter", ["Jupiter", "Jup", "Ju", "Guru", "Brihaspati", "木星", "木"]],
  ["venus", ["Venus", "Ven", "Ve", "Shukra", "Sukra", "金星", "金"]],
  ["saturn", ["Saturn", "Sat", "Sa", "Shani", "Sani", "土星", "土"]],
  ["rahu", ["Rahu", "Rah", "Ra", "羅睺", "羅"]],
  ["ketu", ["Ketu", "Ket", "Ke", "計都", "計"]],
];

export function parseGraha(raw: string): Parsed<GrahaId> | null {
  const text = raw.trim();
  if (!text) return null;
  const index = lookup(
    GRAHA_NAMES.map(([, names]) => names),
    text,
  );
  return index >= 0 ? ok(GRAHA_NAMES[index][0]) : fail(`認不出星的名稱「${text}」`);
}

/** 日期：YYYY-MM-DD 或 YYYY/M/D（Excel 會自動改成後者）。回傳從 1970-01-01 起算的日數 */
export function parseDate(raw: string): Parsed<number> | null {
  const text = raw.trim();
  if (!text) return null;
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (!m) return fail(`日期「${text}」請寫成 YYYY-MM-DD`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return fail(`日期「${text}」不存在`);
  }
  return ok(Math.round(ms / 86_400_000));
}

/** UTC 時差：`+08:00`、`8`、`-5:30`、`UTC+9`、`5.5`。回傳分鐘數 */
export function parseOffset(raw: string): Parsed<number> | null {
  const text = raw.trim();
  if (!text) return null;
  const m = /^(?:UTC|GMT)?\s*([+\-−])?\s*(\d{1,2})(?::(\d{2})(?::(\d{2}))?|\.(\d+))?$/i.exec(text);
  if (!m) return fail(`時差「${text}」請寫成 +08:00 這樣的格式`);
  const sign = m[1] === "-" || m[1] === "−" ? -1 : 1;
  const hours = Number(m[2]);
  const minutes = m[3] ? Number(m[3]) + (m[4] ? Number(m[4]) / 60 : 0) : m[5] ? Number(`0.${m[5]}`) * 60 : 0;
  if (hours > 15 || minutes >= 60) return fail(`時差「${text}」超出合理範圍`);
  return ok(sign * (hours * 60 + minutes));
}
