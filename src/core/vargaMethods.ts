// SPDX-License-Identifier: AGPL-3.0-only
// 分盤的替代算法：同一張分盤各派有不同排法，這裡把預設以外的排法也寫出來，讓設定可以選。
//
// 預設算法一律交給 varga.ts 的 vargaPosition()；這個檔只負責「預設以外」的排法。
// 規則來源是通行的 Jyotish 教材與軟體文件對各排法的文字說明（Parivritti＝循環排列、
// 偶數星座反向、Somanatha、Jagannatha、Kalachakra、Krishna Mishra 等），不是任何軟體的程式碼。
//
// 分盤內的度數沒有流派差異：一律是「這一分走過的比例放大到 30°」，與預設算法相同
// （不等分的 D150 也沿用等分算法的度數）。
import { norm360 } from "./zodiac";
import { vargaPosition, type VargaNumber, type VargaPosition } from "./varga";

export interface VargaMethod {
  /** 存進設定用的代號；同一張分盤內不重複 */
  id: string;
  /** 顯示名稱（通行的英文／梵文名稱） */
  label: string;
  /** 一句話說明排法 */
  note: string;
}

/** 每張分盤預設算法的代號（所有分盤共用同一個） */
export const DEFAULT_VARGA_METHOD = "default";

/** (星座 0–11, 第幾分 0 起算) → 分盤星座（不必先取 12 的餘數） */
type Rule = (rashi: number, part: number) => number;

const isOdd = (rashi: number) => rashi % 2 === 0; // 牡羊（序號 0）是第一個奇數星座
const modality = (rashi: number) => rashi % 3; // 0 = 啟動、1 = 固定、2 = 變動
const element = (rashi: number) => rashi % 4; // 0 = 火、1 = 土、2 = 風、3 = 水
const mod12 = (x: number) => ((x % 12) + 12) % 12;

/** 把每個星座等分成 parts 份，依 rule 決定每一份落在哪個星座 */
function equalParts(longitude: number, parts: number, rule: Rule): VargaPosition {
  const lon = norm360(longitude);
  // 與 varga.ts 同一種算式：全黃道切成 12 × parts 份，分界上的度數算進後一分
  const scaled = (lon * (12 * parts)) / 360;
  const index = Math.min(12 * parts - 1, Math.floor(scaled));
  const rashi = Math.floor(index / parts);
  const part = index - rashi * parts;
  const target = mod12(rule(rashi, part));
  const degree = Math.min(30, Math.max(0, (scaled - index) * 30));
  return { rashi: target, degree, longitude: target * 30 + degree };
}

// ───────────────────────── 通用排法 ─────────────────────────

/** Parivritti（循環）：從牡羊 0° 起，每一分依序對應牡羊、金牛…，一路循環下去 */
const parivritti =
  (n: number): Rule =>
  (rashi, part) =>
    rashi * n + part;

/** 奇數星座從 oddStart 順數；偶數星座從 evenStart 逆數 */
const evenBackward =
  (oddStart: (rashi: number) => number, evenStart: (rashi: number) => number): Rule =>
  (rashi, part) =>
    isOdd(rashi) ? oddStart(rashi) + part : evenStart(rashi) - part;

/**
 * 偶數星座從尾端數起：奇數星座照預設排法；偶數星座把預設排法的 n 個星座倒過來排
 * （第一分拿到原本最後一分的星座）。
 */
const evenFromEnd =
  (n: number, start: (rashi: number) => number): Rule =>
  (rashi, part) =>
    isOdd(rashi) ? start(rashi) + part : start(rashi) + (n - 1 - part);

// ───────────────────────── 各分盤預設排法的起點 ─────────────────────────

const own = (rashi: number) => rashi;
const navamsaStart = (rashi: number) => [0, 9, 6, 3][element(rashi)];
const d16Start = (rashi: number) => [0, 4, 8][modality(rashi)];
const d20Start = (rashi: number) => [0, 8, 4][modality(rashi)];
const d27Start = (rashi: number) => [0, 3, 6, 9][element(rashi)];

