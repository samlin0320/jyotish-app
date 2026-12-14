// SPDX-License-Identifier: AGPL-3.0-only
// 以星座為運主、依命盤配置決定順序與年數的五種 Dasha：
// Narayana、Lagna Kendradi、Sudasa、Drig、Chara（Parashara 的排法）。
//
// 規則依 P.V.R. Narasimha Rao《Vedic Astrology: An Integrated Approach》的 Rashi Dasha 各章：
//   · 年數：從星座數到它的主星所在的星座（奇足星座順數、偶足星座逆數），數到的序數減一；
//     主星在自己的星座是 12 年；主星擢升加一年、落陷減一年。第二輪每個星座是 12 減第一輪的年數。
//   · Vrischika 由 Mangal 或 Ketu、Kumbha 由 Shani 或 Rahu 主管，取較強的那一顆。
//   · 比較兩個星座強弱、決定順行或逆行、Shani 與 Ketu 的例外，見各函式的註解。
//   · Narayana 的次運：取主運星座與第七宮較強者，從它的主星所在的星座起逐宮排；起點是奇數星座順行、
//     偶數星座逆行；較強的那個星座有 Shani 則順行、有 Ketu 則反向（同書 Narayana Dasa 的次運一節）。
// 下列幾點書上沒有寫、或作者前後幾篇文章的說法不同，這裡的選擇是對照公開的示範命盤歸納出來的：
//   1. 只排主運與次運兩層，次運一律是主運的十二分之一。
//   2. Lagna Kendradi、Drig 的次運和 Narayana 的排法相同。
//   3. Chara 從上升星座起運（不比較上升、月亮、太陽三者）、年數照樣做擢升落陷的加減；
//      次運從主運星座與第七宮較強者起，依它是啟動、固定或變動星座的排法（變動星座是第 1、4、7、10、
//      5、8、11、2、9、12、3、6 個），奇數星座順行、偶數星座逆行，不套用 Shani、Ketu 的例外。
//   4. Sudasa 的次運把主運星座當成起運星座，照主運的排法（始宮、續宮、果宮）再排一次，套用 Shani、Ketu 的例外。
//   5. Drig 各組的方向也套用 Shani、Ketu 的例外。
//   6. 「Guru、Budha、主星」三者分開計數：主星剛好是 Guru 或 Budha 時算兩次。
// 細部選項（RashiDashaOptions，定義在 rashiDashaOptions.ts）的預設值就是上面這一套；其他選項值的規則：
//   · 主星只用 Mangal、Shani；擢升落陷不加減；不套用 Shani、Ketu 的例外：字面上的意思，沒有別的變化。
//   · Sudasa 依三組強弱起運：從 Sree Lagna 所在的星座順數，分成始宮、續宮、果宮三組（各四個星座），
//     每組從最強的星座起、依起運的方向每隔三個星座排；第一段在出生前已過的部分補在第二輪的同一個星座上。
//     這時次運有四種排法可選（SUDASA_SUBS）。
//   · Lagna Kendradi 的順逆改看上升星座：起運星座只會是上升星座或它的對宮，奇偶相同，所以排出來的結果一樣。
//   · Drig 的 Parasara 排法依 P.V.R. Narasimha Rao 2007 年談 Drigdasa 的文章：每組從帶頭的星座往最近的
//     被相位星座排（固定星座與奇數的變動星座順行，啟動星座與偶數的變動星座逆行），年數固定是 Sthira Dasha 的
//     7、8、9 年，只排一輪，不套用 Shani、Ketu 的例外；次運和 Chara 的排法相同。
//   · Chara 的 K. N. Rao 流派：主運與 Parashara 的排法相同，年數不做擢升落陷的加減，只排一輪；
//     次運從主運星座的下一個星座起逐宮排、主運星座排最後，主運星座起算的第九個星座是奇足星座則順行。
//   · Chara 的 Rangacharya 流派沒有找到公開的完整規則，是對照公開的示範命盤歸納出來的：
//     上升星座是奇數星座則順行；男從上升星座、女從依這個方向數的第四個星座起；主運依起運星座、次運依主運星座
//     是啟動（逐宮）、固定（每隔六個）、變動（第 1、5、9、2、6、10、3、7、11、4、8、12 個）來排；
//     主星只用 Mangal、Shani；年數的數法男女不同（見 rangacharyaYears）。
//     示範命盤的上升星座只有啟動與固定星座，變動星座起運時的順逆與主運排法沒有對照過。
// Rahu、Ketu 的擢升與落陷各派說法不同，這裡不做加減（與 chart.ts 的處理一致）。
// Vrischika、Kumbha 的兩顆主星依規則分不出強弱時（例如兩顆在同一個星座），採用原本的主星（Mangal、Shani），
// 並在結果裡註明（tiedCoLords）。
import { DAY_MS, EXALTATION, RASHI_LORDS } from "./constants";
import { validRashiDashaOptions, type RashiDashaOptions } from "./rashiDashaOptions";
import type { ChartFacts, GrahaId } from "./types";
import { norm360 } from "./zodiac";

