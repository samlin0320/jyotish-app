// SPDX-License-Identifier: AGPL-3.0-only
// Rasi Drishti 與 Argala 的手算案例。
import { describe, expect, it } from "vitest";
import type { GrahaId } from "../types";
import {
  ARGALA_PAIRS,
  argalaVerdict,
  computeArgala,
  computeRashiDrishti,
  maleficGrahas,
  modalityOf,
  occupantsByRashi,
  placeFromRashi,
  rashiAspects,
  rashiDrishtiTargets,
  type GrahaRashis,
} from "./jaiminiAspects";

// 星座代號：0 牡羊、1 金牛、2 雙子、3 巨蟹、4 獅子、5 處女、6 天秤、7 天蠍、8 射手、9 摩羯、10 水瓶、11 雙魚

// 三筆公開示範盤的九曜星座位置（2000-03-01、1997-09-17、1990-04-20，台北）
const DEMO1: GrahaRashis = { sun: 10, moon: 8, mars: 11, mercury: 10, jupiter: 0, venus: 9, saturn: 0, rahu: 3, ketu: 9 };
const DEMO3: GrahaRashis = { sun: 0, moon: 9, mars: 10, mercury: 0, jupiter: 2, venus: 10, saturn: 9, rahu: 9, ketu: 3 };

/** 全部放在同一個星座，再個別指定 */
const allIn = (rashi: number, overrides: Partial<Record<GrahaId, number>> = {}): GrahaRashis => ({
  sun: rashi,
  moon: rashi,
  mars: rashi,
  mercury: rashi,
  jupiter: rashi,
  venus: rashi,
  saturn: rashi,
  rahu: rashi,
  ketu: rashi,
  ...overrides,
});

describe("rashiDrishtiTargets", () => {
  it("活動星座照固定星座，緊鄰的下一座除外", () => {
    expect(rashiDrishtiTargets(0)).toEqual([4, 7, 10]); // 牡羊：不照金牛
    expect(rashiDrishtiTargets(9)).toEqual([1, 4, 7]); // 摩羯：不照水瓶
  });

  it("固定星座照活動星座，緊鄰的上一座除外", () => {
    expect(rashiDrishtiTargets(1)).toEqual([3, 6, 9]); // 金牛：不照牡羊
    expect(rashiDrishtiTargets(10)).toEqual([0, 3, 6]); // 水瓶：不照摩羯
  });

  it("變動星座照其餘三個變動星座", () => {
    expect(rashiDrishtiTargets(2)).toEqual([5, 8, 11]);
    expect(rashiDrishtiTargets(11)).toEqual([2, 5, 8]);
  });

  it("每個星座剛好照到三個星座，而且相位是互相的", () => {
    for (let from = 0; from < 12; from++) {
      expect(rashiDrishtiTargets(from)).toHaveLength(3);
      expect(rashiAspects(from, from)).toBe(false);
      for (let to = 0; to < 12; to++) expect(rashiAspects(from, to)).toBe(rashiAspects(to, from));
    }
  });

  it("星座代號超出 0 到 11 時先繞回來", () => {
    expect(modalityOf(12)).toBe(0);
    expect(rashiAspects(12, 16)).toBe(true); // 牡羊照獅子
  });
});

describe("computeRashiDrishti", () => {
  it("列出座內的星，以及被照到的三個星座裡的星", () => {
    const rows = computeRashiDrishti(DEMO1);

    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({ rashi: 0, modality: 0, occupants: ["jupiter", "saturn"], targets: [4, 7, 10], aspected: ["sun", "mercury"] });
    // 水瓶（太陽、水星）照牡羊、巨蟹、天秤：木星、土星、Rahu
    expect(rows[10].occupants).toEqual(["sun", "mercury"]);
    expect(rows[10].aspected).toEqual(["jupiter", "saturn", "rahu"]);
    // 空的星座照樣有相位
    expect(rows[1]).toMatchObject({ occupants: [], targets: [3, 6, 9], aspected: ["venus", "rahu", "ketu"] });
  });

  it("座內的星依日、月、火、水、木、金、土、Rahu、Ketu 的順序排列", () => {
    expect(occupantsByRashi(DEMO3)[9]).toEqual(["moon", "saturn", "rahu"]);
  });
});

