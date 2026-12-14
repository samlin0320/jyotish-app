// SPDX-License-Identifier: AGPL-3.0-only
// 特殊點：特殊上升點、Varnada、Sphuta（組合點）與其他衍生點。純函式，不碰星曆。
//
// 出處與公式（黃經一律是恆星黃經；t 是日出到出生的分鐘數，S 是日出那一刻的太陽黃經）：
//
// 特殊上升點（Brihat Parashara Hora Shastra〈特殊上升〉章）
//   Bhava Lagna    = S + t/4°       每 5 ghati（2 小時）走一個星座
//   Hora Lagna     = S + t/2°       每 2.5 ghati（1 小時）走一個星座
//   Ghati Lagna    = S + 1.25t°     每 1 ghati（24 分鐘）走一個星座
//   Vighati Lagna  = S + 75t°       每 1 vighati（24 秒）走一個星座。BPHS 只列到 Ghati Lagna，
//                                   這一項是依同一條規則往下延伸的；出生時間差 1 秒就差 1.25°。
//   Pranapada      = S + 5t° + 修正  BPHS 第 3 章：把時間換成 vighati 再除以 15，得到的星座度數加到太陽上；
//                                   太陽在活動星座不修正，在固定星座加 240°，在變動星座加 120°。
//   Sree Lagna     = 上升 + 月亮在所在月宿走過的比例 × 360°
//   Indu Lagna     = 從月亮星座起算的第 n 個星座；n 由「上升起算第九宮主」與「月亮起算第九宮主」的 Kala 相加、
//                    除以 12 取餘數（餘 0 當作 12）。Kala：日 30、月 16、火 6、水 8、木 10、金 12、土 1。
//                    這是只到星座的點，度數沿用月亮的度數。
//
// 起算的太陽黃經：上面的 S 依典籍是日出那一刻的太陽。另一種做法改用出生時刻的太陽黃經（太陽一天走大約 1°，
// 所以白天出生最多差半度、日出前出生最多差 1°），時間 t 仍然從日出算起。Bhava／Hora／Ghati／Vighati Lagna
// 與 Pranapada 可以分開指定（SpecialPointsInput 的 lagnaSun、pranapadaSun）；Pranapada 的修正看的是
// 實際代入的那個太陽黃經所在的星座。Varnada 用的 Hora Lagna 跟著 lagnaSun 走。
//
// Savayava Hora Lagna、Savayava Ghati Lagna（規則是從參考站的畫面歸納出來的，不是照某一本典籍的條文寫的）
//   Jaimini 一系流傳的算法：把出生時間換成 ghati，Hora Lagna 每 2.5 ghati、Ghati Lagna 每 1 ghati 走一個星座，
//   從哪裡起數、往哪個方向數看上升星座的奇偶（各家注本說法不一，有的說奇數上升從太陽、偶數上升從上升起數）。
//   參考站列的這兩項，用下面這條規則可以算到角分一致（核對了白天、夜晚、日出前，奇數與偶數上升共二十幾個時刻）：
//     f = 白天出生：日出到出生 ÷ 日出到日落；夜晚出生：日落到出生 ÷ 日落到次日日出
//         （也就是白天與夜晚不管實際長短，各自等分成 30 ghati；夜晚從日落重新起算）
//     Savayava Hora Lagna  = 上升 ± f × 360°   30 ghati 走 12 個星座
//     Savayava Ghati Lagna = 上升 ± f × 900°   30 ghati 走 30 個星座
//     上升在奇數星座取 +（順數），在偶數星座取 −（逆數）。
//   起點是上升本身的黃經，不用太陽，所以不受「起算的太陽」影響；日出日落的定義改了，f 會跟著變。
//
// Varnada Lagna（BPHS〈Varnada〉章）
//   上升與 Hora Lagna 各自換成數字：奇數星座從牡羊順數，偶數星座從雙魚逆數。
//   兩者同為奇數或同為偶數時相加，一奇一偶時相減（大減小）；得到的數字再依上升的奇偶，
//   從牡羊順數或從雙魚逆數，就是 Varnada 的星座。
//   第 n 宮的 Varnada（V2 到 V12）：把上升與 Hora Lagna 各往後移 n − 1 個星座，再用同一條規則。
//   這也是只到星座的點，度數沿用上升的度數。
//
// 其他
//   Bhrigu Bindu   = Rahu 到月亮（順行方向）的中點
//   Kunda          = 上升 × 81
//   Yogi 點        = 太陽 + 月亮 + 93°20′；Avayogi 點 = Yogi 點 + 186°40′
//   Tithi Sphuta   = 月亮 − 太陽；Yoga Sphuta = 太陽 + 月亮；Rahu Tithi Sphuta = Rahu − 太陽
//   Beeja Sphuta   = 太陽 + 金星 + 木星；Kshetra Sphuta = 月亮 + 火星 + 木星
//   Prana Sphuta   = 上升 × 5 + Gulika；Deha Sphuta = 月亮 × 8 + Gulika；Mrityu Sphuta = Gulika × 7 + 太陽
//   Sookshma Tri Sphuta = Prana + Deha + Mrityu
//   Tri Sphuta     = 上升 + 月亮 + Gulika；Chatus Sphuta = Tri Sphuta + 太陽；Pancha Sphuta = Chatus Sphuta + Rahu
//   （Sphuta 的定義出自 Prasna Marga 一系的問卜文獻；Gulika 預設取土星段起點的上升點，見 upagraha.ts。
//    有的流派把這幾條裡的 Gulika 換成 Maandi；要換的話由呼叫端把 Maandi 的黃經傳進 gulika 欄位。）
import { NAKSHATRA_SPAN, RASHI_LORDS } from "../constants";
import type { GrahaId } from "../types";
import { degreeInRashi, norm360, rashiOf } from "../zodiac";