export const RASHI_DASHA_IDS = ["narayana", "sudasa", "lagnaKendradi", "drig", "chara"] as const;
export type RashiDashaId = (typeof RASHI_DASHA_IDS)[number];

export const RASHI_DASHA_NAMES: Record<RashiDashaId, string> = {
  narayana: "Narayana",
  lagnaKendradi: "Lagna Kendradi",
  sudasa: "Sudasa",
  drig: "Drig",
  chara: "Chara",
};

/** 一個主運：星座、起訖時間，以及它的十二個次運的星座順序 */
export interface RashiDashaSpan {
  rashi: number;
  start: number;
  end: number;
  subRashis: readonly number[];
}

export interface RashiDashaPlan {
  system: RashiDashaId;
  /** 起運的星座 */
  seed: number;
  /** 主運順行（true）或逆行（false）；Drig 各組的方向不同，這裡是第一組的方向 */
  forward: boolean;
  /** 一輪十二個星座的順序 */
  order: readonly number[];
  /** 各星座第一輪的年數，索引 0 = Mesha；第二輪是 12 減這個數 */
  years: readonly number[];
  /** 各星座採用的主星 */
  lords: readonly GrahaId[];
  /** 兩輪的主運，年數為零的不列；第一段可能早於出生時刻開始（Sudasa） */
  spans: RashiDashaSpan[];
  /** 兩顆主星分不出強弱、改用原本主星的星座（只會是 Vrischika 7 或 Kumbha 10）；沒有時是空陣列 */
  tiedCoLords: readonly number[];
  /** 起運星座是怎麼定的 */
  seedBasis: RashiSeedBasis;
  /** 各星座的主星是怎麼定的，索引 0 = Mesha */
  lordReasons: readonly RashiLordReason[];
  /** 排了幾輪 */
  cycles: 1 | 2;
}

/**
 * 起運星座的依據：上升與第七宮較強者、Sree Lagna 所在的星座、Sree Lagna 的始宮裡最強的星座、
 * 第九宮、上升星座、從上升星座依順逆方向數的第四個星座
 */
export type RashiSeedBasis = "strongerOfLagnaSeventh" | "sreeLagna" | "strongestKendra" | "ninthHouse" | "lagna" | "fourthFromLagna";

/**
 * 星座主星的依據。single：只有一顆主星；traditional：設定為只用 Mangal、Shani。
 * 其餘是 Vrischika、Kumbha 比較兩顆主星時分出勝負的那一項（依 strongerCoLord 的順序），tied 是全部相同。
 */
export type RashiLordReason =
  | "single"
  | "traditional"
  | "bothInSign"
  | "otherInSign"
  | "occupants"
  | "aspects"
  | "exalted"
  | "modality"
  | "years"
  | "tied";

// ── 星座的性質 ──────────────────────────────────────────────────────────────

