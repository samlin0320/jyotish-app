// SPDX-License-Identifier: AGPL-3.0-only
// D150（Nadiamsa）每一份的名稱：一個星座切成 150 份，每一份各有一個名稱。
//
// 名稱有兩套通行的排法，都出自 R. Santhanam 譯註《Deva Keralam (Chandra Kala Nadi)》第一冊
// （Sagar Publications，1992）序言的 Table 1：第 4 欄是 C. G. Rajan 的名稱，第 5 欄是該書正文
// （Deva Keralam）的名稱。同一張表也收錄在 A. V. Raveendran, "A ready reckoner for names and
// Rasis of Nadi Amsas", International Journal of Jyotish Research 10(2), 2025, pp. 62–76 的 Table 1。
// 名稱是梵文專有名詞的羅馬拼音，照原表的拼法收錄（括號裡是原表列出的別名）。
//
// 序號怎麼數（同一篇序言）：啟動星座從頭順數 1 到 150；固定星座倒過來數；
// 變動星座從第 76 個數起，數到 150 再接 1 到 75。
//
// C. G. Rajan 那一套有兩處與原表的列號不同，是照通行軟體的排法調整的（詳見下方清單的註解）。
import type { ChartFacts, GrahaId } from "./types";
import { nadiamsaIndex } from "./vargaMethods";
import { norm360 } from "./zodiac";

export type NadiamsaNamingId = "deva-keralam" | "cg-rajan";

export interface NadiamsaNaming {
  /** 存進設定用的代號 */
  id: NadiamsaNamingId;
  /** 顯示名稱 */
  label: string;
  /** 一句話說明 */
  note: string;
}

/** 一個星座裡 Nadiamsa 的數目 */
export const NADIAMSA_COUNT = 150;

/** 預設的名稱體系 */
export const DEFAULT_NADIAMSA_NAMING: NadiamsaNamingId = "deva-keralam";

/** 可以選的名稱體系；第一個是預設 */
export const NADIAMSA_NAMINGS: readonly NadiamsaNaming[] = [
  {
    id: "deva-keralam",
    label: "Deva Keralam／Chandra Kala",
    note: "《Deva Keralam》（Chandra Kala Nadi）正文所用的 150 個名稱",
  },
  {
    id: "cg-rajan",
    label: "C. G. Rajan",
    note: "C. G. Rajan 所用的 150 個名稱；與 Deva Keralam 出自同一個來源，但有幾處斷詞不同，序號因此前後錯開",
  },
];

export function isNadiamsaNaming(id: unknown): id is NadiamsaNamingId {
  return NADIAMSA_NAMINGS.some((naming) => naming.id === id);
}

// 每列十個，方便對照序號。
const DEVA_KERALAM: readonly string[] = [
  // 1–10
  "Vasudha", "Vaishnavi", "Braahmi", "Kalakoota", "Sankari", "Sudhakarasama", "Saumya", "Suraa", "Maaya", "Manoharaa",
  // 11–20
  "Maadhavi", "Manjuswana", "Ghoraa", "Kumbhini", "Kutilaa", "Prabhaa", "Paraa", "Payaswini", "Maala", "Jagathi",
  // 21–30
  "Jarjhari", "Dhruvaa", "Musalaa", "Mudgala (Mudgara)", "Pasaa", "Chambaka", "Daamini", "Mahi", "Kalushaa", "Kamalaa",
  // 31–40
  "Kanthaa", "Kaalaa", "Karikaraa", "Kshamaa", "Durdharaa", "Durbhagaa", "Viswa", "Visirnaa", "Vihwala", "Anilaa",
  // 41–50
  "Bhima", "Sukhaprada", "Snigdha", "Sodaraa", "Surasundari", "Amrutaprasini", "Kaala (Karalaa)", "Kamadrukkara-Veerini", "Gahwaraa", "Kundini",
  // 51–60
  "Kanthaa", "Vishakhya (Vishaa)", "Vishanaasini", "Nirmada", "Seethala", "Nimnaa", "Preeta", "Priyavivardhani", "Manaadha (Maanaghna)", "Durbhaga",
  // 61–70
  "Chitraa", "Vichitra", "Chiranjivini", "Bhoopa", "Gadaaharaa", "Naalaa", "Gaalavee", "Nirmalaa", "Nadi", "Sudha",
  // 71–80
  "Mritamsuga", "Kaali", "Kaalika", "Kalushankura", "Trailokyamohanakari", "Mahaamaayaa", "Suseethala", "Sukhadaa", "Suprabhaa", "Sobhaa",
  // 81–90
  "Sobhana", "Sivadaa", "Siva", "Balaa", "Jwalaa", "Gadaa", "Gaadaa", "Sootana (Nootana)", "Sumanoharaa", "Somavalli",
  // 91–100
  "Somalatha", "Mangala", "Mudrika", "Sudha", "Melaa", "Apavargaa", "Pasyathaa", "Navaneetha", "Nisachari", "Nivrithi",
  // 101–110
  "Nirgathaa", "Saaraa", "Samagaa", "Samadaa", "Samaa", "Viswambharaa", "Kumari", "Kokila", "Kunjarakrithi", "Indra",
  // 111–120
  "Swaahaa", "Swadha", "Vahni", "Peethaa", "Yakshi", "Achalaprabha", "Saarini", "Madhuraa", "Maitri", "Harini",
  // 121–130
  "Haarini", "Maruthaa", "Dhananjaya", "Dhanakari", "Dhanada", "Kachchapa", "Ambuja", "Isaani", "Soolini", "Raudri",
  // 131–140
  "Sivaasivakari", "Kalaa", "Kundaa", "Mukundaa", "Paratha (Bharata)", "Kadali", "Smaraa", "Basitha", "Kodala", "Kokilamsa",
  // 141–150
  "Kaamini", "Kalasodbhava", "Viraprasoo", "Sangaraa", "Sathayagna", "Sataavari", "Sragvi", "Paatalini", "Naagapankaja", "Parameswari",
];

