// SPDX-License-Identifier: AGPL-3.0-only
// Graha Arudha 的手算案例，以及三筆公開示範盤與參考站的對照。
import { describe, expect, it } from "vitest";
import { GRAHAS } from "../constants";
import { OWN_RASHIS, computeGrahaArudhas, strongerOwnRashi } from "./grahaArudha";
import type { GrahaRashis } from "./jaiminiAspects";

// 星座代號：0 牡羊、1 金牛、2 雙子、3 巨蟹、4 獅子、5 處女、6 天秤、7 天蠍、8 射手、9 摩羯、10 水瓶、11 雙魚

// 三筆公開示範盤的九曜星座位置（2000-03-01、1997-09-17、1990-04-20，台北）
const DEMO1: GrahaRashis = { sun: 10, moon: 8, mars: 11, mercury: 10, jupiter: 0, venus: 9, saturn: 0, rahu: 3, ketu: 9 };
const DEMO2: GrahaRashis = { sun: 5, moon: 11, mars: 6, mercury: 4, jupiter: 9, venus: 6, saturn: 11, rahu: 4, ketu: 10 };
const DEMO3: GrahaRashis = { sun: 0, moon: 9, mars: 10, mercury: 0, jupiter: 2, venus: 10, saturn: 9, rahu: 9, ketu: 3 };

describe("strongerOwnRashi", () => {
  it("太陽、月亮、Rahu、Ketu 只有一個自己的星座", () => {
    expect(strongerOwnRashi("sun", DEMO1)).toEqual({ rashi: 4, reason: "single" });
    expect(strongerOwnRashi("moon", DEMO1)).toEqual({ rashi: 3, reason: "single" });
    expect(strongerOwnRashi("rahu", DEMO1)).toEqual({ rashi: 10, reason: "single" });
    expect(strongerOwnRashi("ketu", DEMO1)).toEqual({ rashi: 7, reason: "single" });
  });

  it("座內的星較多者較強", () => {
    // 示範盤一：牡羊有木星、土星，天蠍沒有星
    expect(strongerOwnRashi("mars", DEMO1)).toEqual({ rashi: 0, reason: "occupants" });
  });

  it("星數相同時，看木星、水星、主星在座內或照到它的多寡", () => {
    // 示範盤一：摩羯、水瓶各兩顆；水星在水瓶，木星、土星在牡羊照水瓶，摩羯一個也沒有
    expect(strongerOwnRashi("saturn", DEMO1)).toEqual({ rashi: 10, reason: "influences" });
  });

  it("前兩項相同時，座內有旺位的星者較強", () => {
    // 金牛有火星、天秤有土星（旺）；木星、水星、金星都在雙子，照不到這兩個星座
    const positions: GrahaRashis = { sun: 2, moon: 2, mars: 1, mercury: 2, jupiter: 2, venus: 2, saturn: 6, rahu: 2, ketu: 8 };

    // 金星在奇數的雙子，照奇偶那一項會選金牛；旺位排在前面，所以是天秤
    expect(strongerOwnRashi("venus", positions)).toEqual({ rashi: 6, reason: "exalted" });
  });

  it("都相同時，主星所在星座的奇偶與它不同者較強", () => {
    // 示範盤一：雙子、處女都沒有星也沒有被照；水星在奇數的水瓶，偶數的處女較強
    expect(strongerOwnRashi("mercury", DEMO1)).toEqual({ rashi: 5, reason: "lordParity" });
    // 主星在偶數星座時取奇數的那一個
    const positions: GrahaRashis = { ...DEMO1, mercury: 9 };
    expect(strongerOwnRashi("mercury", positions)).toEqual({ rashi: 2, reason: "lordParity" });
  });

  it("每顆星的兩個星座必定一奇一偶，所以一定分得出強弱", () => {
    for (const graha of GRAHAS) {
      const own = OWN_RASHIS[graha];
      if (own.length === 2) expect(own[0] % 2).not.toBe(own[1] % 2);
    }
  });
});

describe("computeGrahaArudhas", () => {
  it("從所在的星座數到自己的星座，再數同樣的距離", () => {
    const items = computeGrahaArudhas(DEMO1);

    // 月亮在射手，巨蟹是第 8 座；從巨蟹數 8 到水瓶
    expect(items[1]).toEqual({ graha: "moon", grahaRashi: 8, ownRashi: 3, reason: "single", distance: 8, reflected: 10, exception: false, rashi: 10 });
  });

  it("落點是所在的星座或它的第七座時，改取落點起算的第十座", () => {
    const items = computeGrahaArudhas(DEMO1);

    // 太陽在水瓶，獅子是第 7 座，數回水瓶 → 改取天蠍
    expect(items[0]).toMatchObject({ distance: 7, reflected: 10, exception: true, rashi: 7 });
    // 金星在摩羯，天秤是第 10 座，落點巨蟹是摩羯的第七座 → 改取牡羊
    expect(items[5]).toMatchObject({ ownRashi: 6, distance: 10, reflected: 3, exception: true, rashi: 0 });
  });

  it("星在自己的星座：距離 1，落點是本座，改取第十座", () => {
    // 示範盤三：土星在摩羯
    expect(computeGrahaArudhas(DEMO3)[6]).toMatchObject({ ownRashi: 9, distance: 1, reflected: 9, exception: true, rashi: 6 });
  });

  it.each([
    ["示範盤一", DEMO1, [7, 10, 1, 0, 10, 0, 8, 5, 5], ["single", "single", "occupants", "lordParity", "lordParity", "lordParity", "influences", "single", "single"]],
    ["示範盤二", DEMO2, [3, 7, 8, 6, 1, 3, 7, 1, 1], ["single", "single", "lordParity", "occupants", "occupants", "occupants", "influences", "single", "single"]],
    ["示範盤三", DEMO3, [8, 6, 2, 4, 5, 2, 6, 11, 11], ["single", "single", "occupants", "occupants", "lordParity", "influences", "occupants", "single", "single"]],
  ] as const)("%s的九個結果與依據和參考站一致", (_label, positions, rashis, reasons) => {
    const items = computeGrahaArudhas(positions);

    expect(items.map((i) => i.graha)).toEqual(GRAHAS);
    expect(items.map((i) => i.rashi)).toEqual(rashis);
    expect(items.map((i) => i.reason)).toEqual(reasons);
  });
});
