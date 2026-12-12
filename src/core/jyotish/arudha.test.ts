// SPDX-License-Identifier: AGPL-3.0-only
// Arudha 的手算案例。盤面資料全部是虛構的。
import { describe, expect, it } from "vitest";
import type { GrahaId } from "../types";
import { ARUDHA_KEYS, arudhaOf, computeArudhas } from "./arudha";

// 星座代號：0 牡羊、1 金牛、2 雙子、3 巨蟹、4 獅子、5 處女、6 天秤、7 天蠍、8 射手、9 摩羯、10 水瓶、11 雙魚
describe("arudhaOf：單一宮位", () => {
  it("一般情形：主星在第 3 宮，落點是主星起算的第 3 宮（＝本宮的第 5 宮）", () => {
    // 來源牡羊，主星在雙子：距離 3，從雙子數 3 到獅子
    expect(arudhaOf(0, 2)).toEqual({ distance: 3, reflected: 4, exception: false, rashi: 4 });
  });

  it("主星在本宮（距離 1）：落點是本宮，改取第十宮", () => {
    // 來源牡羊，主星在牡羊：落點牡羊，例外後是摩羯
    expect(arudhaOf(0, 0)).toEqual({ distance: 1, reflected: 0, exception: true, rashi: 9 });
  });

  it("主星在第 7 宮（距離 7）：落點回到本宮，改取本宮的第十宮", () => {
    // 來源牡羊，主星在天秤：從天秤數 7 回到牡羊，例外後是摩羯
    expect(arudhaOf(0, 6)).toEqual({ distance: 7, reflected: 0, exception: true, rashi: 9 });
  });

  it("主星在第 4 宮（距離 4）：落點是第 7 宮，改取落點的第十宮（＝本宮的第 4 宮）", () => {
    // 來源牡羊，主星在巨蟹：從巨蟹數 4 到天秤（第 7 宮），天秤的第十宮是巨蟹
    expect(arudhaOf(0, 3)).toEqual({ distance: 4, reflected: 6, exception: true, rashi: 3 });
  });

  it("主星在第 10 宮（距離 10）：落點是第 7 宮，改取落點的第十宮（＝本宮的第 4 宮）", () => {
    // 來源牡羊，主星在摩羯：從摩羯數 10 到天秤，天秤的第十宮是巨蟹
    expect(arudhaOf(0, 9)).toEqual({ distance: 10, reflected: 6, exception: true, rashi: 3 });
  });

  it("十二種距離：Arudha 永遠不會落在本宮或第七宮", () => {
    for (let source = 0; source < 12; source++) {
      for (let lord = 0; lord < 12; lord++) {
        const { rashi, distance } = arudhaOf(source, lord);
        const fromSource = ((rashi - source + 12) % 12) + 1;
        expect(fromSource).not.toBe(1);
        expect(fromSource).not.toBe(7);
        // 沒有例外時，落點在本宮的第 (2n − 1) 宮
        if (![1, 4, 7, 10].includes(distance)) expect(fromSource).toBe(((2 * distance - 2) % 12) + 1);
      }
    }
  });

  it("跨過雙魚回到牡羊也算得對", () => {
    // 來源水瓶，主星在金牛：距離 4，從金牛數 4 到獅子（水瓶的第 7 宮），獅子的第十宮是金牛
    expect(arudhaOf(10, 1)).toEqual({ distance: 4, reflected: 4, exception: true, rashi: 1 });
    // 來源雙魚，主星在水瓶：距離 12，從水瓶數 12 到摩羯
    expect(arudhaOf(11, 10)).toEqual({ distance: 12, reflected: 9, exception: false, rashi: 9 });
  });
});