// ───────────────────────── D2 ─────────────────────────

/** 太陽的 Hora：奇數星座的前半、偶數星座的後半；其餘是月亮的 Hora */
const isSunHora = (rashi: number, part: number) => isOdd(rashi) === (part === 0);

/** 前半落在本座、後半落在從本座起算的第 (offset + 1) 座 */
const horaPair =
  (offset: number): Rule =>
  (rashi, part) =>
    rashi + part * offset;

// 晝座與夜座：每顆星的兩個星座一個屬晝、一個屬夜（日月互為晝夜）。
// 晝座：獅子、處女、天秤、天蠍、水瓶、雙魚；夜座：牡羊、金牛、雙子、巨蟹、射手、摩羯。
// 下面兩張表是「這個星座的座主」的晝座與夜座。
const LORD_DAY_SIGN = [7, 6, 5, 4, 4, 5, 6, 7, 11, 10, 10, 11];
const LORD_NIGHT_SIGN = [0, 1, 2, 3, 3, 2, 1, 0, 8, 9, 9, 8];

/** Kashinatha：太陽的 Hora 落在座主的晝座，月亮的 Hora 落在座主的夜座 */
const kashinathaHora: Rule = (rashi, part) =>
  isSunHora(rashi, part) ? LORD_DAY_SIGN[rashi] : LORD_NIGHT_SIGN[rashi];

/** 太陽半邊：獅子到摩羯；月亮半邊：水瓶到巨蟹 */
const inSolarHalf = (rashi: number) => rashi >= 4 && rashi <= 9;

/** Jagannatha：本座與第七座一個在太陽半邊、一個在月亮半邊；太陽的 Hora 落在太陽半邊那個，月亮的 Hora 落在另一個 */
const jagannathaHora: Rule = (rashi, part) => (isSunHora(rashi, part) === inSolarHalf(rashi) ? rashi : rashi + 6);

// Raman 與 Niranjan 這兩組 Hora 沒有找到公開的文字規則；下面的排法是由通行軟體在這兩個選項下
// 排出來的結果歸納的，再用不同的盤逐點核對過（與上面依文獻寫的排法出處不同，特此註明）。

/**
 * 「來源星座座主的晝夜座」：先由 source 決定來源星座，取它的座主；
 * 太陽的 Hora 落在那顆星的晝座，月亮的 Hora 落在夜座。
 * 座主是日或月（來源是獅子或巨蟹）時：luminariesAsPair 為 false 就直接落在來源星座；
 * 為 true（SJC Hybrid）就把日月當成一對，太陽的 Hora 落在獅子、月亮的 Hora 落在巨蟹。
 */
const lordHora =
  (source: Rule, luminariesAsPair: boolean): Rule =>
  (rashi, part) => {
    const from = mod12(source(rashi, part));
    if (!luminariesAsPair && (from === 3 || from === 4)) return from;
    return isSunHora(rashi, part) ? LORD_DAY_SIGN[from] : LORD_NIGHT_SIGN[from];
  };

/** Raman：前半的來源是本座，後半的來源是第十一座 */
const ramanSource: Rule = (rashi, part) => rashi + part * 10;

/** Niranjan：奇數星座前半的來源是第三座、後半是第八座；偶數星座前半是第二座、後半是第七座 */
const niranjanSource: Rule = (rashi, part) => rashi + (isOdd(rashi) ? 2 : 1) + part * 5;

// ───────────────────────── D9 ─────────────────────────