/** 奇足（Vishamapada）星座：Mesha、Vrishabha、Mithuna、Tula、Vrischika、Dhanus */
const ODD_FOOTED = [true, true, true, false, false, false, true, true, true, false, false, false];
const isOddRashi = (rashi: number) => rashi % 2 === 0;
/** 0 = 啟動（Chara）、1 = 固定（Sthira）、2 = 變動（Dvisvabhava） */
const modalityOf = (rashi: number) => rashi % 3;
const wrap = (rashi: number) => ((rashi % 12) + 12) % 12;

/** Rashi Drishti：啟動星座看固定星座（緊鄰的下一個除外）、固定看啟動（緊鄰的上一個除外）、變動星座互看 */
function rashiAspects(from: number, to: number): boolean {
  if (from === to) return false;
  const kind = modalityOf(from);
  if (kind === 2) return modalityOf(to) === 2;
  if (kind === 0) return modalityOf(to) === 1 && to !== wrap(from + 1);
  return modalityOf(to) === 0 && to !== wrap(from - 1);
}

// 從起點出發的十二個位置（以「隔幾個星座」表示），逆行時把間隔反過來數
const STEP_REGULAR = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
/** 每隔六個星座（第 1、6、11、4……個） */
const STEP_SIXTH = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];
/** 三方再接始宮：第 1、5、9、10、2、6、7、11、3、4、8、12 個 */
const STEP_TRINES = [0, 4, 8, 9, 1, 5, 6, 10, 2, 3, 7, 11];
/** 始宮、續宮、果宮：第 1、4、7、10、2、5、8、11、3、6、9、12 個 */
const STEP_KENDRADI = [0, 3, 6, 9, 1, 4, 7, 10, 2, 5, 8, 11];
/** 第 1、5、9 個各自帶出的始宮：第 1、4、7、10、5、8、11、2、9、12、3、6 個 */
const STEP_TRINE_KENDRAS = [0, 3, 6, 9, 4, 7, 10, 1, 8, 11, 2, 5];

/** 第 2、3……12 個，最後回到第 1 個 */
const STEP_FROM_NEXT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0];
/** 三方一組一組排：第 1、5、9、2、6、10、3、7、11、4、8、12 個 */
const STEP_TRINE_GROUPS = [0, 4, 8, 1, 5, 9, 2, 6, 10, 3, 7, 11];

function sequence(seed: number, steps: readonly number[], forward: boolean): number[] {
  return steps.map((step) => wrap(seed + (forward ? step : -step)));
}

// ── 命盤配置 ────────────────────────────────────────────────────────────────

interface Context {
  /** 各星座裡的星（九曜） */
  occupants: GrahaId[][];
  rashiOf: Record<GrahaId, number>;
  /** 在所在星座內的度數 */
  degreeOf: Record<GrahaId, number>;
  lordCache: (GrahaId | "pending" | undefined)[];
  /** 兩顆主星分不出強弱的星座 */
  tiedCoLords: Set<number>;
  /** Vrischika、Kumbha 的主星是哪一項比出來的 */
  lordReasons: Partial<Record<number, RashiLordReason>>;
  options: RashiDashaOptions;
}

/** 依體系把用不到的選項收斂成固定值：Chara 沒有 Shani、Ketu 的例外；各流派自己規定的項目不受其他選項影響 */
function effectiveOptions(system: RashiDashaId, options: RashiDashaOptions): RashiDashaOptions {
  if (system === "chara") {
    const base = { ...options, directionExceptions: false };
    if (options.charaSchool === "knRao") return { ...base, dignityYears: false };
    if (options.charaSchool === "rangacharya") return { ...base, dignityYears: false, coLords: "traditional" };
    return base;
  }
  if (system === "drig" && options.drigGrouping === "parasara") {
    return { ...options, dignityYears: false, directionExceptions: false };
  }
  return options;
}

function contextOf(facts: ChartFacts, options: RashiDashaOptions): Context {
  const occupants: GrahaId[][] = Array.from({ length: 12 }, () => []);
  const rashiOf = {} as Record<GrahaId, number>;
  const degreeOf = {} as Record<GrahaId, number>;
  for (const g of facts.grahas) {
    occupants[g.rashi].push(g.id);
    rashiOf[g.id] = g.rashi;
    degreeOf[g.id] = g.degree;
  }
  return { occupants, rashiOf, degreeOf, lordCache: [], tiedCoLords: new Set(), lordReasons: {}, options };
}