// 與原表第 4 欄的兩處差別（照通行軟體在這個選項下的排法；用不同的盤核對過序號 59–62、64、76、77、
// 88、90、93、94、96–98、106、117 等處，兩處差別的確切位置則是由這些核對點推定的）：
//   1. 原表第 53 列印的是「Raudra/Kaantha」兩個名稱，這裡分成第 53、54 號，後面的名稱順延一號。
//   2. 原表第 113、114 列的 Rakshajala 與 Plava 是同一個梵文詞（Rakshajalaplava）拆成的兩列，
//      這裡併回第 114 號，從第 115 號起又與原表的列號相同。
const CG_RAJAN: readonly string[] = [
  // 1–10
  "Vasudha", "Vaishnavi", "Brahmi", "Kalakoota", "Sankari", "Sadaakari", "Samaa", "Saumya", "Suraa", "Maaya",
  // 11–20
  "Manoharaa", "Maadhavi", "Manjuswana", "Ghoraa", "Kumbhini", "Kutilaa", "Prabhaa", "Paraa", "Payaswini", "Maala",
  // 21–30
  "Jagathi", "Jarjharaa", "Dhruva", "Musalaa", "Mudgara", "Pasaa", "Champaka", "Daamini", "Mahi", "Kalushaa",
  // 31–40
  "Kamalaa", "Kantha", "Kaalaa", "Karikaraa", "Kshamaa", "Durdhuraa", "Durbhagaa", "Viswa", "Visirnaa", "Vikata Viswala",
  // 41–50
  "Aavilaa", "Vidrumaa", "Sukhada", "Snigdha", "Sodaraa", "Surasundari", "Amrithaplavini", "Karalaa", "Kaamadhuk", "Karaveerani",
  // 51–60
  "Gahvaraa", "Kundini", "Raudra", "Kaantha", "Vishaa", "Vishavinaasini", "Nirmadaa", "Seethalaa", "Nimnaa", "Pirida (Preeta)",
  // 61–70
  "Priyavaasini", "Maanaghna", "Durbhagaa", "Chitraa (Chittaa)", "Chitrini", "Chiranjeevani", "Virupa (Bhoopa)", "Gadaharaa", "Naala", "Nalini",
  // 71–80
  "Nirmala", "Nadi", "Sadamritamsukala", "Chapalaa", "Saankuraa", "Trailokyamohanakari", "Mahaamaari (Mahaamaayaa)", "Suseethala", "Sumatha (Subhaga)", "Suprabhaa",
  // 81–90
  "Sobhaa", "Sobhana", "Sivadaa", "Siva", "Balaa", "Jwalaa", "Gadaa", "Gaadaa", "Nootanaa", "Sumanoharaa",
  // 91–100
  "Somavalli", "Somalatha", "Mangala", "Mudrika", "Sootha", "Mokshapavarga", "Valayaa", "Navaneetha", "Nisakari", "Nirvrithi",
  // 101–110
  "Nigadaa", "Saara (Sauraa)", "Sangeetha", "Sumathaa", "Viswambhara", "Kumari", "Kokila", "Kunjarakrithi", "Aindira", "Swaahaa",
  // 111–120
  "Swaraa", "Vahni", "Preethi", "Rakshajalaplava", "Vaaruni", "Madiraa", "Maitri", "Haarini", "Harini", "Maruth",
  // 121–130
  "Dhananjaya", "Dhanakari", "Dhanadaa", "Mricchaya", "Ambuja", "Isaani", "Thoolini", "Raudri", "Sivaa", "Sivakari",
  // 131–140
  "Kalaa", "Kunda", "Mukunda", "Bharatha", "Pasithaa", "Kandini", "Smaraa", "Kunthala", "Kokila", "Paapa",
  // 141–150
  "Kaamini", "Kalasodhbhava", "Viraprasoo", "Sankara", "Sathayaghna", "Sadaavari", "Brahvi (Virahapa)", "Paatalini", "Pankajaa", "Parameswari",
];