// Kalachakra：月宿每三個一組（12 個 pada），第 1、3、5… 組（Savya）照一般順序；
// 第 2、4、6… 組（Apasavya）的十二個 pada 依序是
// 天蠍、天秤、處女、巨蟹、獅子、雙子、金牛、牡羊、雙魚、水瓶、摩羯、射手
const APASAVYA = [7, 6, 5, 3, 4, 2, 1, 0, 11, 10, 9, 8];
const kalachakraNavamsa: Rule = (rashi, part) => {
  const pada = rashi * 9 + part; // 從牡羊 0° 起第幾個 pada
  const within = pada % 12;
  return Math.floor(pada / 12) % 2 === 0 ? within : APASAVYA[within];
};

// ───────────────────────── D150 ─────────────────────────

// 不等分的 Nadiamsa（Chandra Kala Nadi）：把十六分盤（Shodasavarga）在一個星座裡的
// 所有分界疊在一起，剛好切出 150 段寬度不一的區間（最寬 30′，最窄 1′40″）。
const SHODASAVARGA = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60];

/** 150 段的起點（星座內度數），由小到大 */
export const NADIAMSA_BOUNDARIES: readonly number[] = (() => {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const seen = new Map<string, number>();
  for (const n of SHODASAVARGA) {
    for (let k = 0; k < n; k++) {
      const g = k === 0 ? n : gcd(k, n);
      seen.set(`${k / g}/${n / g}`, (k * 30) / n); // 以約分後的分數去掉重複的分界
    }
  }
  return [...seen.values()].sort((a, b) => a - b);
})();

/**
 * 不等分 Nadiamsa 的序號（0 到 149）：啟動星座從頭順數；固定星座從尾端逆數；
 * 變動星座從正中間（第 76 段）數起，數到尾端後接回開頭。
 */
export function nadiamsaIndex(longitude: number): number {
  const lon = norm360(longitude);
  const rashi = Math.min(11, Math.floor(lon / 30));
  const degree = lon - rashi * 30;
  // 找出 degree 落在第幾段（分界上的度數算進後一段）
  let lo = 0;
  let hi = NADIAMSA_BOUNDARIES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (NADIAMSA_BOUNDARIES[mid] <= degree) lo = mid;
    else hi = mid - 1;
  }
  const count = NADIAMSA_BOUNDARIES.length;
  return [lo, count - 1 - lo, (lo + count / 2) % count][modality(rashi)];
}

/** 不等分的 D150：星座從本座起依 Nadiamsa 序號順數；度數與等分的算法相同 */
function unequalNadiamsa(longitude: number): VargaPosition {
  const lon = norm360(longitude);
  const rashi = Math.min(11, Math.floor(lon / 30));
  const target = mod12(rashi + nadiamsaIndex(lon));
  const { degree } = vargaPosition(lon, 150);
  return { rashi: target, degree, longitude: target * 30 + degree };
}

// ───────────────────────── 清單 ─────────────────────────

interface MethodDef extends VargaMethod {
  position: (longitude: number) => VargaPosition;
}

const equal = (n: number, rule: Rule) => (longitude: number) => equalParts(longitude, n, rule);

const EVEN_FROM_END_NOTE = "奇數星座照預設排法；偶數星座從尾端數起（預設排法的順序倒過來）";

