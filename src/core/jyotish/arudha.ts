// SPDX-License-Identifier: AGPL-3.0-only
// Arudha（Pada，映射）：AL、A2 到 A11、UL。純函式，不碰星曆。
//
// 規則出處：Brihat Parashara Hora Shastra〈Arudha（Pada）章〉與 Jaimini Upadesha Sutra 1.1 的 Arudha 規則。
// 1. 從某一宮的星座數到宮主星所在的星座（含頭尾），得到距離 n。
// 2. 再從宮主星所在的星座數同樣的 n，落點就是這一宮的 Arudha。
// 3. 例外（BPHS 同章）：落點如果是本宮自己或本宮的第七宮，改取落點起算的第十宮。
//    換算成距離：n = 1、7 時落在本宮，結果是本宮的第十宮；n = 4、10 時落在第七宮，結果是本宮的第四宮。
// 宮主星：這裡用固定的七曜主星（天蠍歸火星、水瓶歸土星）。
// Jaimini 一派另有天蠍兼屬 Ketu、水瓶兼屬 Rahu、取較強者的做法，這一版沒有採用。
import { RASHI_LORDS } from "../constants";
import type { GrahaId } from "../types";
import { houseFrom } from "../zodiac";

export const ARUDHA_KEYS = ["AL", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "A11", "UL"] as const;
export type ArudhaKey = (typeof ARUDHA_KEYS)[number];

export interface ArudhaStep {
  /** 從來源星座數到主星所在星座的距離，1 到 12（含頭尾） */
  distance: number;
  /** 還沒套用例外之前的落點星座，0 到 11 */
  reflected: number;
  /** 是否套用了「本宮／第七宮改取第十宮」的例外 */
  exception: boolean;
  /** 最後的 Arudha 星座，0 到 11 */
  rashi: number;
}

export interface ArudhaItem extends ArudhaStep {
  key: ArudhaKey;
  /** 來源宮位，1 到 12 */
  sourceHouse: number;
  /** 來源宮位的星座，0 到 11 */
  sourceRashi: number;
  lord: GrahaId;
  /** 宮主星所在的星座，0 到 11 */
  lordRashi: number;
  /** Arudha 落在從上升起算的第幾宮 */
  house: number;
}

/** 由來源星座與宮主星所在的星座求 Arudha */
export function arudhaOf(sourceRashi: number, lordRashi: number): ArudhaStep {
  const distance = houseFrom(sourceRashi, lordRashi);
  const reflected = (lordRashi + distance - 1) % 12;
  const fromSource = houseFrom(sourceRashi, reflected);
  const exception = fromSource === 1 || fromSource === 7;
  const rashi = exception ? (reflected + 9) % 12 : reflected;
  return { distance, reflected, exception, rashi };
}

/**
 * 十二宮的 Arudha。
 * @param lagnaRashi 上升星座，0 到 11
 * @param grahaRashi 七曜各自所在的星座
 */
export function computeArudhas(lagnaRashi: number, grahaRashi: Partial<Record<GrahaId, number>>): ArudhaItem[] {
  return ARUDHA_KEYS.map((key, index) => {
    const sourceRashi = (lagnaRashi + index) % 12;
    const lord = RASHI_LORDS[sourceRashi];
    const lordRashi = grahaRashi[lord];
    if (lordRashi === undefined) throw new Error(`缺少 ${lord} 的星座`);
    const step = arudhaOf(sourceRashi, lordRashi);
    return {
      key,
      sourceHouse: index + 1,
      sourceRashi,
      lord,
      lordRashi,
      ...step,
      house: houseFrom(lagnaRashi, step.rashi),
    };
  });
}
