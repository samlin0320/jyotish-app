// SPDX-License-Identifier: AGPL-3.0-only
// Jaimini 一系以「整個星座」為單位的兩種關係：Rasi Drishti（星座相位）與 Argala（介入）。純函式。
//
// Rasi Drishti（Jaimini Upadesha Sutra 1.1；P. V. R. Narasimha Rao《Vedic Astrology: An Integrated Approach》第 10 章）
//   活動（Chara）星座照固定星座，緊鄰的下一座除外；
//   固定（Sthira）星座照活動星座，緊鄰的上一座除外；
//   變動（Dvisvabhava）星座照其餘三個變動星座。
//   每個星座因此剛好照到三個星座；星座裡的星跟著所在的星座一起照。
//
// Argala（Brihat Parashara Hora Shastra〈Argala〉章；同書第 11 章）
//   從參考星座起算（含本座為第 1），第 2、4、11 座裡的星形成 Argala，
//   分別被第 12、10、3 座裡的星阻擋（Virodhargala）；第 5 座是次要的 Argala，被第 9 座阻擋。
//   參考星座裡有 Ketu 時，位置改成逆著星座的順序數。
//   這裡只列位置與星數（九曜都算）。星數相同時要另外比較強弱，星數較少也不代表一定被擋下。
//   Vipareeta Argala（BPHS 同章）：第 3 座有三顆以上的凶星時，它們不算阻擋，本身就形成 Argala。
//   凶星的認定用同書第 3 章的通則：太陽、火星、土星、Rahu、Ketu 是凶星，木星、金星是吉星；
//   月亮在黑分（月亮減太陽超過 180°）是凶星；水星看同座的星，凶星比吉星多時算凶星，獨處或其餘情形算吉星。
//   參考站的三筆示範盤只有一處出現 Vipareeta Argala（三顆凶星同在第 3 座，其中一顆是黑分的月亮），
//   和這裡的判斷一致；水星與剛好在朔望交界的月亮沒有例子可以對照。
import { GRAHAS } from "../constants";
import type { GrahaId } from "../types";

/** 0 = 活動、1 = 固定、2 = 變動 */
export type RashiModality = 0 | 1 | 2;

const wrap = (rashi: number) => ((rashi % 12) + 12) % 12;

export function modalityOf(rashi: number): RashiModality {
  return (wrap(rashi) % 3) as RashiModality;
}

/** from 這個星座是否以 Rasi Drishti 照到 to */
export function rashiAspects(from: number, to: number): boolean {
  const a = wrap(from);
  const b = wrap(to);
  if (a === b) return false;
  const kind = modalityOf(a);
  if (kind === 2) return modalityOf(b) === 2;
  if (kind === 0) return modalityOf(b) === 1 && b !== wrap(a + 1);
  return modalityOf(b) === 0 && b !== wrap(a - 1);
}

/** 某個星座照到的三個星座，由牡羊起依序排列 */
export function rashiDrishtiTargets(rashi: number): number[] {
  return Array.from({ length: 12 }, (_, to) => to).filter((to) => rashiAspects(rashi, to));
}

/** 九曜各自所在的星座，0 = 牡羊 */
export type GrahaRashis = Readonly<Record<GrahaId, number>>;

/** 十二個星座各有哪些星，星的順序固定是日、月、火、水、木、金、土、Rahu、Ketu */
export function occupantsByRashi(positions: GrahaRashis): GrahaId[][] {
  return Array.from({ length: 12 }, (_, rashi) => GRAHAS.filter((id) => positions[id] === rashi));
}

export interface RashiDrishtiRow {
  rashi: number;
  modality: RashiModality;
  /** 這個星座裡的星 */
  occupants: GrahaId[];
  /** 照到的三個星座 */
  targets: number[];
  /** 那三個星座裡的星（也就是這個星座與座內的星照到的星） */
  aspected: GrahaId[];
}

/** 十二個星座的 Rasi Drishti */
export function computeRashiDrishti(positions: GrahaRashis): RashiDrishtiRow[] {
  const occupants = occupantsByRashi(positions);
  return occupants.map((inside, rashi) => {
    const targets = rashiDrishtiTargets(rashi);
    return {
      rashi,
      modality: modalityOf(rashi),
      occupants: inside,
      targets,
      aspected: GRAHAS.filter((id) => targets.includes(positions[id])),
    };
  });
}

/** Argala 的位置與阻擋它的位置；最後一組（5 對 9）是次要的 */
export const ARGALA_PAIRS: readonly { argala: number; obstruction: number; secondary: boolean }[] = [
  { argala: 2, obstruction: 12, secondary: false },
  { argala: 4, obstruction: 10, secondary: false },
  { argala: 11, obstruction: 3, secondary: false },
  { argala: 5, obstruction: 9, secondary: true },
];