const ALTERNATIVES: Partial<Record<VargaNumber, MethodDef[]>> = {
  2: [
    {
      id: "jagannatha",
      label: "Jagannatha（晝夜 1/7）",
      note: "太陽的 Hora 落在本座與第七座之中位於獅子到摩羯的那個；月亮的 Hora 落在位於水瓶到巨蟹的那個",
      position: equal(2, jagannathaHora),
    },
    {
      id: "parivritti",
      label: "Parivritti Dwaya",
      note: "循環排列：從牡羊 0° 起每 15° 依序對應牡羊、金牛…",
      position: equal(2, parivritti(2)),
    },
    {
      id: "samasaptaka",
      label: "Samasaptaka 1/7",
      note: "前半落在本座，後半落在第七座",
      position: equal(2, horaPair(6)),
    },
    {
      id: "mandooka",
      label: "Mandooka 1/3",
      note: "前半落在本座，後半落在第三座",
      position: equal(2, horaPair(2)),
    },
    {
      id: "kashinatha",
      label: "Kashinatha",
      note: "太陽的 Hora 落在座主的晝座、月亮的 Hora 落在座主的夜座（晝座：獅子、處女、天秤、天蠍、水瓶、雙魚）",
      position: equal(2, kashinathaHora),
    },
    {
      id: "uma-shambhu",
      label: "Parasara（Uma/Shambhu）",
      note: "循環排列，但偶數星座的兩個 Hora 對調（牡羊：牡羊、金牛；金牛：巨蟹、雙子）",
      position: equal(2, (rashi, part) => rashi * 2 + (isOdd(rashi) ? part : 1 - part)),
    },
    {
      id: "labha-mandooka",
      label: "Labha Mandooka 1/11",
      note: "前半落在本座，後半落在第十一座",
      position: equal(2, horaPair(10)),
    },
    {
      id: "raman",
      label: "Raman",
      note: "前半取本座座主、後半取第十一座座主；太陽的 Hora 落在那顆星的晝座、月亮的 Hora 落在夜座（座主是日或月時落在獅子／巨蟹本身）",
      position: equal(2, lordHora(ramanSource, false)),
    },
    {
      id: "raman-sjc",
      label: "Raman-SJC Hybrid",
      note: "與 Raman 相同，但座主是日或月時也分晝夜：太陽的 Hora 落在獅子、月亮的 Hora 落在巨蟹",
      position: equal(2, lordHora(ramanSource, true)),
    },
    {
      id: "niranjan",
      label: "Niranjan",
      note: "奇數星座前半取第三座座主、後半取第八座座主；偶數星座前半取第二座、後半取第七座；太陽的 Hora 落在那顆星的晝座、月亮的 Hora 落在夜座（座主是日或月時落在獅子／巨蟹本身）",
      position: equal(2, lordHora(niranjanSource, false)),
    },
    {
      id: "niranjan-sjc",
      label: "Niranjan-SJC Hybrid",
      note: "與 Niranjan 相同，但座主是日或月時也分晝夜：太陽的 Hora 落在獅子、月亮的 Hora 落在巨蟹",
      position: equal(2, lordHora(niranjanSource, true)),
    },
  ],
  3: [
    {
      id: "parivritti",
      label: "Parivritti Traya",
      note: "循環排列：從牡羊 0° 起每 10° 依序對應牡羊、金牛…",
      position: equal(3, parivritti(3)),
    },
    {
      id: "somanatha",
      label: "Somanatha",
      note: "奇數星座從牡羊起順數（牡羊：牡羊、金牛、雙子；雙子：巨蟹…）；偶數星座從雙魚起逆數（金牛：雙魚、水瓶、摩羯；巨蟹：射手…）",
      position: equal(3, (rashi, part) =>
        isOdd(rashi) ? (rashi / 2) * 3 + part : 11 - (((rashi - 1) / 2) * 3 + part),
      ),
    },
    {
      id: "jagannatha",
      label: "Jagannatha",
      note: "落在本座的三方座：啟動星座依序是本座、第五、第九；固定星座是第九、本座、第五；變動星座是第五、第九、本座（都從同元素的啟動星座起）",
      position: equal(3, (rashi, part) => rashi - modality(rashi) * 4 + part * 4),
    },
    {
      id: "uma-shambhu",
      label: "Parasara（Uma/Shambhu）",
      note: "循環排列，但偶數星座的三個 Drekkana 倒過來排（牡羊：牡羊、金牛、雙子；金牛：處女、獅子、巨蟹）",
      position: equal(3, (rashi, part) => rashi * 3 + (isOdd(rashi) ? part : 2 - part)),
    },
  ],
  4: [
    {
      id: "parivritti",
      label: "Parivritti（循環排列）",
      note: "循環排列：從牡羊 0° 起每 7°30′ 依序對應牡羊、金牛…",
      position: equal(4, parivritti(4)),
    },
  ],
  5: [
    {
      id: "parivritti",
      label: "Parivritti（循環排列）",
      note: "循環排列：從牡羊 0° 起每 6° 依序對應牡羊、金牛…",
      position: equal(5, parivritti(5)),
    },
  ],
  7: [
    {
      id: "even-7-to-1-reverse",
      label: "偶數星座從第七座逆數",
      note: "奇數星座從本座順數；偶數星座從第七座逆數到本座",
      position: equal(7, evenBackward(own, (r) => r + 6)),
    },
    {
      id: "even-1-to-7-reverse",
      label: "偶數星座從本座逆數",
      note: "奇數星座從本座順數；偶數星座從本座逆數到第七座",
      position: equal(7, evenBackward(own, own)),
    },
  ],
  8: [
    {
      id: "tattva",
      label: "Tattva（依三態分起點）",
      note: "啟動星座從牡羊、固定星座從獅子、變動星座從射手起順數",
      position: equal(8, (rashi, part) => [0, 4, 8][modality(rashi)] + part),
    },
  ],
  9: [
    {
      id: "kalachakra",
      label: "Kalachakra",
      note: "月宿每三個一組：單數組照一般順序；雙數組（Apasavya）依序是天蠍、天秤、處女、巨蟹、獅子、雙子、金牛、牡羊、雙魚、水瓶、摩羯、射手",
      position: equal(9, kalachakraNavamsa),
    },
    {
      id: "krishna-mishra",
      label: "Krishna Mishra",
      note: "奇數星座照一般 Navamsa；偶數星座從一般 Navamsa 的起點逆數（金牛：摩羯、射手、天蠍…）。各星座出現的次數不平均",
      position: equal(9, evenBackward(navamsaStart, navamsaStart)),
    },
    {
      id: "uniform-krishna-mishra",
      label: "Uniform Krishna Mishra",
      note: "奇數星座照一般 Navamsa；偶數星座從尾端數起（一般 Navamsa 的九個星座倒過來排）",
      position: equal(9, evenFromEnd(9, navamsaStart)),
    },
  ],
  10: [
    {
      id: "parivritti",
      label: "Parivritti Dasamsa",
      note: "循環排列：從牡羊 0° 起每 3° 依序對應牡羊、金牛…",
      position: equal(10, parivritti(10)),
    },
    {
      id: "even-9-to-12-reverse",
      label: "偶數星座從第九座逆數",
      note: "奇數星座從本座順數；偶數星座從第九座逆數到第十二座",
      position: equal(10, evenBackward(own, (r) => r + 8)),
    },
    {
      id: "even-6-to-9-reverse",
      label: "偶數星座從第六座逆數",
      note: "奇數星座從本座順數；偶數星座從第六座逆數到第九座",
      position: equal(10, evenBackward(own, (r) => r + 5)),
    },
    {
      id: "even-5-to-8-reverse",
      label: "偶數星座從第五座逆數",
      note: "奇數星座從本座順數；偶數星座從第五座逆數到第八座",
      position: equal(10, evenBackward(own, (r) => r + 4)),
    },
  ],
  11: [
    {
      id: "raman",
      label: "Rudramsa（逆行，Raman）",
      note: "每個星座從它的第十二座起逆數十一個星座（牡羊：雙魚、水瓶…金牛）",
      position: equal(11, (rashi, part) => rashi - 1 - part),
    },
  ],
  12: [
    {
      id: "even-reversal",
      label: "偶數星座反向",
      note: EVEN_FROM_END_NOTE,
      position: equal(12, evenFromEnd(12, own)),
    },
  ],
  16: [
    {
      id: "even-reversal",
      label: "偶數星座反向",
      note: EVEN_FROM_END_NOTE,
      position: equal(16, evenFromEnd(16, d16Start)),
    },
  ],
  20: [
    {
      id: "even-reversal",
      label: "偶數星座反向",
      note: EVEN_FROM_END_NOTE,
      position: equal(20, evenFromEnd(20, d20Start)),
    },
  ],
  24: [
    {
      id: "even-reversal",
      label: "偶數星座反向",
      note: "奇數星座從獅子順數；偶數星座從巨蟹逆數",
      position: equal(24, evenBackward(() => 4, () => 3)),
    },
    {
      id: "double-reversal",
      label: "偶數星座雙重反向",
      note: "偶數星座把逆數的順序再倒一次：所有星座都從獅子順數（偶數星座最後一分是巨蟹）",
      position: equal(24, (_rashi, part) => 4 + part),
    },
  ],
  27: [
    {
      id: "even-reversal",
      label: "偶數星座反向",
      note: EVEN_FROM_END_NOTE,
      position: equal(27, evenFromEnd(27, d27Start)),
    },
  ],
  30: [
    {
      id: "parivritti",
      label: "Parivritti Trimsa",
      note: "每 1° 一分的循環排列：從牡羊 0° 起依序對應牡羊、金牛…",
      position: equal(30, parivritti(30)),
    },
    {
      id: "shashtyamsa-like",
      label: "比照 Shashtyamsa（每度一分）",
      note: "每 1° 一分，從本座起順數（與 D60 的排法相同）",
      position: equal(30, (rashi, part) => rashi + part),
    },
  ],
  60: [
    {
      id: "from-aries",
      label: "從牡羊起算",
      note: "每個星座都從牡羊起順數",
      position: equal(60, (_rashi, part) => part),
    },
    {
      id: "even-reversal",
      label: "從本星座起算，偶數星座反向",
      note: "奇數星座從本座順數；偶數星座從尾端數起（從第十二座逆數）",
      position: equal(60, evenFromEnd(60, own)),
    },
    {
      id: "from-aries-even-reversal",
      label: "從牡羊起算，偶數星座反向",
      note: "奇數星座從牡羊順數；偶數星座從尾端數起（從雙魚逆數）",
      position: equal(60, evenFromEnd(60, () => 0)),
    },
  ],
  81: [
    {
      id: "kalachakra",
      label: "Kalachakra Nava-Navamsa",
      note: "先取 Kalachakra Navamsa，再對 Navamsa 盤的位置取一次 Kalachakra Navamsa",
      position: (longitude) =>
        equalParts(equalParts(longitude, 9, kalachakraNavamsa).longitude, 9, kalachakraNavamsa),
    },
  ],
  108: [
    {
      id: "rasi-108",
      label: "星座直接分成 108 份",
      note: "每個星座直接分成 108 份，都從牡羊起順數",
      position: equal(108, (_rashi, part) => part),
    },
  ],
  150: [
    {
      id: "unequal",
      label: "不等分（Chandra Kala Nadi）",
      note: "十六分盤的分界疊成 150 段不等寬的區間；啟動星座順數、固定星座逆數、變動星座從中間數起，再從本座起算星座",
      position: unequalNadiamsa,
    },
  ],
};

