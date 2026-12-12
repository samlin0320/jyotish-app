// SPDX-License-Identifier: AGPL-3.0-only
// 虛星（Upagraha）。純函式：太陽黃經、星期、晝夜的起迄時刻與「某時刻的上升點」都由外部傳入。
//
// 一、由太陽黃經推算的五個（Aprakasha Graha），出處：Brihat Parashara Hora Shastra 第 3 章：
//   Dhuma      = 太陽 + 133°20′
//   Vyatipata  = 360° − Dhuma
//   Parivesha  = Vyatipata + 180°
//   Indrachapa = 360° − Parivesha
//   Upaketu    = Indrachapa + 16°40′（等於太陽 − 30°）
//
// 二、依星期與晝夜分段的六個（Gulikadi），出處同章：
//   白天（日出到日落）與夜晚（日落到次日日出）各分成八等分。
//   白天從當日星期主星起，依星期順序（日、月、火、水、木、金、土）分給前七段，第八段無主；
//   夜晚改從「星期主星起算的第五個」開始，同樣前七段有主、第八段無主。
//   太陽的那一段是 Kaala，火星的是 Mrityu，水星的是 Artha Praharaka，木星的是 Yama Ghantaka，土星的是 Gulika。
//   虛星的黃經是該段某一時刻在出生地升起的上升點。
//
// 取段落的哪一個時刻，各派不同，所以六個都可以各自指定起點、中點或終點（UpagrahaInput.moments）。
// 沒有指定時採用的是：
//   Gulika：土星段的「起點」（BPHS 第 3 章明文：Gulika 段開始時升起的度數）。
//   Mandi：土星段的「中點」。另一種常見算法是 Phaladeepika／Uttara Kalamrita 的固定時刻
//          （白天依星期為日出後 26、22、18、14、10、6、2 ghati，夜晚為 10、6、2、26、22、18、14 ghati，
//          再依晝夜長短比例縮放），結果落在土星段的中段到尾端，與這裡的中點最多會差到 10 度左右。
//   Kaala、Mrityu、Artha Praharaka、Yama Ghantaka：各自段落的「中點」（P. V. R. Narasimha Rao
//          《Vedic Astrology: An Integrated Approach》的做法；BPHS 沒有明講）。
//
// 兩種排法：
//   "classical"：上面 BPHS 的寫法，前七段有主、第八段固定無主。傳統的 Yamaganda、Gulika 時段表
//                （例如星期五的 Yamaganda 在第七段）與它一致。這個檔案裡的函式不指定排法時用它。
//   "eightfold"：把「日、月、火、水、木、金、土、無主」當成八個一組循環，從起始主星接著排，
//                所以無主段跟在土星後面，不一定在第八段。它不是 BPHS 的規則，但本站比照的參考網站這樣排；
//                依使用者的決定（2026-12-11），「虛星」分頁預設用這一種，畫面上可以切回 "classical"。
// 土星的段落在兩種排法下相同，所以 Gulika 與 Mandi 不受影響。
import type { GrahaId } from "../types";
import { norm360 } from "../zodiac";

/** 星期主星，索引 0 = 星期日 */
export const WEEKDAY_LORDS: GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

export type SunUpagrahaKey = "dhuma" | "vyatipata" | "parivesha" | "indrachapa" | "upaketu";
export type KalaUpagrahaKey = "kaala" | "mrityu" | "arthaPraharaka" | "yamaGhantaka" | "gulika" | "mandi";
export type UpagrahaKey = SunUpagrahaKey | KalaUpagrahaKey;

export type PartScheme = "classical" | "eightfold";
export type PartMoment = "start" | "middle" | "end";

/** 由太陽黃經推算的五個虛星 */
export function sunUpagrahas(sunLongitude: number): Record<SunUpagrahaKey, number> {
  const dhuma = norm360(sunLongitude + 133 + 20 / 60);
  const vyatipata = norm360(360 - dhuma);
  const parivesha = norm360(vyatipata + 180);
  const indrachapa = norm360(360 - parivesha);
  const upaketu = norm360(indrachapa + 16 + 40 / 60);
  return { dhuma, vyatipata, parivesha, indrachapa, upaketu };
}

/**
 * 八個段落各自的主星；無主的段落為 null。
 * @param weekday 以日出為一日之始的星期，0 = 星期日
 * @param isNight 夜晚（日落到次日日出）的段落
 */