export type SpecialGroup = "lagna" | "varnada" | "sphuta" | "derived";

export type SpecialKey =
  | "bhavaLagna"
  | "horaLagna"
  | "ghatiLagna"
  | "vighatiLagna"
  | "pranapada"
  | "sreeLagna"
  | "induLagna"
  | "savayavaHoraLagna"
  | "savayavaGhatiLagna"
  | `v${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`
  | "bhriguBindu"
  | "pranaSphuta"
  | "dehaSphuta"
  | "mrityuSphuta"
  | "sookshmaTriSphuta"
  | "tithiSphuta"
  | "yogaSphuta"
  | "rahuTithiSphuta"
  | "kshetraSphuta"
  | "beejaSphuta"
  | "triSphuta"
  | "chatusSphuta"
  | "panchaSphuta"
  | "kunda"
  | "yogi"
  | "avayogi";

export interface SpecialPoint {
  key: SpecialKey;
  group: SpecialGroup;
  /** 恆星黃經，0 到 360 */
  longitude: number;
}

/** Indu Lagna 用的 Kala 數 */
export const INDU_KALA: Partial<Record<GrahaId, number>> = {
  sun: 30,
  moon: 16,
  mars: 6,
  mercury: 8,
  jupiter: 10,
  venus: 12,
  saturn: 1,
};

const BHAVA_RATE = 0.25;
const HORA_RATE = 0.5;
const GHATI_RATE = 1.25;
const VIGHATI_RATE = 75;
const PRANAPADA_RATE = 5;

/** 由起算的太陽黃經（預設是日出那一刻的太陽）與日出後經過的分鐘數推進的上升點 */
export function movingLagna(sunAtSunrise: number, minutesSinceSunrise: number, degreesPerMinute: number): number {
  return norm360(sunAtSunrise + minutesSinceSunrise * degreesPerMinute);
}

/** Pranapada Lagna。修正量看的是代入的這個太陽黃經所在的星座 */
export function pranapadaLagna(sunAtSunrise: number, minutesSinceSunrise: number): number {
  const quality = rashiOf(sunAtSunrise) % 3; // 0 活動、1 固定、2 變動
  const correction = quality === 0 ? 0 : quality === 1 ? 240 : 120;
  return norm360(sunAtSunrise + minutesSinceSunrise * PRANAPADA_RATE + correction);
}

/** Sree Lagna */
export function sreeLagna(lagna: number, moon: number): number {
  const fraction = (norm360(moon) % NAKSHATRA_SPAN) / NAKSHATRA_SPAN;
  return norm360(lagna + fraction * 360);
}

/** Indu Lagna 的星座，0 到 11 */
export function induLagnaRashi(lagnaRashi: number, moonRashi: number): number {
  const kala = (rashi: number) => INDU_KALA[RASHI_LORDS[(rashi + 8) % 12]] ?? 0;
  const remainder = (kala(lagnaRashi) + kala(moonRashi)) % 12;
  const count = remainder === 0 ? 12 : remainder;
  return (moonRashi + count - 1) % 12;
}

/** 白天或夜晚的 30 ghati 裡，Savayava Hora Lagna 走 12 個星座、Savayava Ghati Lagna 走 30 個星座 */
export const SAVAYAVA_HORA_SPAN = 360;
export const SAVAYAVA_GHATI_SPAN = 900;

/**
 * Savayava Hora／Ghati Lagna：從上升出發，上升在奇數星座順數、在偶數星座逆數。
 * @param periodFraction 出生時刻在所屬的白天（日出到日落）或夜晚（日落到次日日出）裡走過的比例，0 到 1
 * @param span 整段白天或夜晚走的度數（SAVAYAVA_HORA_SPAN 或 SAVAYAVA_GHATI_SPAN）
 */
export function savayavaLagna(lagna: number, periodFraction: number, span: number): number {
  const direction = rashiOf(lagna) % 2 === 0 ? 1 : -1; // 牡羊（0）是奇數星座
  return norm360(lagna + direction * periodFraction * span);
}

/** Varnada 的星座，0 到 11。lagnaRashi、horaRashi 是（已經依宮位往後移過的）上升與 Hora Lagna 星座 */
export function varnadaRashi(lagnaRashi: number, horaRashi: number): number {
  const odd = (rashi: number) => rashi % 2 === 0; // 牡羊（0）是奇數星座
  const count = (rashi: number) => (odd(rashi) ? rashi + 1 : 12 - rashi);
  const a = count(lagnaRashi);
  const b = count(horaRashi);
  const raw = odd(lagnaRashi) === odd(horaRashi) ? a + b : Math.abs(a - b);
  const n = ((raw + 11) % 12) + 1; // 1 到 12；0 當作 12
  return odd(lagnaRashi) ? n - 1 : 12 - n;
}

