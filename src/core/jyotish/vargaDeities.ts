// SPDX-License-Identifier: AGPL-3.0-only
// 分盤主宰名稱：一個黃經在各分盤所落的那一份，由哪位神祇（或哪個名稱）主宰。純函式。
//
// 名稱只看原本的黃經落在星座裡的第幾份，與那張分盤用哪一種排法排星座無關。
// 規則：Brihat Parashara Hora Shastra（BPHS）〈Shodasavarga〉章列的主宰；每一份含起點、不含終點。
//   D2：奇數座前半 Devas（太陽）、後半 Pitris（月亮）；偶數座相反。
//   D3：啟動座 Naarada、Agastya、Durvaasa；固定座從 Agastya 起、變動座從 Durvaasa 起，依同一順序循環
//       （等於看那一份 Drekkana 落在啟動、固定還是變動座）。
//   D4、D12、D40：每個星座都從第一個名稱起依序循環。
//   D7、D10、D16、D24、D60：奇數座順排、偶數座倒排。
//   D9：啟動座 Deva、Manushya、Raakshasa；固定座從 Manushya 起、變動座從 Raakshasa 起，依同一順序循環。
//   D20：奇數座、偶數座各有一份二十個名稱的表。
//   D27：二十七宿的主宰，每個星座都從第一位起順排。
//   D30：五份不等長；奇數座 5°、5°、8°、7°、5° 依序為 Agni、Vaayu、Indra、Kubera、Varuna，偶數座倒過來。
//   D45：Brahma、Shiva、Vishnu 循環；奇數座順排、偶數座倒排，再依啟動、固定、變動座分別從 Brahma、Shiva、Vishnu 起。
// 編號是那個名稱在名稱表裡的序號（從 1 起），不是第幾份：倒排的星座裡，最後一份是 1 號。
//
// 由參考站的畫面歸納、與 BPHS 通行讀法不同或 BPHS 沒有明講的三處（用前兩筆示範盤歸納，第三筆驗證）：
//   - D9 變動座的順序是 Raakshasa、Deva、Manushya（循環），不是 Raakshasa、Manushya、Deva。
//   - D27 偶數座不倒排。
//   - D45 偶數座倒排。
// 名稱的拼法沿用參考站用的那一套；三筆示範盤沒出現過的名稱（D7 第 4、D20 的一部分、D27 的 3、5、10、13、14、15、
// 22、25、D40 的 7、9、D60 的一部分）依 BPHS 的名稱以同樣的拼法補上，沒有對照資料。
import { degreeInRashi, norm360, rashiOf } from "../zodiac";

export const DEITY_VARGAS = [2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60] as const;
export type DeityVarga = (typeof DEITY_VARGAS)[number];

export interface VargaDeity {
  varga: DeityVarga;
  /** 名稱在表裡的序號，從 1 起 */
  index: number;
  name: string;
}

const isOdd = (rashi: number): boolean => rashi % 2 === 0; // 牡羊（序號 0）是第一個奇數座
const modality = (rashi: number): number => rashi % 3; // 0 = 啟動、1 = 固定、2 = 變動