const isExalted = (ctx: Context, graha: GrahaId) => EXALTATION[graha]?.rashi === ctx.rashiOf[graha];
const isDebilitated = (ctx: Context, graha: GrahaId) => {
  const exalt = EXALTATION[graha];
  return exalt !== undefined && wrap(exalt.rashi + 6) === ctx.rashiOf[graha];
};

/** Guru、Budha 與指定的主星三者，各自在這個星座裡或以 Rashi Drishti 看到它就算一次（主星是 Guru 或 Budha 時算兩次） */
function aspectScore(ctx: Context, rashi: number, lord: GrahaId): number {
  const watchers: GrahaId[] = ["jupiter", "mercury", lord];
  return watchers.filter((graha) => ctx.rashiOf[graha] === rashi || rashiAspects(ctx.rashiOf[graha], rashi)).length;
}

/** 在所在星座內走了多遠；Rahu、Ketu 逆行，從星座的尾端算起 */
function advancement(ctx: Context, graha: GrahaId): number {
  return graha === "rahu" || graha === "ketu" ? 30 - ctx.degreeOf[graha] : ctx.degreeOf[graha];
}

const CO_LORD: Partial<Record<number, GrahaId>> = { 7: "ketu", 10: "rahu" };

/**
 * 星座的主星。Vrischika、Kumbha 有兩顆，依序比較：
 *   1. 只有一顆在這個星座裡：取另一顆；兩顆都在這個星座裡：取原本的主星（12 年）。
 *   2. 同座的星較多者。
 *   3. 與 Guru、Budha、所在星座的主星同座或被它們以 Rashi Drishti 看到較多者。
 *   4. 擢升者。
 *   5. 所在星座的自然力量：變動 > 固定 > 啟動。
 *   6. 算出來年數較長者。
 * 全部相同（包括兩顆在同一個星座）時取原本的主星，並記在 tiedCoLords。
 */
function lordOf(ctx: Context, rashi: number): GrahaId {
  const primary = RASHI_LORDS[rashi];
  const second = CO_LORD[rashi];
  if (!second || ctx.options.coLords === "traditional") return primary;
  const cached = ctx.lordCache[rashi];
  // 兩個雙主星座互相要用到對方的主星時，回頭的那一次用原本的主星，避免無窮遞迴
  if (cached === "pending") return primary;
  if (cached) return cached;
  ctx.lordCache[rashi] = "pending";
  const lord = strongerCoLord(ctx, rashi, primary, second);
  ctx.lordCache[rashi] = lord;
  return lord;
}

function strongerCoLord(ctx: Context, rashi: number, a: GrahaId, b: GrahaId): GrahaId {
  const ra = ctx.rashiOf[a];
  const rb = ctx.rashiOf[b];
  const decided = (reason: RashiLordReason, lord: GrahaId) => {
    ctx.lordReasons[rashi] = reason;
    return lord;
  };
  if (ra === rashi && rb === rashi) return decided("bothInSign", a);
  if (ra === rashi) return decided("otherInSign", b);
  if (rb === rashi) return decided("otherInSign", a);
  const tests: [RashiLordReason, (graha: GrahaId, at: number) => number][] = [
    ["occupants", (_, at) => ctx.occupants[at].length],
    ["aspects", (_, at) => aspectScore(ctx, at, lordOf(ctx, at))],
    ["exalted", (graha) => (isExalted(ctx, graha) ? 1 : 0)],
    ["modality", (_, at) => modalityOf(at)],
    ["years", (graha) => yearsFor(ctx, rashi, graha)],
  ];
  for (const [reason, test] of tests) {
    const va = test(a, ra);
    const vb = test(b, rb);
    if (va !== vb) return decided(reason, va > vb ? a : b);
  }
  ctx.tiedCoLords.add(rashi);
  return decided("tied", a);
}