/** 預設算法的顯示名稱與說明 */
const DEFAULT_INFO: Partial<Record<VargaNumber, { label: string; note: string }>> = {
  2: { label: "Parashara（巨蟹／獅子）", note: "太陽的 Hora（奇數星座前半、偶數星座後半）落在獅子，月亮的 Hora 落在巨蟹" },
  3: { label: "Parashara 標準排法", note: "本座、第五、第九座" },
  4: { label: "Parashara 標準排法", note: "本座、第四、第七、第十座" },
  5: {
    label: "Parashara 標準排法",
    note: "奇數星座：牡羊、水瓶、射手、雙子、天秤；偶數星座：金牛、處女、雙魚、摩羯、天蠍",
  },
  7: { label: "Parashara 傳統排法", note: "奇數星座從本座、偶數星座從第七座起順數" },
  8: { label: "連續排列", note: "從牡羊 0° 起連續排列：啟動星座從牡羊、固定星座從射手、變動星座從獅子起" },
  9: { label: "Parashara 一般排法", note: "火象從牡羊、土象從摩羯、風象從天秤、水象從巨蟹起順數" },
  10: { label: "Parashara 傳統排法", note: "奇數星座從本座、偶數星座從第九座起順數" },
  11: { label: "Rudramsa（順行，Rath）", note: "從牡羊 0° 起連續排列：牡羊從牡羊、金牛從雙魚、雙子從水瓶起順數" },
  12: { label: "Parashara 傳統排法", note: "從本座起順數" },
  16: { label: "Parashara 傳統排法", note: "啟動星座從牡羊、固定星座從獅子、變動星座從射手起順數" },
  20: { label: "Parashara 傳統排法", note: "啟動星座從牡羊、固定星座從射手、變動星座從獅子起順數" },
  24: { label: "Parashara 傳統排法", note: "奇數星座從獅子、偶數星座從巨蟹起順數" },
  27: { label: "Parashara 傳統排法", note: "火象從牡羊、土象從巨蟹、風象從天秤、水象從摩羯起順數" },
  30: { label: "五段不等分", note: "五段不等分：奇數星座火 5°、土 5°、木 8°、水 7°、金 5°，偶數星座順序相反" },
  60: { label: "從本星座起算", note: "從本座起順數" },
  81: { label: "Navamsa 的 Navamsa", note: "先取 Navamsa，再對 Navamsa 盤的位置取一次 Navamsa" },
  108: { label: "Navamsa 再分 12 份", note: "先取 Navamsa，再對 Navamsa 盤的位置取 Dwadasamsa" },
  150: { label: "等分（每份 12′）", note: "每份 12′，從本座起順數" },
};