/** 形成 Vipareeta Argala 至少要幾顆凶星 */
export const VIPAREETA_MALEFICS = 3;
/** Vipareeta Argala 看的位置 */
const VIPAREETA_PLACE = 3;

const FIXED_MALEFICS: readonly GrahaId[] = ["sun", "mars", "saturn", "rahu", "ketu"];

/**
 * 這張盤的凶星，依日、月、火、水、木、金、土、Rahu、Ketu 的順序。
 * @param moonWaning 月亮在黑分（Krishna Paksha）
 */
export function maleficGrahas(positions: GrahaRashis, moonWaning: boolean): GrahaId[] {
  const malefic = new Set<GrahaId>(moonWaning ? [...FIXED_MALEFICS, "moon"] : FIXED_MALEFICS);
  const companions = GRAHAS.filter((id) => id !== "mercury" && positions[id] === positions.mercury);
  const maleficCompanions = companions.filter((id) => malefic.has(id)).length;
  if (maleficCompanions > companions.length - maleficCompanions) malefic.add("mercury");
  return GRAHAS.filter((id) => malefic.has(id));
}

/**
 * 比較結果：
 * none = Argala 的位置沒有星；unobstructed = 有 Argala、阻擋的位置沒有星；
 * argala／obstruction = 哪一邊的星比較多；equal = 兩邊一樣多；
 * vipareeta = 第 3 座有三顆以上的凶星，形成 Vipareeta Argala（不再比較星數）
 */
export type ArgalaVerdict = "none" | "unobstructed" | "argala" | "obstruction" | "equal" | "vipareeta";

/** 只看兩邊星數的比較 */
export function argalaVerdict(argalaCount: number, obstructionCount: number): ArgalaVerdict {
  if (argalaCount === 0) return "none";
  if (obstructionCount === 0) return "unobstructed";
  if (argalaCount === obstructionCount) return "equal";
  return argalaCount > obstructionCount ? "argala" : "obstruction";
}

export interface ArgalaItem {
  /** Argala 是第幾座（2、4、11、5） */
  argalaPlace: number;
  argalaRashi: number;
  argalaGrahas: GrahaId[];
  /** 阻擋的位置是第幾座（12、10、3、9） */
  obstructionPlace: number;
  obstructionRashi: number;
  obstructionGrahas: GrahaId[];
  secondary: boolean;
  /** 形成 Vipareeta Argala 的凶星（只會出現在阻擋位置是第 3 座的那一組）；沒有時是空陣列 */
  vipareetaGrahas: GrahaId[];
  verdict: ArgalaVerdict;
}

export interface ArgalaRow {
  /** 參考星座 */
  rashi: number;
  /** 參考星座裡有 Ketu，位置逆數 */
  reversed: boolean;
  items: ArgalaItem[];
}

/** 從參考星座起算的第 place 座；reversed 時逆著星座的順序數 */
export function placeFromRashi(rashi: number, place: number, reversed: boolean): number {
  return wrap(rashi + (reversed ? -(place - 1) : place - 1));
}

/**
 * 十二個星座各自當參考點的 Argala 與 Virodhargala。
 * @param moonWaning 月亮在黑分（Krishna Paksha）；認定凶星時用
 */
export function computeArgala(positions: GrahaRashis, moonWaning: boolean): ArgalaRow[] {
  const occupants = occupantsByRashi(positions);
  const malefics = maleficGrahas(positions, moonWaning);
  return occupants.map((_, rashi) => {
    const reversed = positions.ketu === rashi;
    const items = ARGALA_PAIRS.map<ArgalaItem>((pair) => {
      const argalaRashi = placeFromRashi(rashi, pair.argala, reversed);
      const obstructionRashi = placeFromRashi(rashi, pair.obstruction, reversed);
      const argalaGrahas = occupants[argalaRashi];
      const obstructionGrahas = occupants[obstructionRashi];
      const maleficsThere = pair.obstruction === VIPAREETA_PLACE ? obstructionGrahas.filter((id) => malefics.includes(id)) : [];
      const vipareetaGrahas = maleficsThere.length >= VIPAREETA_MALEFICS ? maleficsThere : [];
      return {
        argalaPlace: pair.argala,
        argalaRashi,
        argalaGrahas,
        obstructionPlace: pair.obstruction,
        obstructionRashi,
        obstructionGrahas,
        secondary: pair.secondary,
        vipareetaGrahas,
        verdict: vipareetaGrahas.length > 0 ? "vipareeta" : argalaVerdict(argalaGrahas.length, obstructionGrahas.length),
      };
    });
    return { rashi, reversed, items };
  });
}
