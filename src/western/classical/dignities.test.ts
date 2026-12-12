// SPDX-License-Identifier: AGPL-3.0-only
// 尊貴表的測試：界的邊界、面的順序、三分性晝夜切換與分數加總。
import { describe, expect, it } from "vitest";
import { CHALDEAN_ORDER } from "@/western/constants";
import {
  DIGNITY_SCORE,
  EGYPTIAN_TERMS,
  dignityRowOf,
  dignityRows,
  faceRulerOf,
  faceRulers,
  participatingRulerOf,
  termOf,
  termRulerOf,
  triplicityRulerOf,
} from "./dignities";

describe("埃及界", () => {
  it("每個星座五段，相加剛好 30 度", () => {
    expect(EGYPTIAN_TERMS).toHaveLength(12);
    for (const [sign, bounds] of EGYPTIAN_TERMS.entries()) {
      expect(bounds, `星座 ${sign}`).toHaveLength(5);
      const total = bounds.reduce((sum, b) => sum + (b.to - b.from), 0);
      expect(total, `星座 ${sign} 的界長度`).toBe(30);
    }
  });

  it("每個星座的五段首尾相連、不重疊，從 0 到 30", () => {
    for (const [sign, bounds] of EGYPTIAN_TERMS.entries()) {
      expect(bounds[0].from, `星座 ${sign}`).toBe(0);
      expect(bounds[4].to, `星座 ${sign}`).toBe(30);
      for (let i = 1; i < bounds.length; i += 1) {
        expect(bounds[i].from, `星座 ${sign} 第 ${i} 段`).toBe(bounds[i - 1].to);
        expect(bounds[i].to).toBeGreaterThan(bounds[i].from);
      }
    }
  });

  it("界的主星只會是七顆古典行星，且同一個星座內不重複", () => {
    for (const bounds of EGYPTIAN_TERMS) {
      const rulers = bounds.map((b) => b.ruler);
      expect(new Set(rulers).size).toBe(5);
      for (const ruler of rulers) expect(CHALDEAN_ORDER).toContain(ruler);
    }
  });

  it("每一度都查得到唯一的界，邊界度數歸給後一段", () => {
    // 牡羊 0°–6° 木星、6°–12° 金星
    expect(termRulerOf(0)).toBe("jupiter");
    expect(termRulerOf(5.999)).toBe("jupiter");
    expect(termRulerOf(6)).toBe("venus");
    // 雙魚 28°–30° 土星，接回牡羊 0° 木星
    expect(termRulerOf(358)).toBe("saturn");
    expect(termRulerOf(359.999)).toBe("saturn");
    expect(termRulerOf(360)).toBe("jupiter");
    for (let lon = 0; lon < 360; lon += 0.5) {
      const bound = termOf(lon);
      const d = lon - Math.floor(lon / 30) * 30;
      expect(d, `黃經 ${lon}`).toBeGreaterThanOrEqual(bound.from);
      expect(d, `黃經 ${lon}`).toBeLessThan(bound.to);
    }
  });
});