/** 兩套名稱；陣列的第 0 個是第 1 號 */
export const NADIAMSA_NAMES: Readonly<Record<NadiamsaNamingId, readonly string[]>> = {
  "deva-keralam": DEVA_KERALAM,
  "cg-rajan": CG_RAJAN,
};

/** D150 設定裡代表不等分的算法代號（vargaMethods.ts 的 VARGA_METHODS[150]） */
const UNEQUAL_METHOD = "unequal";

/** 等分（每份 12′）時這個黃經在星座裡是第幾份（0 到 149，從星座開頭數起） */
function equalPart(longitude: number): { rashi: number; part: number } {
  const lon = norm360(longitude);
  // 與 varga.ts 同一種算式：全黃道切成 12 × 150 份，分界上的度數算進後一份
  const index = Math.min(12 * NADIAMSA_COUNT - 1, Math.floor((lon * (12 * NADIAMSA_COUNT)) / 360));
  const rashi = Math.floor(index / NADIAMSA_COUNT);
  return { rashi, part: index - rashi * NADIAMSA_COUNT };
}

/**
 * 這個黃經的 Nadiamsa 序號（1 到 150）。
 * methodId 是 D150 選用的劃分方式：「unequal」為不等分（十六分盤的分界疊成 150 段），其餘一律等分。
 * 兩種劃分的數法相同：啟動星座順數、固定星座逆數、變動星座從第 76 個數起。
 */
export function nadiamsaNumber(longitude: number, methodId?: string | null): number {
  if (methodId === UNEQUAL_METHOD) return nadiamsaIndex(longitude) + 1;
  const { rashi, part } = equalPart(longitude);
  const half = NADIAMSA_COUNT / 2;
  // rashi % 3：0 = 啟動、1 = 固定、2 = 變動
  return [part, NADIAMSA_COUNT - 1 - part, (part + half) % NADIAMSA_COUNT][rashi % 3] + 1;
}

/** 指定名稱體系裡第 number 號（1 到 150）的名稱；體系代號不認得時用預設的那一套 */
export function nadiamsaName(number: number, naming?: string | null): string {
  if (!Number.isInteger(number) || number < 1 || number > NADIAMSA_COUNT) {
    throw new RangeError(`Nadiamsa 序號必須是 1 到 ${NADIAMSA_COUNT} 的整數，收到 ${number}`);
  }
  const id = isNadiamsaNaming(naming) ? naming : DEFAULT_NADIAMSA_NAMING;
  return NADIAMSA_NAMES[id][number - 1];
}

export interface NadiamsaInfo {
  /** 序號，1 到 150 */
  number: number;
  /** 所選名稱體系裡這一號的名稱 */
  name: string;
}

/** 一個黃經的 Nadiamsa 序號與名稱 */
export function nadiamsaOf(longitude: number, methodId?: string | null, naming?: string | null): NadiamsaInfo {
  const number = nadiamsaNumber(longitude, methodId);
  return { number, name: nadiamsaName(number, naming) };
}

export interface NadiamsaRow extends NadiamsaInfo {
  /** lagna 或行星代號 */
  id: "lagna" | GrahaId;
}

/** 上升與九曜的 Nadiamsa 序號與名稱（依本命盤的黃經；沒有上升時不列上升） */
export function nadiamsaRows(chart: ChartFacts, methodId?: string | null, naming?: string | null): NadiamsaRow[] {
  const rows: NadiamsaRow[] = [];
  if (chart.lagna) rows.push({ id: "lagna", ...nadiamsaOf(chart.lagna.longitude, methodId, naming) });
  for (const g of chart.grahas) rows.push({ id: g.id, ...nadiamsaOf(g.longitude, methodId, naming) });
  return rows;
}