const D2 = ["Devas (Sun)", "Pitris (Moon)"];
const D3 = ["Naarada", "Agastya", "Durvaasa"];
const D4 = ["Sanaka", "Sananda", "Kumaara", "Sanaatana"];
const D7 = ["Kshaara", "Ksheera", "Dadhi", "Aajya", "Ikshu Rasa", "Madya", "Suddha Jala"];
const D9 = ["Deva", "Manushya", "Raakshasa"];
const D10 = ["Indra", "Agni", "Yama", "Nirriti", "Varuna", "Vaayu", "Kubera", "Isaana", "Brahma", "Ananta"];
const D12 = ["Ganesa", "Aswini Kumaras", "Yama", "Ahi (Sarpa)"];
const D16 = ["Brahma", "Vishnu", "Shiva", "Surya"];
const D20_ODD = [
  "Kaali", "Gauri", "Jayaa", "Lakshmi", "Vijayaa", "Vimalaa", "Sati", "Taaraa", "Jwaalaa-mukhi", "Swetaa",
  "Lalitaa", "Bagala-mukhi", "Pratyangiraa", "Sachi", "Roudri", "Bhavaani", "Varadaa", "Jayaa", "Tripuraa", "Sumukhi",
];
const D20_EVEN = [
  "Dayaa", "Medhaa", "Chinna-seershaa", "Pisaachini", "Dhoomaavati", "Maatangi", "Baalaa", "Bhadraa", "Arunaa", "Analaa",
  "Pingalaa", "Chuchchukaa", "Ghoraa", "Vaaraahi", "Vaishnavi", "Sitaa", "Bhuvaneswari", "Bhairavi", "Mangalaa", "Aparaajitaa",
];
const D24 = [
  "Skanda", "Parasu Raama", "Anala", "Viswa-karmaa", "Bhaga", "Mitra",
  "Maya", "Antaka", "Vrisha-dhwaja", "Govinda", "Madana", "Bheema",
];
const D27 = [
  "Aswini Kumaara", "Yama", "Agni", "Brahma", "Chandra", "Shiva", "Aditi", "Guru", "Ahi (Sarpa - Rahu)",
  "Pitris", "Bhaga", "Aryamaan", "Surya", "Tvashtaa", "Vaayu", "Shakragni", "Mitra", "Indra",
  "Nirriti", "Varuna", "Viswadeva", "Govinda", "Vasu", "Varuna", "Ajapaada", "Ahirbudhanya", "Pooshan",
];
const D30 = ["Agni", "Vaayu", "Indra", "Kubera", "Varuna"];
const D40 = [
  "Vishnu", "Chandra", "Marichi", "Tvashtaa", "Brahma", "Shiva",
  "Surya", "Yama", "Yaksha", "Gandharva", "Kaala", "Varuna",
];
const D45 = ["Brahma", "Shiva", "Vishnu"];
const D60 = [
  "Ghora", "Raakshasa", "Deva", "Kubera", "Yaksha", "Kinnara", "Bhrashta", "Kulaghna", "Garala", "Vahni",
  "Maayaa", "Pureeshaka", "Apaampati", "Marutwaan", "Kaala", "Sarpa", "Amrita", "Indu", "Mridu", "Komala",
  "Heramba", "Brahma", "Vishnu", "Maheswara", "Deva", "Aardra", "Kalinaasa", "Kshiteesa", "Kamalaakara", "Gulika",
  "Mrityu", "Kaala", "Daavaagni", "Ghora", "Yama", "Kantaka", "Sudhaa", "Amrita", "Poorna-chandra", "Vishadagdha",
  "Kulanaasa", "Vamsa-kshaya", "Utpaata", "Kaala", "Saumya", "Komala", "Seetala", "Karaala-damshtra", "Chandra-mukhi", "Praveena",
  "Kaala-paavaka", "Dandaayudha", "Nirmala", "Saumya", "Kroora", "Ati-seetala", "Amrita", "Payodhi", "Bhramana", "Chandra-rekha",
];

/** D30 各份的終點度數：奇數座、偶數座 */
const TRIMSAMSA_ENDS_ODD = [5, 10, 18, 25, 30];
const TRIMSAMSA_ENDS_EVEN = [5, 12, 20, 25, 30];

/** 這張分盤在 rashi 這個星座用哪一份名稱表 */
export function deityNames(varga: DeityVarga, rashi: number): readonly string[] {
  switch (varga) {
    case 2: return D2;
    case 3: return D3;
    case 4: return D4;
    case 7: return D7;
    case 9: return D9;
    case 10: return D10;
    case 12: return D12;
    case 16: return D16;
    case 20: return isOdd(rashi) ? D20_ODD : D20_EVEN;
    case 24: return D24;
    case 27: return D27;
    case 30: return D30;
    case 40: return D40;
    case 45: return D45;
    case 60: return D60;
  }
}

/** 星座內度數落在第幾份（從 0 起）；D30 是五份不等長，其餘等分 */
function partOf(varga: DeityVarga, rashi: number, degree: number): number {
  if (varga === 30) {
    const ends = isOdd(rashi) ? TRIMSAMSA_ENDS_ODD : TRIMSAMSA_ENDS_EVEN;
    const found = ends.findIndex((end) => degree < end);
    return found < 0 ? ends.length - 1 : found;
  }
  return Math.min(varga - 1, Math.floor((degree * varga) / 30));
}

/** 第 part 份（從 0 起）對應名稱表的第幾個（從 0 起） */
function nameIndex(varga: DeityVarga, rashi: number, part: number): number {
  const count = deityNames(varga, rashi).length;
  const cycled = part % count;
  const mirrored = isOdd(rashi) ? cycled : count - 1 - cycled;
  switch (varga) {
    case 2:
    case 7:
    case 10:
    case 16:
    case 24:
    case 30:
    case 60:
      return mirrored;
    case 3:
    case 9:
      return (cycled + modality(rashi)) % count;
    case 45:
      return (mirrored + modality(rashi)) % count;
    default:
      return cycled;
  }
}

/** 一個黃經在指定分盤所落那一份的主宰名稱 */
export function vargaDeity(longitude: number, varga: DeityVarga): VargaDeity {
  const lon = norm360(longitude);
  const rashi = rashiOf(lon);
  const index = nameIndex(varga, rashi, partOf(varga, rashi, degreeInRashi(lon)));
  return { varga, index: index + 1, name: deityNames(varga, rashi)[index] };
}

/** 一個黃經在十五張分盤的主宰名稱 */
export function vargaDeities(longitude: number): VargaDeity[] {
  return DEITY_VARGAS.map((varga) => vargaDeity(longitude, varga));
}
