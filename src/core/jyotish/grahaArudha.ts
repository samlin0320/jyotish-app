// SPDX-License-Identifier: AGPL-3.0-only
// Graha Arudha：九曜各自的 Arudha。純函式，不碰星曆。
//
// 規則（P. V. R. Narasimha Rao《Vedic Astrology: An Integrated Approach》談 Arudha 的一章）：
//   從星體所在的星座數到它自己的星座（含頭尾），再從自己的星座數同樣的距離，落點就是它的 Graha Arudha。
//   落點如果是星體所在的星座或它的第七座，改取落點起算的第十座——和宮位的 Arudha Pada 是同一條例外，
//   所以直接用 arudha.ts 的 arudhaOf（來源 = 星體所在的星座，主星所在 = 它自己的星座）。
//
// 自己的星座：太陽獅子、月亮巨蟹各只有一個；Rahu 取水瓶、Ketu 取天蠍（Jaimini 一系的共同主星）。
// 火、水、木、金、土各有兩個，取較強的那一個。比較的順序和 rashiDasha.ts 比較兩個星座強弱的前四項相同
// （出處同書談星座強弱的規則；前一項相同才看下一項）：
//   1. 座內的星（九曜）較多者。
//   2. 木星、水星、主星三者在座內或以 Rasi Drishti 照到它較多者（主星剛好是木星或水星時算兩次）。
//   3. 座內有旺位的星者。
//   4. 主星所在星座的奇偶與它不同者。
// 同一顆星的兩個星座必定一奇一偶，所以第 4 項一定分得出來，不需要再往下比。
// 參考站在三筆示範盤上列出的依據只出現過第 1、2、4 項與「只有一個星座」，都和這裡一致；
// 第 3 項（旺位）在示範盤上沒有遇到，是照書上的順序放的，沒有對照過。
import { EXALTATION, GRAHAS } from "../constants";
import type { GrahaId } from "../types";
import { arudhaOf, type ArudhaStep } from "./arudha";
import { occupantsByRashi, rashiAspects, type GrahaRashis } from "./jaiminiAspects";

/** 各星自己的星座，0 = 牡羊 */
export const OWN_RASHIS: Readonly<Record<GrahaId, readonly number[]>> = {
  sun: [4],
  moon: [3],
  mars: [0, 7],
  mercury: [2, 5],
  jupiter: [8, 11],
  venus: [1, 6],
  saturn: [9, 10],
  rahu: [10],
  ketu: [7],
};

/** 取哪一個自己的星座的依據：single = 只有一個；其餘是分出強弱的那一項 */
export type OwnRashiReason = "single" | "occupants" | "influences" | "exalted" | "lordParity";

export interface OwnRashiChoice {
  rashi: number;
  reason: OwnRashiReason;
}

const isOdd = (rashi: number) => rashi % 2 === 0; // 牡羊（0）是奇數星座

/** 木星、水星、主星三者在這個星座裡或以 Rasi Drishti 照到它，各算一次 */
function influenceCount(positions: GrahaRashis, rashi: number, lord: GrahaId): number {
  const watchers: GrahaId[] = ["jupiter", "mercury", lord];
  return watchers.filter((id) => positions[id] === rashi || rashiAspects(positions[id], rashi)).length;
}

/** 某顆星較強的那個自己的星座，以及分出強弱的依據 */
export function strongerOwnRashi(graha: GrahaId, positions: GrahaRashis): OwnRashiChoice {
  const own = OWN_RASHIS[graha];
  if (own.length === 1) return { rashi: own[0], reason: "single" };
  const [a, b] = own;
  const occupants = occupantsByRashi(positions);
  const hasExalted = (rashi: number) => occupants[rashi].some((id) => EXALTATION[id]?.rashi === rashi);
  const tests: [OwnRashiReason, (rashi: number) => number][] = [
    ["occupants", (rashi) => occupants[rashi].length],
    ["influences", (rashi) => influenceCount(positions, rashi, graha)],
    ["exalted", (rashi) => (hasExalted(rashi) ? 1 : 0)],
  ];
  for (const [reason, test] of tests) {
    const va = test(a);
    const vb = test(b);
    if (va !== vb) return { rashi: va > vb ? a : b, reason };
  }
  const lordIsOdd = isOdd(positions[graha]);
  return { rashi: isOdd(a) !== lordIsOdd ? a : b, reason: "lordParity" };
}

export interface GrahaArudhaItem extends ArudhaStep {
  graha: GrahaId;
  /** 星體所在的星座 */
  grahaRashi: number;
  /** 採用的自己的星座 */
  ownRashi: number;
  reason: OwnRashiReason;
}

/** 九曜的 Graha Arudha，依日、月、火、水、木、金、土、Rahu、Ketu 的順序 */
export function computeGrahaArudhas(positions: GrahaRashis): GrahaArudhaItem[] {
  return GRAHAS.map((graha) => {
    const grahaRashi = positions[graha];
    const { rashi: ownRashi, reason } = strongerOwnRashi(graha, positions);
    return { graha, grahaRashi, ownRashi, reason, ...arudhaOf(grahaRashi, ownRashi) };
  });
}
