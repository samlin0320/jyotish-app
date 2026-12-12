// SPDX-License-Identifier: AGPL-3.0-only
// 分盤（Varga）：把每個星座再細分，算出每顆星在各分盤落在哪個星座。
//
// 規則採 Brihat Parashara Hora Shastra（BPHS）第六章 Shodasavarga 的十六分盤；
// 十六分盤以外的（D5、D6、D8、D11、D81、D108、D144、D150）BPHS 沒有記載，
// 採目前通行軟體的常見作法，並在 VARGA_INFO 的 source 欄標示為 "common"。
// 各派對 D2、D30 等分盤另有不同作法，這裡只實作一種。
import { norm360 } from "./zodiac";

export const VARGA_NUMBERS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 20, 24, 27, 30, 40, 45, 60, 81, 108, 144, 150,
] as const;

export type VargaNumber = (typeof VARGA_NUMBERS)[number];

export interface VargaInfo {
  /** 梵文名稱（羅馬拼音） */
  name: string;
  /** bphs：BPHS 十六分盤的規則；common：BPHS 沒有記載，採通行作法 */
  source: "bphs" | "common";
}

export const VARGA_INFO: Record<VargaNumber, VargaInfo> = {
  1: { name: "Rasi", source: "bphs" },
  2: { name: "Hora", source: "bphs" },
  3: { name: "Drekkana", source: "bphs" },
  4: { name: "Chaturthamsa", source: "bphs" },
  5: { name: "Panchamsa", source: "common" },
  6: { name: "Shashthamsa", source: "common" },
  7: { name: "Saptamsa", source: "bphs" },
  8: { name: "Ashtamsa", source: "common" },
  9: { name: "Navamsa", source: "bphs" },
  10: { name: "Dasamsa", source: "bphs" },
  11: { name: "Rudramsa", source: "common" },
  12: { name: "Dwadasamsa", source: "bphs" },
  16: { name: "Shodasamsa", source: "bphs" },
  20: { name: "Vimsamsa", source: "bphs" },
  24: { name: "Chaturvimsamsa", source: "bphs" },
  27: { name: "Bhamsa", source: "bphs" },
  30: { name: "Trimsamsa", source: "bphs" },
  40: { name: "Khavedamsa", source: "bphs" },
  45: { name: "Akshavedamsa", source: "bphs" },
  60: { name: "Shashtiamsa", source: "bphs" },
  81: { name: "Nava-Navamsa", source: "common" },
  108: { name: "Ashtottaramsa", source: "common" },
  144: { name: "Dwadasa-Dwadasamsa", source: "common" },
  150: { name: "Nadiamsa", source: "common" },
};

export function isVargaNumber(n: number): n is VargaNumber {
  return (VARGA_NUMBERS as readonly number[]).includes(n);
}

export interface VargaPosition {
  /** 分盤裡的星座，0 = 牡羊 到 11 = 雙魚 */
  rashi: number;
  /** 分盤星座內的度數，0 到 30：這一分在該分段裡走了多少，放大到 30 度（D30 例外，見 single） */
  degree: number;
  /** 分盤裡的黃經，0 到 360 */
  longitude: number;
}

const isOdd = (rashi: number) => rashi % 2 === 0; // 牡羊（序號 0）是第一個奇數星座
const modality = (rashi: number) => rashi % 3; // 0 = 啟動、1 = 固定、2 = 變動
const element = (rashi: number) => rashi % 4; // 0 = 火、1 = 土、2 = 風、3 = 水

// D30：奇數星座依序是火星 5°、土星 5°、木星 8°、水星 7°、金星 5°；偶數星座順序相反
const TRIMSAMSA_ODD: [number, number][] = [
  [5, 0], // 牡羊（火星）
  [10, 10], // 水瓶（土星）
  [18, 8], // 射手（木星）
  [25, 2], // 雙子（水星）
  [30, 6], // 天秤（金星）
];
const TRIMSAMSA_EVEN: [number, number][] = [
  [5, 1], // 金牛（金星）
  [12, 5], // 處女（水星）
  [20, 11], // 雙魚（木星）
  [25, 9], // 摩羯（土星）
  [30, 7], // 天蠍（火星）
];

// D5：奇數星座依序落在牡羊、水瓶、射手、雙子、天秤；偶數星座落在金牛、處女、雙魚、摩羯、天蠍
const PANCHAMSA_ODD = [0, 10, 8, 2, 6];
const PANCHAMSA_EVEN = [1, 5, 11, 9, 7];

