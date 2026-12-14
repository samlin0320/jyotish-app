// SPDX-License-Identifier: AGPL-3.0-only
// 星座運（Narayana、Sudasa、Lagna Kendradi、Drig、Chara）的細部算法選項：
// 欄位名稱、型別、預設值、設定頁要顯示的選項文字，以及把儲存的值檢查成合法選項的函式。
// 算法本身在 rashiDasha.ts；這裡不放任何計算。
//
// 存進偏好設定時用 RASHI_DASHA_PREF_KEY 這個欄位名稱，值是一整個 RashiDashaOptions 物件；
// 讀出來一律先過 validRashiDashaOptions()，缺的或不認得的欄位會補成預設值。
import type { RashiDashaId } from "./rashiDasha";

/** 星座運的細部算法選項；每一項的第一個值是預設 */
export interface RashiDashaOptions {
  /** Vrischika、Kumbha 的主星：比較兩顆主星的強弱，或一律用 Mangal、Shani */
  coLords: "stronger" | "traditional";
  /** 主星擢升加一年、落陷減一年 */
  dignityYears: boolean;
  /** Shani、Ketu 的順逆例外（Chara 不用） */
  directionExceptions: boolean;
  /** Sudasa 從哪裡起運：Sree Lagna 所在的星座，或始宮、續宮、果宮三組各從最強的星座起 */
  sudasaStart: "sreeLagna" | "kendraStrength";
  /** Sudasa 依三組強弱起運時，次運怎麼排（從 Sree Lagna 起運時固定是 "dashaKendradi"） */
  sudasaSubOrder: "lordOfStronger" | "dashaKendradi" | "dashaRegular" | "strongerKendradi";
  /** Lagna Kendradi 的順逆看哪個星座的奇偶：起運的星座，或上升星座 */
  kendradiReference: "seed" | "lagna";
  /** Drig 每一組裡先後的排法 */
  drigGrouping: "footed" | "parasara";
  /** Chara 的流派 */
  charaSchool: "parasara" | "knRao" | "rangacharya";
  /** Chara 的 Rangacharya 流派依性別分兩種排法 */
  rangacharyaGender: "male" | "female";
}

export const DEFAULT_RASHI_DASHA_OPTIONS: RashiDashaOptions = {
  coLords: "stronger",
  dignityYears: true,
  directionExceptions: true,
  sudasaStart: "sreeLagna",
  sudasaSubOrder: "lordOfStronger",
  kendradiReference: "seed",
  drigGrouping: "footed",
  charaSchool: "parasara",
  rangacharyaGender: "male",
};

/** 偏好設定裡存這組選項的欄位名稱 */
export const RASHI_DASHA_PREF_KEY = "rashiDasha";

export type RashiDashaOptionKey = keyof RashiDashaOptions;

export interface RashiDashaOptionChoice {
  value: RashiDashaOptions[RashiDashaOptionKey];
  label: string;
}

export interface RashiDashaOptionField {
  key: RashiDashaOptionKey;
  label: string;
  hint?: string;
  /** 第一個是預設值 */
  choices: readonly RashiDashaOptionChoice[];
  /** 這一項在目前的體系與其他選項下有沒有作用 */
  appliesTo: (system: RashiDashaId, options: RashiDashaOptions) => boolean;
}

const isRangacharya = (system: RashiDashaId, options: RashiDashaOptions) =>
  system === "chara" && options.charaSchool === "rangacharya";
const isParasaraDrig = (system: RashiDashaId, options: RashiDashaOptions) =>
  system === "drig" && options.drigGrouping === "parasara";
/** 年數照主星位置算、而且流派沒有另外規定的體系 */
const usesLordYears = (system: RashiDashaId, options: RashiDashaOptions) =>
  !isParasaraDrig(system, options) && !(system === "chara" && options.charaSchool !== "parasara");