/** 以指定的主星計算星座的年數 */
function yearsFor(ctx: Context, rashi: number, lord: GrahaId): number {
  const at = ctx.rashiOf[lord];
  if (at === rashi) return 12;
  const counted = ODD_FOOTED[rashi] ? wrap(at - rashi) : wrap(rashi - at);
  if (!ctx.options.dignityYears) return counted;
  return counted + (isExalted(ctx, lord) ? 1 : 0) - (isDebilitated(ctx, lord) ? 1 : 0);
}

/**
 * 兩個星座哪個較強，依序比較（前一項相同才看下一項）：
 *   1. 星較多者。
 *   2. Guru、Budha、自己的主星在裡面或以 Rashi Drishti 看到它較多者。
 *   3. 有擢升的星者。
 *   4. 主星落在奇偶不同的星座者。
 *   5. 自然力量：變動 > 固定 > 啟動。
 *   6. 主星在所在星座內走得較遠者。
 * 全部相同時取第一個。
 */
function strongerRashi(ctx: Context, a: number, b: number): number {
  const tests: ((rashi: number) => number)[] = [
    (rashi) => ctx.occupants[rashi].length,
    (rashi) => aspectScore(ctx, rashi, lordOf(ctx, rashi)),
    (rashi) => (ctx.occupants[rashi].some((graha) => isExalted(ctx, graha)) ? 1 : 0),
    (rashi) => (isOddRashi(ctx.rashiOf[lordOf(ctx, rashi)]) !== isOddRashi(rashi) ? 1 : 0),
    (rashi) => modalityOf(rashi),
    (rashi) => advancement(ctx, lordOf(ctx, rashi)),
  ];
  for (const test of tests) {
    const va = test(a);
    const vb = test(b);
    if (va !== vb) return va > vb ? a : b;
  }
  return a;
}

/** Sthira Dasha 的固定年數：啟動 7、固定 8、變動 9 */
const STHIRA_YEARS = [7, 8, 9];

/**
 * Rangacharya 流派的年數（由參考站的畫面歸納）。主星在自己的星座一律 12 年。
 * 男：從主星所在的星座數到這個星座，頭尾都算；主星在奇數星座順數、在偶數星座逆數。
 * 女：從這個星座數到主星所在的星座再減一；偶數星座順數、奇數星座逆數；主星在第七個星座是 10 年。
 */
function rangacharyaYears(ctx: Context, rashi: number, lord: GrahaId): number {
  const at = ctx.rashiOf[lord];
  if (at === rashi) return 12;
  if (ctx.options.rangacharyaGender === "female") {
    if (wrap(at - rashi) === 6) return 10;
    return isOddRashi(rashi) ? wrap(rashi - at) : wrap(at - rashi);
  }
  return (isOddRashi(at) ? wrap(rashi - at) : wrap(at - rashi)) + 1;
}

/** 順逆的例外：星座裡有 Shani 一律順行；有 Ketu 則與原本的方向相反 */
function withExceptions(ctx: Context, rashi: number, forward: boolean): boolean {
  if (!ctx.options.directionExceptions) return forward;
  if (ctx.occupants[rashi].includes("saturn")) return true;
  if (ctx.occupants[rashi].includes("ketu")) return !forward;
  return forward;
}

// ── 次運的順序 ──────────────────────────────────────────────────────────────

/** Narayana、Lagna Kendradi、Drig 共用 */
function narayanaSubs(ctx: Context, dasha: number): number[] {
  const strong = strongerRashi(ctx, dasha, wrap(dasha + 6));
  const start = ctx.rashiOf[lordOf(ctx, strong)];
  return sequence(start, STEP_REGULAR, withExceptions(ctx, strong, isOddRashi(start)));
}

function charaSubs(ctx: Context, dasha: number): number[] {
  const strong = strongerRashi(ctx, dasha, wrap(dasha + 6));
  const steps = [STEP_REGULAR, STEP_SIXTH, STEP_TRINE_KENDRAS][modalityOf(strong)];
  return sequence(strong, steps, isOddRashi(strong));
}

