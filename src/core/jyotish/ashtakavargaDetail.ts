// SPDX-License-Identifier: AGPL-3.0-only
// 八分點（Ashtakavarga）的延伸計算：Prastara 明細、Kakshya、兩道約減（Shodhana）與 Pinda。
// BAV／SAV 本身在 ashtakavarga.ts，這裡只在它的結果上做整數運算，不依賴星曆、React 或瀏覽器 API。
//
// 採用的規則：
//   - Prastarashtakavarga：把一張 BAV 攤開成「八個貢獻來源 × 十二星座」的 0／1 表。
//   - Kakshya：每個星座分成八段，每段 3°45′，主星依序是土星、木星、火星、太陽、金星、水星、月亮、上升
//     （通行的排法，由慢到快）。
//   - Trikona Shodhana：同一組三方星座（1-5-9、2-6-10、3-7-11、4-8-12）各減去三者中最小的值。
//     BPHS 的「三者之一為零就不減」「三者相等全部歸零」兩句，用「減去最小值」算出來結果相同。
//     另有一派主張「三者有兩個是零，第三個也歸零」，這裡不採用；參考站的三筆示範盤沒有出現這種情形，無從核對。
//   - Ekadhipatya Shodhana：同一顆星主管的兩個星座成對處理（巨蟹、獅子不處理），規則見 reducePair。
//   - Rasi Pinda、Graha Pinda、Sodhya Pinda：約減後的點數乘上 Rasi Gunakara 與 Graha Gunakara。
//   - Pinda 對應星宿／星座：P. V. R. Narasimha Rao《Vedic Astrology: An Integrated Approach》的算法
//     （參考站標示的出處是該書 25.6 節），見 pindaMap。
// 與參考站三筆公開示範盤核對的結果寫在各處的註解與測試裡。
import { SEVEN } from "../constants";
import { SOURCES, type AshtakavargaPositions, type AshtakavargaSource, type AshtakavargaTarget, type Bhinnashtakavarga } from "./ashtakavarga";

type SevenId = Exclude<AshtakavargaSource, "lagna">;