/** 設定頁依這個順序顯示；體系自己的選項排在共用的選項前面 */
export const RASHI_DASHA_OPTION_FIELDS: readonly RashiDashaOptionField[] = [
  {
    key: "sudasaStart",
    label: "Sudasa 從哪裡起運",
    choices: [
      { value: "sreeLagna", label: "Sree Lagna 所在的星座" },
      { value: "kendraStrength", label: "始宮、續宮、果宮三組各從最強的星座起" },
    ],
    appliesTo: (system) => system === "sudasa",
  },
  {
    key: "sudasaSubOrder",
    label: "Sudasa 次運的排法",
    hint: "只在三組各從最強的星座起運時有作用；從 Sree Lagna 起運時固定是第二種。",
    choices: [
      { value: "lordOfStronger", label: "主運星座與對宮較強者的主星所在星座起，逐宮排" },
      { value: "dashaKendradi", label: "主運星座起，始宮、續宮、果宮" },
      { value: "dashaRegular", label: "主運星座起，逐宮排" },
      { value: "strongerKendradi", label: "主運星座與對宮較強者起，始宮、續宮、果宮" },
    ],
    appliesTo: (system, options) => system === "sudasa" && options.sudasaStart === "kendraStrength",
  },
  {
    key: "kendradiReference",
    label: "Lagna Kendradi 的順逆看哪個星座",
    hint: "起運星座只會是上升星座或它的對宮，兩者奇偶相同，所以這一項目前不會改變結果。",
    choices: [
      { value: "seed", label: "起運的星座" },
      { value: "lagna", label: "上升星座" },
    ],
    appliesTo: (system) => system === "lagnaKendradi",
  },
  {
    key: "drigGrouping",
    label: "Drig 的排法",
    choices: [
      { value: "footed", label: "各組依帶頭星座的奇足、偶足定方向；年數照主星位置算，排兩輪" },
      { value: "parasara", label: "Parasara：各組先排最近的星座；年數固定 7、8、9 年，只排一輪" },
    ],
    appliesTo: (system) => system === "drig",
  },
  {
    key: "charaSchool",
    label: "Chara 的流派",
    choices: [
      { value: "parasara", label: "Parasara" },
      { value: "knRao", label: "K. N. Rao（只排一輪）" },
      { value: "rangacharya", label: "I. Rangacharya" },
    ],
    appliesTo: (system) => system === "chara",
  },
  {
    key: "rangacharyaGender",
    label: "Rangacharya 流派的性別",
    hint: "男從上升星座起運，女從第四宮起運，年數的數法也不同。命盤資料沒有性別欄位，要在這裡選。",
    choices: [
      { value: "male", label: "男" },
      { value: "female", label: "女" },
    ],
    appliesTo: isRangacharya,
  },
  {
    key: "coLords",
    label: "天蠍座、水瓶座的主星",
    choices: [
      { value: "stronger", label: "兩顆主星取較強者（火星或 Ketu、土星或 Rahu）" },
      { value: "traditional", label: "只用火星、土星" },
    ],
    appliesTo: (system, options) => !isRangacharya(system, options),
  },
  {
    key: "dignityYears",
    label: "主星擢升、落陷時調整年數",
    choices: [
      { value: true, label: "擢升加一年、落陷減一年" },
      { value: false, label: "不調整" },
    ],
    appliesTo: usesLordYears,
  },
  {
    key: "directionExceptions",
    label: "土星、Ketu 改變順逆",
    hint: "星座裡有土星一律順行，有 Ketu 則方向相反。",
    choices: [
      { value: true, label: "套用" },
      { value: false, label: "不套用" },
    ],
    appliesTo: (system, options) => system !== "chara" && !isParasaraDrig(system, options),
  },
];

/** 某個體系在目前的選項下用得到的欄位 */
export function rashiDashaFieldsFor(system: RashiDashaId, options: RashiDashaOptions): RashiDashaOptionField[] {
  return RASHI_DASHA_OPTION_FIELDS.filter((field) => field.appliesTo(system, options));
}

/** 把儲存的值（可能是舊版、缺欄位或被改壞的）整理成合法的選項；不認得的值換成預設值 */
export function validRashiDashaOptions(value: unknown): RashiDashaOptions {
  if (typeof value !== "object" || value === null) return { ...DEFAULT_RASHI_DASHA_OPTIONS };
  const stored = value as Record<string, unknown>;
  const entries = RASHI_DASHA_OPTION_FIELDS.map((field) => {
    const known = field.choices.some((choice) => choice.value === stored[field.key]);
    return [field.key, known ? stored[field.key] : DEFAULT_RASHI_DASHA_OPTIONS[field.key]];
  });
  return Object.fromEntries(entries) as RashiDashaOptions;
}