function sudasaSubs(ctx: Context, dasha: number): number[] {
  return sequence(dasha, STEP_KENDRADI, withExceptions(ctx, dasha, isOddRashi(dasha)));
}

/** 從主運星座起逐宮排 */
function regularSubs(ctx: Context, dasha: number): number[] {
  return sequence(dasha, STEP_REGULAR, withExceptions(ctx, dasha, isOddRashi(dasha)));
}

/** 從主運星座與對宮較強者起，始宮、續宮、果宮 */
function strongerKendradiSubs(ctx: Context, dasha: number): number[] {
  const strong = strongerRashi(ctx, dasha, wrap(dasha + 6));
  return sequence(strong, STEP_KENDRADI, withExceptions(ctx, strong, isOddRashi(strong)));
}

const SUDASA_SUBS: Record<RashiDashaOptions["sudasaSubOrder"], (ctx: Context, dasha: number) => number[]> = {
  lordOfStronger: narayanaSubs,
  dashaKendradi: sudasaSubs,
  dashaRegular: regularSubs,
  strongerKendradi: strongerKendradiSubs,
};

/** 從下一個星座起逐宮排、主運星座排最後；主運星座起算的第九個星座是奇足星座則順行 */
function nextSignSubs(_ctx: Context, dasha: number): number[] {
  return sequence(dasha, STEP_FROM_NEXT, ODD_FOOTED[wrap(dasha + 8)]);
}

/** 從主運星座起，啟動星座逐宮排、固定星座每隔六個、變動星座依三方排；奇數星座順行 */
function modalitySubs(_ctx: Context, dasha: number): number[] {
  const steps = [STEP_REGULAR, STEP_SIXTH, STEP_TRINE_GROUPS][modalityOf(dasha)];
  return sequence(dasha, steps, isOddRashi(dasha));
}

// ── 主運的順序 ──────────────────────────────────────────────────────────────

interface MainOrder {
  seed: number;
  basis: RashiSeedBasis;
  forward: boolean;
  order: number[];
  /** 第一段在出生時已經過去的比例 */
  elapsed: number;
  subs: (ctx: Context, dasha: number) => number[];
  /** 只排一輪（預設兩輪） */
  singleCycle?: boolean;
  /** 第一段在出生前已過的部分，補在第二輪同一個星座上 */
  carryElapsed?: boolean;
}

/** Sree Lagna：上升點加上「月亮在所在的宿裡走過的比例」乘以 360° */
export function sreeLagna(facts: ChartFacts): number | null {
  const moon = facts.grahas.find((g) => g.id === "moon");
  if (!facts.lagna || !moon) return null;
  return norm360(facts.lagna.longitude + moon.nakshatra.fraction * 360);
}