export function partLords(weekday: number, isNight: boolean, scheme: PartScheme = "classical"): (GrahaId | null)[] {
  const start = (((isNight ? weekday + 4 : weekday) % 7) + 7) % 7;
  if (scheme === "eightfold") {
    const cycle: (GrahaId | null)[] = [...WEEKDAY_LORDS, null];
    return Array.from({ length: 8 }, (_, i) => cycle[(start + i) % 8]);
  }
  return Array.from({ length: 8 }, (_, i) => (i < 7 ? WEEKDAY_LORDS[(start + i) % 7] : null));
}

/** 某顆行星的段落是第幾段（0 到 7） */
export function partIndexOf(planet: GrahaId, weekday: number, isNight: boolean, scheme: PartScheme = "classical"): number {
  const index = partLords(weekday, isNight, scheme).indexOf(planet);
  if (index < 0) throw new Error(`${planet} 沒有對應的段落`);
  return index;
}

/** 八等分之後，第 index 段的起點、中點或終點時刻 */
export function partMoment(periodStart: number, periodEnd: number, index: number, moment: PartMoment): number {
  const span = (periodEnd - periodStart) / 8;
  const offset = moment === "start" ? 0 : moment === "middle" ? 0.5 : 1;
  return periodStart + span * (index + offset);
}

/** 六個分段虛星各自屬於哪顆行星的段落、預設取段落的哪個時刻 */
export const KALA_UPAGRAHAS: { key: KalaUpagrahaKey; parent: GrahaId; moment: PartMoment }[] = [
  { key: "kaala", parent: "sun", moment: "middle" },
  { key: "mrityu", parent: "mars", moment: "middle" },
  { key: "arthaPraharaka", parent: "mercury", moment: "middle" },
  { key: "yamaGhantaka", parent: "jupiter", moment: "middle" },
  { key: "gulika", parent: "saturn", moment: "start" },
  { key: "mandi", parent: "saturn", moment: "middle" },
];

export const PART_MOMENTS: PartMoment[] = ["start", "middle", "end"];

/**
 * 各分段虛星改取段落的哪個時刻。鍵是 KalaUpagrahaKey；沒有列的（或不是起點、中點、終點的值）用預設。
 * 型別刻意放寬成字串鍵，方便直接接偏好設定裡存的物件。
 */
export type KalaMoments = { readonly [key: string]: PartMoment | undefined };

/** 某個分段虛星實際取用的時刻 */
export function kalaMomentOf(key: KalaUpagrahaKey, moments: KalaMoments = {}): PartMoment {
  const chosen = moments[key];
  if (chosen !== undefined && PART_MOMENTS.includes(chosen)) return chosen;
  return KALA_UPAGRAHAS.find((def) => def.key === key)!.moment;
}

export interface UpagrahaInput {
  /** 出生時刻太陽的恆星黃經 */
  sunLongitude: number;
  /** 以日出為一日之始的星期，0 = 星期日 */
  weekday: number;
  /** 出生在日落之後 */
  isNight: boolean;
  /** 白天出生：日出；夜晚出生：日落（儒略日 UT） */
  periodStart: number;
  /** 白天出生：日落；夜晚出生：次日日出 */
  periodEnd: number;
  /** 指定時刻在出生地升起的上升點恆星黃經 */
  ascendantAt(julianDayUt: number): number;
  scheme?: PartScheme;
  /** 各虛星改取段落的起點、中點或終點；省略的用預設 */
  moments?: KalaMoments;
}

export interface UpagrahaItem {
  key: UpagrahaKey;
  /** 恆星黃經，0 到 360 */
  longitude: number;
  /** 所屬的行星；由太陽黃經推算的五個為 null */
  parent: GrahaId | null;
  /** 分段虛星：第幾段（1 到 8）與取用的時刻 */
  part?: { index: number; moment: PartMoment; julianDay: number };
}

/** 十一個虛星，依慣用順序排列 */
export function computeUpagrahas(input: UpagrahaInput): UpagrahaItem[] {
  const fromSun = sunUpagrahas(input.sunLongitude);
  const items: UpagrahaItem[] = (Object.keys(fromSun) as SunUpagrahaKey[]).map((key) => ({
    key,
    longitude: fromSun[key],
    parent: null,
  }));
  for (const def of KALA_UPAGRAHAS) {
    const index = partIndexOf(def.parent, input.weekday, input.isNight, input.scheme);
    const moment = kalaMomentOf(def.key, input.moments);
    const julianDay = partMoment(input.periodStart, input.periodEnd, index, moment);
    items.push({
      key: def.key,
      longitude: norm360(input.ascendantAt(julianDay)),
      parent: def.parent,
      part: { index: index + 1, moment, julianDay },
    });
  }
  return items;
}