/** 一段 Kakshya 的寬度（度）：30° ÷ 8 */
export const KAKSHYA_SPAN = 3.75;
/** 一個星座裡的 Kakshya 段數 */
export const KAKSHYA_COUNT = 8;
/** 八段 Kakshya 的主星，從星座的 0° 起 */
export const KAKSHYA_LORDS: readonly AshtakavargaSource[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon", "lagna"];

/**
 * Rasi Gunakara（星座乘數），索引 0 = Mesha。
 * 處女座的乘數各書有 5 與 6 兩種寫法。這裡的 6 是由參考站畫面歸納的：用 2000-03-01 示範盤定出來，
 * 再用另外兩筆示範盤（共 16 張表）做樣本外驗證，Rasi Pinda 全部一致；改成 5 就對不上。
 */
export const RASHI_GUNAKARA: readonly number[] = [7, 10, 8, 4, 10, 6, 7, 8, 9, 5, 11, 12];

/** Graha Gunakara（行星乘數） */
export const GRAHA_GUNAKARA: Record<SevenId, number> = {
  sun: 5,
  moon: 5,
  mars: 8,
  mercury: 5,
  jupiter: 10,
  venus: 7,
  saturn: 5,
};

const SEVEN_SOURCES = SEVEN as SevenId[];
const NAKSHATRA_COUNT = 27;
const RASHI_COUNT = 12;

export interface PrastaraRow {
  source: AshtakavargaSource;
  /** 十二星座各有沒有給點（1／0），索引 0 = Mesha */
  bindus: number[];
  total: number;
}

export interface PrastaraTable {
  target: AshtakavargaTarget;
  /** 順序同 SOURCES：七曜，最後是上升 */
  rows: PrastaraRow[];
  /** 逐星座加總，等於這個對象的 BAV */
  points: number[];
}

/** 把一張 BAV 攤開成 Prastara 明細 */
export function prastaraOf(bav: Bhinnashtakavarga): PrastaraTable {
  const rows = SOURCES.map((source) => {
    const bindus = bav.contributors.map((list): number => (list.includes(source) ? 1 : 0));
    return { source, bindus, total: bindus.reduce((a, b) => a + b, 0) };
  });
  return { target: bav.target, rows, points: [...bav.points] };
}

export interface KakshyaResult {
  target: AshtakavargaTarget;
  /** 所在星座，0 = Mesha */
  rashi: number;
  /** 第幾段，1 到 8 */
  segment: number;
  lord: AshtakavargaSource;
  /** 這一段的主星在這個對象的 BAV 裡，有沒有在這個星座給點 */
  bindu: boolean;
}

/** 星座內度數落在第幾段 Kakshya（1 到 8） */
export function kakshyaSegment(degree: number): number {
  if (!Number.isFinite(degree) || degree < 0 || degree > 30) throw new RangeError(`星座內度數必須在 0 到 30 之間：${degree}`);
  return Math.min(KAKSHYA_COUNT, Math.floor(degree / KAKSHYA_SPAN) + 1);
}

/** 某個對象目前所在的 Kakshya，以及該段主星有沒有在這張 BAV 的這個星座給點 */
export function kakshyaOf(bav: Bhinnashtakavarga, rashi: number, degree: number): KakshyaResult {
  const segment = kakshyaSegment(degree);
  const lord = KAKSHYA_LORDS[segment - 1];
  return { target: bav.target, rashi, segment, lord, bindu: bav.contributors[rashi].includes(lord) };
}

/** Trikona Shodhana：每組三方星座各減去三者中最小的值 */
export function trikonaShodhana(points: readonly number[]): number[] {
  return points.map((value, rashi) => value - Math.min(points[rashi % 4], points[(rashi % 4) + 4], points[(rashi % 4) + 8]));
}

/** 同一顆星主管的星座對（0 = Mesha）；巨蟹與獅子各只有一座，不在內 */
export const EKADHIPATYA_PAIRS: readonly (readonly [number, number])[] = [
  [0, 7],
  [1, 6],
  [2, 5],
  [8, 11],
  [9, 10],
];

interface PairSide {
  value: number;
  occupied: boolean;
}

/**
 * 一對同主星星座的約減（BPHS 的通行讀法，與 P. V. R. Narasimha Rao 教材相同）：
 *   1. 兩座都有星，或其中一座是 0：不動。
 *   2. 兩座都沒有星：相等就都歸零；不等就都取較小的值。
 *   3. 一座有星、一座沒有：有星的那座不動；沒星的那座如果比較大就降到和有星的一樣，否則歸零。
 * 第 3 條「沒星的比較大」另有「相減」的讀法（BPHS Santhanam 英譯），結果會不同；
 * 參考站三筆示範盤（例如 2000-03-01 盤月亮那一張：牡羊 1 有星、天蠍 3 沒星，結果是 1 而不是 2）用的是「降到一樣」。
 */
function reducePair(a: PairSide, b: PairSide): [number, number] {
  if ((a.occupied && b.occupied) || a.value === 0 || b.value === 0) return [a.value, b.value];
  if (!a.occupied && !b.occupied) {
    const lower = a.value === b.value ? 0 : Math.min(a.value, b.value);
    return [lower, lower];
  }
  const [held, empty] = a.occupied ? [a, b] : [b, a];
  const reduced = empty.value > held.value ? held.value : 0;
  return a.occupied ? [held.value, reduced] : [reduced, held.value];
}

/**
 * Ekadhipatya Shodhana，接在 Trikona Shodhana 之後做。
 * occupied：有七曜落入的星座（Rahu、Ketu 與上升不算佔據）。
 */
export function ekadhipatyaShodhana(points: readonly number[], occupied: ReadonlySet<number>): number[] {
  const result = [...points];
  for (const [first, second] of EKADHIPATYA_PAIRS) {
    const [a, b] = reducePair(
      { value: points[first], occupied: occupied.has(first) },
      { value: points[second], occupied: occupied.has(second) },
    );
    result[first] = a;
    result[second] = b;
  }
  return result;
}

export interface AshtakavargaReduction {
  target: AshtakavargaTarget;
  /** 原始 BAV，索引 0 = Mesha */
  raw: number[];
  /** Trikona Shodhana 之後 */
  trikona: number[];
  /** 再做 Ekadhipatya Shodhana 之後 */
  ekadhipatya: number[];
  /** 約減後的點數 × Rasi Gunakara，十二座加總 */
  rashiPinda: number;
  /** 七曜所在星座的約減後點數 × 該星的 Graha Gunakara，加總 */
  grahaPinda: number;
  /** Rasi Pinda + Graha Pinda */
  sodhyaPinda: number;
}

/** 有七曜落入的星座 */
export function occupiedRashis(positions: AshtakavargaPositions): Set<number> {
  return new Set(SEVEN_SOURCES.map((id) => positions[id]));
}

/** 一張 BAV 的兩道約減與三個 Pinda */
export function reduceBav(bav: Bhinnashtakavarga, positions: AshtakavargaPositions): AshtakavargaReduction {
  const trikona = trikonaShodhana(bav.points);
  const ekadhipatya = ekadhipatyaShodhana(trikona, occupiedRashis(positions));
  const rashiPinda = ekadhipatya.reduce((sum, value, rashi) => sum + value * RASHI_GUNAKARA[rashi], 0);
  const grahaPinda = SEVEN_SOURCES.reduce((sum, id) => sum + ekadhipatya[positions[id]] * GRAHA_GUNAKARA[id], 0);
  return { target: bav.target, raw: [...bav.points], trikona, ekadhipatya, rashiPinda, grahaPinda, sodhyaPinda: rashiPinda + grahaPinda };
}

export interface PindaMapRow {
  /** 從這顆星所在星座起算的宮位，1 到 12 */
  house: number;
  /** 該宮的星座，0 = Mesha */
  rashi: number;
  /** 這個星座的原始 BAV */
  bindus: number;
  /** Sodhya Pinda × 原始 BAV */
  product: number;
  /** 乘積除以 27 的餘數對應的星宿，1 到 27（餘 0 算 27） */
  nakshatra: number;
  /** 與對應星宿同一組（相隔九宿）的三個星宿，第一個就是對應星宿 */
  trineNakshatras: [number, number, number];
  /** 乘積除以 12 的餘數對應的星座，1 到 12（餘 0 算 12） */
  rashiNumber: number;
}

const wrap = (value: number, size: number): number => ((value - 1) % size) + 1;

/**
 * Pinda 對應的星宿與星座（P. V. R. Narasimha Rao 教材的算法）：
 * 從這顆星所在的星座起，十二宮各取「Sodhya Pinda × 該星座的原始 BAV」，
 * 除以 27 的餘數是星宿、除以 12 的餘數是星座，餘數 0 分別算第 27 宿、第 12 座。
 */
export function pindaMap(reduction: AshtakavargaReduction, startRashi: number): PindaMapRow[] {
  return Array.from({ length: RASHI_COUNT }, (_, offset) => {
    const rashi = (startRashi + offset) % RASHI_COUNT;
    const bindus = reduction.raw[rashi];
    const product = reduction.sodhyaPinda * bindus;
    const nakshatra = product % NAKSHATRA_COUNT || NAKSHATRA_COUNT;
    return {
      house: offset + 1,
      rashi,
      bindus,
      product,
      nakshatra,
      trineNakshatras: [nakshatra, wrap(nakshatra + 9, NAKSHATRA_COUNT), wrap(nakshatra + 18, NAKSHATRA_COUNT)],
      rashiNumber: product % RASHI_COUNT || RASHI_COUNT,
    };
  });
}