function mainOrder(system: RashiDashaId, facts: ChartFacts, ctx: Context, lagna: number): MainOrder {
  if (system === "chara") {
    // 從上升星座起逐宮排；第九宮是奇足星座則順行
    const school = ctx.options.charaSchool;
    if (school === "rangacharya") {
      // 上升星座是奇數星座則順行；男從上升星座、女從依這個方向數的第四個星座起。
      // 排法看起運星座：啟動星座逐宮排、固定星座每隔六個、變動星座依三方排
      const forward = isOddRashi(lagna);
      const seed = ctx.options.rangacharyaGender === "female" ? wrap(lagna + (forward ? 3 : -3)) : lagna;
      const steps = [STEP_REGULAR, STEP_SIXTH, STEP_TRINE_GROUPS][modalityOf(seed)];
      const basis = seed === lagna ? "lagna" : "fourthFromLagna";
      return { seed, basis, forward, order: sequence(seed, steps, forward), elapsed: 0, subs: modalitySubs };
    }
    const forward = ODD_FOOTED[wrap(lagna + 8)];
    const order = sequence(lagna, STEP_REGULAR, forward);
    const subs = school === "knRao" ? nextSignSubs : charaSubs;
    return { seed: lagna, basis: "lagna", forward, order, elapsed: 0, subs, singleCycle: school === "knRao" };
  }
  if (system === "sudasa") {
    // 從 Sree Lagna 所在的星座起，始宮、續宮、果宮；奇數星座順行。第一段已過的比例是 Sree Lagna 在星座內走過的比例
    const sl = sreeLagna(facts) ?? 0;
    const slRashi = Math.min(11, Math.floor(sl / 30));
    const forward = withExceptions(ctx, slRashi, isOddRashi(slRashi));
    const elapsed = sl / 30 - slRashi;
    if (ctx.options.sudasaStart === "kendraStrength") {
      const order = byGroupStrength(ctx, slRashi, forward);
      const subs = SUDASA_SUBS[ctx.options.sudasaSubOrder];
      return { seed: order[0], basis: "strongestKendra", forward, order, elapsed, subs, carryElapsed: true };
    }
    const order = sequence(slRashi, STEP_KENDRADI, forward);
    return { seed: slRashi, basis: "sreeLagna", forward, order, elapsed, subs: sudasaSubs };
  }
  if (system === "drig") {
    // 第九、十、十一宮各帶一組：該宮的星座，接著它以 Rashi Drishti 看到的三個星座；
    // 該宮是奇足星座則往順行方向找，套用 Shani、Ketu 的例外
    const order: number[] = [];
    let firstForward = true;
    [8, 9, 10].forEach((house, index) => {
      const leader = wrap(lagna + house);
      const forward = withExceptions(ctx, leader, drigForward(ctx, leader));
      if (index === 0) firstForward = forward;
      order.push(...sequence(leader, STEP_REGULAR, forward).filter((r) => r === leader || rashiAspects(leader, r)));
    });
    const parasara = ctx.options.drigGrouping === "parasara";
    const subs = parasara ? charaSubs : narayanaSubs;
    return { seed: order[0], basis: "ninthHouse", forward: firstForward, order, elapsed: 0, subs, singleCycle: parasara };
  }
  // Narayana、Lagna Kendradi：從上升與第七宮較強者起
  const seed = strongerRashi(ctx, lagna, wrap(lagna + 6));
  const saturn = ctx.options.directionExceptions && ctx.occupants[seed].includes("saturn");
  const ketu = ctx.options.directionExceptions && ctx.occupants[seed].includes("ketu");
  if (system === "lagnaKendradi") {
    // 參照的星座（預設是起運星座）是奇數星座則順行，套用 Shani、Ketu 的例外；始宮、續宮、果宮
    const reference = ctx.options.kendradiReference === "lagna" ? lagna : seed;
    const forward = withExceptions(ctx, seed, isOddRashi(reference));
    const order = sequence(seed, STEP_KENDRADI, forward);
    return { seed, basis: "strongerOfLagnaSeventh", forward, order, elapsed: 0, subs: narayanaSubs };
  }
  const forward = narayanaForward(seed, saturn, ketu);
  const order = narayanaOrder(seed, saturn, ketu);
  return { seed, basis: "strongerOfLagnaSeventh", forward, order, elapsed: 0, subs: narayanaSubs };
}

/** Drig 一組裡往哪個方向找：預設看帶頭的星座是不是奇足；另一種排法是固定星座與奇數的變動星座順行、其餘逆行 */
function drigForward(ctx: Context, leader: number): boolean {
  if (ctx.options.drigGrouping === "footed") return ODD_FOOTED[leader];
  const kind = modalityOf(leader);
  return kind === 1 || (kind === 2 && isOddRashi(leader));
}

/**
 * 從基準星座起算的始宮、續宮、果宮三組（各四個星座），每組從最強的星座起，依方向每隔三個星座排。
 * 三組一律從基準星座順數來分（第 2、5、8、11 個是續宮），方向只影響組內的先後。
 */
function byGroupStrength(ctx: Context, base: number, forward: boolean): number[] {
  return [0, 1, 2].flatMap((offset) => {
    const members = [0, 3, 6, 9].map((step) => wrap(base + offset + step));
    const strongest = members.reduce((best, rashi) => strongerRashi(ctx, best, rashi));
    return sequence(strongest, [0, 3, 6, 9], forward);
  });
}