/** Bhrigu Bindu：從 Rahu 順行到月亮的中點 */
export function bhriguBindu(rahu: number, moon: number): number {
  return norm360(rahu + norm360(moon - rahu) / 2);
}

export interface SpecialPointsInput {
  /** 出生時刻的恆星黃經 */
  lagna: number;
  sun: number;
  moon: number;
  mars: number;
  jupiter: number;
  venus: number;
  rahu: number;
  /** 日出那一刻的太陽恆星黃經 */
  sunAtSunrise: number;
  /** 日出到出生的分鐘數 */
  minutesSinceSunrise: number;
  /** Bhava、Hora、Ghati、Vighati Lagna 起算的太陽恆星黃經；省略時用 sunAtSunrise */
  lagnaSun?: number;
  /** Pranapada 起算的太陽恆星黃經；省略時用 sunAtSunrise */
  pranapadaSun?: number;
  /**
   * 出生時刻在所屬的白天（日出到日落）或夜晚（日落到次日日出）裡走過的比例，0 到 1；
   * Savayava Hora／Ghati Lagna 要用。省略或 null 時這兩項不列
   */
  periodFraction?: number | null;
  /**
   * 組合點（Sphuta）裡代入的 Gulika 恆星黃經（要改用 Maandi 的流派就傳 Maandi 的黃經）；
   * 算不出來時為 null，相關的 Sphuta 會省略
   */
  gulika: number | null;
}

/** 全部特殊點，依分頁顯示的順序排列 */
export function computeSpecialPoints(input: SpecialPointsInput): SpecialPoint[] {
  const { lagna, sun, moon, mars, jupiter, venus, rahu, minutesSinceSunrise: t, gulika } = input;
  const s = input.lagnaSun ?? input.sunAtSunrise;
  const points: SpecialPoint[] = [];
  const add = (key: SpecialKey, group: SpecialGroup, longitude: number) =>
    points.push({ key, group, longitude: norm360(longitude) });

  const hora = movingLagna(s, t, HORA_RATE);
  add("bhavaLagna", "lagna", movingLagna(s, t, BHAVA_RATE));
  add("horaLagna", "lagna", hora);
  add("ghatiLagna", "lagna", movingLagna(s, t, GHATI_RATE));
  add("vighatiLagna", "lagna", movingLagna(s, t, VIGHATI_RATE));
  add("pranapada", "lagna", pranapadaLagna(input.pranapadaSun ?? input.sunAtSunrise, t));
  add("sreeLagna", "lagna", sreeLagna(lagna, moon));
  add("induLagna", "lagna", induLagnaRashi(rashiOf(lagna), rashiOf(moon)) * 30 + degreeInRashi(moon));
  if (typeof input.periodFraction === "number") {
    add("savayavaHoraLagna", "lagna", savayavaLagna(lagna, input.periodFraction, SAVAYAVA_HORA_SPAN));
    add("savayavaGhatiLagna", "lagna", savayavaLagna(lagna, input.periodFraction, SAVAYAVA_GHATI_SPAN));
  }

  const lagnaRashi = rashiOf(lagna);
  const horaRashi = rashiOf(hora);
  for (let house = 1; house <= 12; house++) {
    const rashi = varnadaRashi((lagnaRashi + house - 1) % 12, (horaRashi + house - 1) % 12);
    add(`v${house}` as SpecialKey, "varnada", rashi * 30 + degreeInRashi(lagna));
  }

  add("bhriguBindu", "derived", bhriguBindu(rahu, moon));

  if (gulika !== null) {
    const prana = norm360(lagna * 5 + gulika);
    const deha = norm360(moon * 8 + gulika);
    const mrityu = norm360(gulika * 7 + sun);
    add("pranaSphuta", "sphuta", prana);
    add("dehaSphuta", "sphuta", deha);
    add("mrityuSphuta", "sphuta", mrityu);
    add("sookshmaTriSphuta", "sphuta", prana + deha + mrityu);
  }
  add("tithiSphuta", "sphuta", moon - sun);
  add("yogaSphuta", "sphuta", sun + moon);
  add("rahuTithiSphuta", "sphuta", rahu - sun);
  add("kshetraSphuta", "sphuta", moon + mars + jupiter);
  add("beejaSphuta", "sphuta", sun + venus + jupiter);
  if (gulika !== null) {
    const tri = norm360(lagna + moon + gulika);
    add("triSphuta", "sphuta", tri);
    add("chatusSphuta", "sphuta", tri + sun);
    add("panchaSphuta", "sphuta", tri + sun + rahu);
  }

  add("kunda", "derived", lagna * 81);
  const yogi = norm360(sun + moon + 93 + 20 / 60);
  add("yogi", "derived", yogi);
  add("avayogi", "derived", yogi + 186 + 40 / 60);
  return points;
}