describe("argalaVerdict", () => {
  it("Argala 的位置沒有星就沒有 Argala，不論阻擋的位置有沒有星", () => {
    expect(argalaVerdict(0, 0)).toBe("none");
    expect(argalaVerdict(0, 2)).toBe("none");
  });

  it("有 Argala 時依兩邊的星數比較", () => {
    expect(argalaVerdict(1, 0)).toBe("unobstructed");
    expect(argalaVerdict(2, 1)).toBe("argala");
    expect(argalaVerdict(1, 2)).toBe("obstruction");
    expect(argalaVerdict(2, 2)).toBe("equal");
  });
});

describe("computeArgala", () => {
  it("每個參考星座列四組：2 對 12、4 對 10、11 對 3、5 對 9", () => {
    const rows = computeArgala(DEMO1, true);

    expect(rows).toHaveLength(12);
    expect(ARGALA_PAIRS.map((p) => [p.argala, p.obstruction])).toEqual([
      [2, 12],
      [4, 10],
      [11, 3],
      [5, 9],
    ]);
    // 牡羊：第 4 巨蟹有 Rahu，第 10 摩羯有金星、Ketu → 阻擋的星較多
    expect(rows[0].items[1]).toMatchObject({ argalaRashi: 3, argalaGrahas: ["rahu"], obstructionRashi: 9, obstructionGrahas: ["venus", "ketu"], verdict: "obstruction" });
    // 牡羊：第 11 水瓶有太陽、水星，第 3 雙子沒有星 → 沒有阻擋
    expect(rows[0].items[2]).toMatchObject({ argalaRashi: 10, argalaGrahas: ["sun", "mercury"], obstructionGrahas: [], verdict: "unobstructed" });
    // 雙魚：第 2 牡羊兩顆，第 12 水瓶兩顆 → 星數相同
    expect(rows[11].items[0].verdict).toBe("equal");
    expect(rows[0].items[3].secondary).toBe(true);
  });

  it("參考星座裡有 Ketu 時逆數", () => {
    const rows = computeArgala(DEMO1, true);

    // Ketu 在摩羯：第 2 座往回數是射手，第 12 座是水瓶
    expect(rows[9].reversed).toBe(true);
    expect(rows[9].items[0]).toMatchObject({ argalaRashi: 8, obstructionRashi: 10, verdict: "obstruction" });
    expect(rows.filter((r) => r.reversed)).toHaveLength(1);
    expect(placeFromRashi(9, 4, true)).toBe(6);
    expect(placeFromRashi(9, 4, false)).toBe(0);
  });

  it("第 3 座有三顆凶星時是 Vipareeta Argala（示範盤三：黑分的月亮、土星、Rahu 同在摩羯）", () => {
    const rows = computeArgala(DEMO3, true);

    // 從天蠍起算，第 3 座是摩羯
    expect(rows[7].items[2]).toMatchObject({ argalaGrahas: [], obstructionRashi: 9, vipareetaGrahas: ["moon", "saturn", "rahu"], verdict: "vipareeta" });
    // 其他位置不會標成 Vipareeta
    const flagged = rows.flatMap((r) => r.items).filter((item) => item.verdict === "vipareeta");
    expect(flagged).toHaveLength(1);
  });

  it("同樣的位置，月亮在白分時只剩兩顆凶星，不成立", () => {
    const rows = computeArgala(DEMO3, false);

    expect(rows[7].items[2]).toMatchObject({ vipareetaGrahas: [], verdict: "none" });
  });
});

describe("maleficGrahas", () => {
  it("太陽、火星、土星、Rahu、Ketu 固定是凶星；月亮看白分黑分", () => {
    const apart = allIn(0, { mercury: 5 });

    expect(maleficGrahas(apart, false)).toEqual(["sun", "mars", "saturn", "rahu", "ketu"]);
    expect(maleficGrahas(apart, true)).toEqual(["sun", "moon", "mars", "saturn", "rahu", "ketu"]);
  });

  it("水星同座的凶星比吉星多才算凶星；獨處或吉凶一樣多時不算", () => {
    const withMalefics = allIn(0, { mercury: 5, sun: 5, mars: 5, venus: 5 });
    const tied = allIn(0, { mercury: 5, sun: 5, venus: 5 });

    expect(maleficGrahas(withMalefics, false)).toContain("mercury");
    expect(maleficGrahas(tied, false)).not.toContain("mercury");
    expect(maleficGrahas(allIn(0, { mercury: 5 }), false)).not.toContain("mercury");
  });
});