describe("面（decan）", () => {
  it("每 10 度換一顆星，自牡羊 0 度起依迦勒底順序", () => {
    expect(faceRulerOf(0)).toBe("mars");
    expect(faceRulerOf(9.99)).toBe("mars");
    expect(faceRulerOf(10)).toBe("sun");
    expect(faceRulerOf(20)).toBe("venus");
    expect(faceRulerOf(30)).toBe("mercury"); // 金牛 0°–10°
    expect(faceRulerOf(40)).toBe("moon");
    expect(faceRulerOf(50)).toBe("saturn");
    expect(faceRulerOf(60)).toBe("jupiter"); // 雙子 0°–10°，一輪結束回到土星之後
  });

  it("36 個面依迦勒底順序循環，每顆星各掌 5 或 6 個面", () => {
    const rulers = faceRulers();
    expect(rulers).toHaveLength(36);
    for (let i = 1; i < rulers.length; i += 1) {
      const prev = CHALDEAN_ORDER.indexOf(rulers[i - 1]);
      expect(CHALDEAN_ORDER.indexOf(rulers[i]), `第 ${i} 面`).toBe((prev + 1) % 7);
    }
    // 36 ÷ 7 = 5 餘 1，所以每顆星至少 5 個面
    for (const planet of CHALDEAN_ORDER) {
      expect(rulers.filter((r) => r === planet).length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("三分性", () => {
  it("晝夜主星會互換，火象為日與木", () => {
    expect(triplicityRulerOf(0, true)).toBe("sun"); // 牡羊
    expect(triplicityRulerOf(0, false)).toBe("jupiter");
    expect(triplicityRulerOf(4, true)).toBe("sun"); // 獅子
    expect(triplicityRulerOf(8, false)).toBe("jupiter"); // 射手
    expect(participatingRulerOf(0)).toBe("saturn");
  });

  it("土、風、水三組的晝夜主星與共同主星", () => {
    expect([triplicityRulerOf(1, true), triplicityRulerOf(1, false), participatingRulerOf(1)]).toEqual([
      "venus",
      "moon",
      "mars",
    ]);
    expect([triplicityRulerOf(2, true), triplicityRulerOf(2, false), participatingRulerOf(2)]).toEqual([
      "saturn",
      "mercury",
      "jupiter",
    ]);
    expect([triplicityRulerOf(3, true), triplicityRulerOf(3, false), participatingRulerOf(3)]).toEqual([
      "venus",
      "mars",
      "moon",
    ]);
  });

  it("同元素的三個星座共用同一組主星", () => {
    for (const element of [0, 1, 2, 3]) {
      const signs = [element, element + 4, element + 8];
      const day = signs.map((s) => triplicityRulerOf(s, true));
      expect(new Set(day).size).toBe(1);
    }
  });
});

describe("尊貴分數", () => {
  it("日生盤的太陽在獅子座：入廟加三分性", () => {
    const row = dignityRowOf({ id: "sun", longitude: 135 }, true); // 獅子 15°
    expect(row.domicile.isSelf).toBe(true);
    expect(row.triplicity.isSelf).toBe(true);
    expect(row.triplicity.ruler).toBe("sun");
    expect(row.term.ruler).toBe("saturn");
    expect(row.face.ruler).toBe("jupiter");
    expect(row.score).toBe(DIGNITY_SCORE.domicile + DIGNITY_SCORE.triplicity);
    expect(row.peregrine).toBe(false);
  });

  it("同一個位置換成夜生盤，三分性就不再是太陽", () => {
    const row = dignityRowOf({ id: "sun", longitude: 135 }, false);
    expect(row.triplicity.ruler).toBe("jupiter");
    expect(row.triplicity.isSelf).toBe(false);
    expect(row.score).toBe(DIGNITY_SCORE.domicile);
  });

  it("落陷與入弱記負分，界的加分照算", () => {
    const mars = dignityRowOf({ id: "mars", longitude: 209 }, true); // 天秤 29°
    expect(mars.detriment.isSelf).toBe(true);
    expect(mars.term.isSelf).toBe(true);
    expect(mars.score).toBe(DIGNITY_SCORE.detriment + DIGNITY_SCORE.term);

    const sun = dignityRowOf({ id: "sun", longitude: 199 }, true); // 天秤 19°
    expect(sun.fall.isSelf).toBe(true);
    expect(sun.score).toBe(DIGNITY_SCORE.fall);
  });

  it("沒有任何尊貴的古典行星標為 peregrine", () => {
    const moon = dignityRowOf({ id: "moon", longitude: 135 }, true); // 月亮在獅子 15°
    expect(moon.score).toBe(0);
    expect(moon.peregrine).toBe(true);
  });

  it("天王星之後的三顆不判尊貴，分數為 0", () => {
    const row = dignityRowOf({ id: "uranus", longitude: 135 }, true);
    expect(row.classical).toBe(false);
    expect(row.score).toBe(0);
    expect(row.peregrine).toBe(false);
    expect(row.domicile.ruler).toBe("sun"); // 仍然看得到這個位置的主星是誰
  });

  it("沒有旺或弱的星座，那一欄為空", () => {
    const row = dignityRowOf({ id: "mercury", longitude: 65 }, true); // 雙子 5°
    expect(row.exaltation.ruler).toBe(null);
    expect(row.fall.ruler).toBe(null);
    expect(row.domicile.isSelf).toBe(true);
  });

  it("整張表依行星順序排列，缺的星不會補上", () => {
    const rows = dignityRows([{ id: "mars", longitude: 10 }, { id: "sun", longitude: 10 }], true);
    expect(rows.map((r) => r.id)).toEqual(["sun", "mars"]);
  });
});