describe("computeArudhas：整張盤（虛構）", () => {
  // 上升牡羊；太陽獅子、月亮金牛、火星摩羯、水星處女、木星射手、金星雙魚、土星天秤
  const grahaRashi: Partial<Record<GrahaId, number>> = {
    sun: 4,
    moon: 1,
    mars: 9,
    mercury: 5,
    jupiter: 8,
    venus: 11,
    saturn: 6,
  };
  const items = computeArudhas(0, grahaRashi);
  const byKey = Object.fromEntries(items.map((i) => [i.key, i]));

  it("依序是 AL、A2 到 A11、UL", () => {
    expect(items.map((i) => i.key)).toEqual([...ARUDHA_KEYS]);
    expect(items.map((i) => i.sourceHouse)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("手算結果", () => {
    // AL：牡羊，火星在摩羯（距離 10）→ 落點天秤（第 7 宮）→ 例外 → 巨蟹，第 4 宮
    expect(byKey.AL).toMatchObject({ lord: "mars", distance: 10, reflected: 6, exception: true, rashi: 3, house: 4 });
    // A2：金牛，金星在雙魚（距離 11）→ 從雙魚數 11 到摩羯，第 10 宮
    expect(byKey.A2).toMatchObject({ lord: "venus", distance: 11, exception: false, rashi: 9, house: 10 });
    // A3：雙子，水星在處女（距離 4）→ 落點射手（第 7 宮）→ 例外 → 處女，第 6 宮
    expect(byKey.A3).toMatchObject({ lord: "mercury", distance: 4, reflected: 8, exception: true, rashi: 5, house: 6 });
    // A4：巨蟹，月亮在金牛（距離 11）→ 從金牛數 11 到雙魚，第 12 宮
    expect(byKey.A4).toMatchObject({ lord: "moon", distance: 11, exception: false, rashi: 11, house: 12 });
    // A5：獅子，太陽在獅子（距離 1）→ 落點本宮 → 例外 → 金牛，第 2 宮
    expect(byKey.A5).toMatchObject({ lord: "sun", distance: 1, reflected: 4, exception: true, rashi: 1, house: 2 });
    // A6：處女，水星在處女（距離 1）→ 例外 → 雙子，第 3 宮
    expect(byKey.A6).toMatchObject({ lord: "mercury", distance: 1, exception: true, rashi: 2, house: 3 });
    // A7：天秤，金星在雙魚（距離 6）→ 從雙魚數 6 到獅子，第 5 宮
    expect(byKey.A7).toMatchObject({ lord: "venus", distance: 6, exception: false, rashi: 4, house: 5 });
    // A8：天蠍，火星在摩羯（距離 3）→ 從摩羯數 3 到雙魚，第 12 宮
    expect(byKey.A8).toMatchObject({ lord: "mars", distance: 3, exception: false, rashi: 11, house: 12 });
    // A9：射手，木星在射手（距離 1）→ 例外 → 處女，第 6 宮
    expect(byKey.A9).toMatchObject({ lord: "jupiter", distance: 1, exception: true, rashi: 5, house: 6 });
    // A10：摩羯，土星在天秤（距離 10）→ 落點巨蟹（第 7 宮）→ 例外 → 牡羊，第 1 宮
    expect(byKey.A10).toMatchObject({ lord: "saturn", distance: 10, reflected: 3, exception: true, rashi: 0, house: 1 });
    // A11：水瓶，土星在天秤（距離 9）→ 從天秤數 9 到雙子，第 3 宮
    expect(byKey.A11).toMatchObject({ lord: "saturn", distance: 9, exception: false, rashi: 2, house: 3 });
    // UL：雙魚，木星在射手（距離 10）→ 落點處女（第 7 宮）→ 例外 → 雙子，第 3 宮
    expect(byKey.UL).toMatchObject({ lord: "jupiter", distance: 10, reflected: 5, exception: true, rashi: 2, house: 3 });
  });

  it("缺少主星位置時丟出錯誤，不會默默算錯", () => {
    expect(() => computeArudhas(0, { sun: 4 })).toThrow();
  });
});