function buildMethods(): Partial<Record<VargaNumber, readonly VargaMethod[]>> {
  const out: Partial<Record<VargaNumber, readonly VargaMethod[]>> = {};
  for (const key of Object.keys(ALTERNATIVES)) {
    const n = Number(key) as VargaNumber;
    const base = DEFAULT_INFO[n] ?? { label: "預設", note: "預設排法" };
    out[n] = [
      { id: DEFAULT_VARGA_METHOD, ...base },
      ...(ALTERNATIVES[n] ?? []).map(({ id, label, note }) => ({ id, label, note })),
    ];
  }
  return out;
}

/**
 * 每張分盤可以選的算法；第一個是預設。
 * 沒有列在這裡的分盤只有預設一種。
 */
export const VARGA_METHODS: Partial<Record<VargaNumber, readonly VargaMethod[]>> = buildMethods();

/** 這張分盤可以選的算法；沒有替代算法的分盤回傳空陣列 */
export function vargaMethodsOf(n: VargaNumber): readonly VargaMethod[] {
  return VARGA_METHODS[n] ?? [];
}

/** methodId 是不是這張分盤認得的算法（預設代號對每張分盤都算） */
export function isVargaMethod(n: VargaNumber, methodId: string): boolean {
  return methodId === DEFAULT_VARGA_METHOD || (ALTERNATIVES[n] ?? []).some((m) => m.id === methodId);
}

/**
 * 一個黃經在第 n 分盤的位置，使用指定的算法。
 * methodId 省略、是預設代號、或這張分盤不認得時，一律用預設算法（與 vargaPosition() 完全相同）。
 */
export function vargaPositionWith(longitude: number, n: VargaNumber, methodId?: string | null): VargaPosition {
  if (methodId && methodId !== DEFAULT_VARGA_METHOD) {
    const def = (ALTERNATIVES[n] ?? []).find((m) => m.id === methodId);
    if (def) return def.position(longitude);
  }
  return vargaPosition(longitude, n);
}