/** 第 part 分（從 0 起算）落在哪個星座 */
function vargaRashi(n: VargaNumber, rashi: number, part: number, degree: number): number {
  switch (n) {
    case 1:
      return rashi;
    case 2: {
      // 奇數星座前半屬太陽（獅子）、後半屬月亮（巨蟹）；偶數星座相反
      const first = part === 0;
      return isOdd(rashi) === first ? 4 : 3;
    }
    case 3:
      // 本座、第五、第九
      return (rashi + part * 4) % 12;
    case 4:
      // 本座、第四、第七、第十
      return (rashi + part * 3) % 12;
    case 5:
      return (isOdd(rashi) ? PANCHAMSA_ODD : PANCHAMSA_EVEN)[part];
    case 6:
      // 奇數星座從牡羊起，偶數星座從天秤起
      return ((isOdd(rashi) ? 0 : 6) + part) % 12;
    case 7:
      // 奇數星座從本座起，偶數星座從第七座起
      return (rashi + (isOdd(rashi) ? 0 : 6) + part) % 12;
    case 8:
      // 啟動星座從牡羊、固定星座從射手、變動星座從獅子起
      return ([0, 8, 4][modality(rashi)] + part) % 12;
    case 9:
      // 火象從牡羊、土象從摩羯、風象從天秤、水象從巨蟹起
      return ([0, 9, 6, 3][element(rashi)] + part) % 12;
    case 10:
      // 奇數星座從本座起，偶數星座從第九座起
      return (rashi + (isOdd(rashi) ? 0 : 8) + part) % 12;
    case 11:
      // 從牡羊起一路連續排下去：牡羊從牡羊起、金牛從雙魚起、雙子從水瓶起…
      return (rashi * 11 + part) % 12;
    case 12:
      // 從本座起
      return (rashi + part) % 12;
    case 16:
      // 啟動從牡羊、固定從獅子、變動從射手起
      return ([0, 4, 8][modality(rashi)] + part) % 12;
    case 20:
      // 啟動從牡羊、固定從射手、變動從獅子起
      return ([0, 8, 4][modality(rashi)] + part) % 12;
    case 24:
      // 奇數星座從獅子、偶數星座從巨蟹起
      return ((isOdd(rashi) ? 4 : 3) + part) % 12;
    case 27:
      // 火象從牡羊、土象從巨蟹、風象從天秤、水象從摩羯起
      return ([0, 3, 6, 9][element(rashi)] + part) % 12;
    case 30: {
      const table = isOdd(rashi) ? TRIMSAMSA_ODD : TRIMSAMSA_EVEN;
      return (table.find(([end]) => degree < end) ?? table[table.length - 1])[1];
    }
    case 40:
      // 奇數星座從牡羊、偶數星座從天秤起
      return ((isOdd(rashi) ? 0 : 6) + part) % 12;
    case 45:
      // 啟動從牡羊、固定從獅子、變動從射手起
      return ([0, 4, 8][modality(rashi)] + part) % 12;
    case 60:
      // 從本座起
      return (rashi + part) % 12;
    case 150:
      // 從本座起（Nadiamsa 另有依啟動、固定、變動星座改變順序的算法，這裡用最簡單的一種）
      return (rashi + part) % 12;
    default:
      // 81、108、144 是兩層分盤的組合，不走這裡
      return rashi;
  }
}

function single(longitude: number, n: VargaNumber): VargaPosition {
  const lon = norm360(longitude);
  const rashi = Math.min(11, Math.floor(lon / 30));
  const degree = lon - rashi * 30;
  if (n === 30) {
    const table = isOdd(rashi) ? TRIMSAMSA_ODD : TRIMSAMSA_EVEN;
    const index = Math.max(
      0,
      table.findIndex(([end]) => degree < end),
    );
    const target = table[index][1];
    // 五段不等寬，度數不照段寬放大，而是照「每 1° 放大成 30°」計（度數乘 30 後取 30 的餘數）
    const scaledDegree = degree * 30;
    const inPart = Math.min(30, Math.max(0, scaledDegree - Math.floor(scaledDegree / 30) * 30));
    return { rashi: target, degree: inPart, longitude: target * 30 + inPart };
  }
  // 與 zodiac.ts 的 navamsaRashiOf 用同一種算式：全黃道切成 12 × n 份，分界上的度數算進後一分
  const scaled = (lon * (12 * n)) / 360;
  const index = Math.min(12 * n - 1, Math.floor(scaled));
  const part = index - Math.floor(index / n) * n;
  const target = vargaRashi(n, Math.floor(index / n), part, degree);
  const inPart = Math.min(30, Math.max(0, (scaled - index) * 30));
  return { rashi: target, degree: inPart, longitude: target * 30 + inPart };
}

/** 一個黃經在第 n 分盤的位置 */
export function vargaPosition(longitude: number, n: VargaNumber): VargaPosition {
  switch (n) {
    case 81:
      // Navamsa 的 Navamsa
      return single(single(longitude, 9).longitude, 9);
    case 108:
      // Navamsa 的 Dwadasamsa
      return single(single(longitude, 9).longitude, 12);
    case 144:
      // Dwadasamsa 的 Dwadasamsa
      return single(single(longitude, 12).longitude, 12);
    default:
      return single(longitude, n);
  }
}

export function vargaRashiOf(longitude: number, n: VargaNumber): number {
  return vargaPosition(longitude, n).rashi;
}