/** Narayana 主運的方向：起運星座起算的第九個星座是奇足星座則順行；起運星座有 Shani 一律順行，有 Ketu 則反向 */
function narayanaForward(seed: number, saturn: boolean, ketu: boolean): boolean {
  if (saturn) return true;
  const forward = ODD_FOOTED[wrap(seed + 8)];
  return ketu ? !forward : forward;
}

/**
 * Narayana 主運一輪十二個星座的順序。
 * 起運星座是啟動星座逐宮排、固定星座每隔六個、變動星座是第 1、5、9、10、2、6、7、11、3、4、8、12 個；
 * 起運星座有 Shani 時不論哪一類都改成順行逐宮排；有 Ketu 時排法不變、方向相反。
 */
export function narayanaOrder(seed: number, saturn: boolean, ketu: boolean): number[] {
  const steps = saturn ? STEP_REGULAR : [STEP_REGULAR, STEP_SIXTH, STEP_TRINES][modalityOf(seed)];
  return sequence(seed, steps, narayanaForward(seed, saturn, ketu));
}

function yearsOf(system: RashiDashaId, ctx: Context, rashi: number, lord: GrahaId): number {
  if (system === "drig" && ctx.options.drigGrouping === "parasara") return STHIRA_YEARS[modalityOf(rashi)];
  if (system === "chara" && ctx.options.charaSchool === "rangacharya") return rangacharyaYears(ctx, rashi, lord);
  return yearsFor(ctx, rashi, lord);
}

/**
 * 排出某一種星座運的兩輪主運。
 * @returns 出生時間不明（沒有上升點）時回傳 null：這五種都要從上升點起算
 */
export function rashiDashaPlan(
  facts: ChartFacts,
  system: RashiDashaId,
  yearDays: number,
  options: Partial<RashiDashaOptions> = {},
): RashiDashaPlan | null {
  if (!facts.lagna) return null;
  // 沒給、給 undefined 或不認得的值都當成預設值
  const ctx = contextOf(facts, effectiveOptions(system, validRashiDashaOptions(options)));
  const main = mainOrder(system, facts, ctx, facts.lagna.rashi);
  const lords = STEP_REGULAR.map((rashi) => lordOf(ctx, rashi));
  const years = STEP_REGULAR.map((rashi) => yearsOf(system, ctx, rashi, lords[rashi]));
  const yearMs = yearDays * DAY_MS;
  const spans: RashiDashaSpan[] = [];
  let cursor = facts.meta.utc;
  let carried: { rashi: number; length: number } | null = null;
  const cycles = main.singleCycle ? 1 : 2;
  for (let cycle = 0; cycle < cycles; cycle++) {
    for (const rashi of main.order) {
      const carry: number = cycle === 1 && carried?.rashi === rashi ? carried.length : 0;
      const length: number = (cycle === 0 ? years[rashi] : 12 - years[rashi]) * yearMs + carry;
      if (length <= 0) continue;
      // 起運餘額只扣在第一個有年數的主運上
      if (spans.length === 0) {
        cursor -= main.elapsed * length;
        if (main.carryElapsed) carried = { rashi, length: main.elapsed * length };
      }
      spans.push({ rashi, start: cursor, end: cursor + length, subRashis: main.subs(ctx, rashi) });
      cursor += length;
    }
  }
  const tiedCoLords = [...ctx.tiedCoLords].sort((a, b) => a - b);
  const fallback: RashiLordReason = ctx.options.coLords === "traditional" ? "traditional" : "single";
  const lordReasons = STEP_REGULAR.map((rashi) => ctx.lordReasons[rashi] ?? (CO_LORD[rashi] ? fallback : "single"));
  return {
    system,
    seed: main.seed,
    forward: main.forward,
    order: main.order,
    years,
    lords,
    spans,
    tiedCoLords,
    seedBasis: main.basis,
    lordReasons,
    cycles: main.singleCycle ? 1 : 2,
  };
}
