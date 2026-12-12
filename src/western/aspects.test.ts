// SPDX-License-Identifier: AGPL-3.0-only
// 相位判定的單元測試：邊界值、跨越 0° 牡羊、入相與出相。全部是手算得出的數字。
import { describe, expect, it } from "vitest";
import { aspectBetween, findAspects, signedDifference, type AspectInput } from "./aspects";
import { DEFAULT_ORBS } from "./constants";
import type { PointId } from "./types";

const at = (id: PointId, longitude: number, speed = 0): AspectInput => ({ id, longitude, speed });

describe("角度差", () => {
  it("折到 -180 到 180 之間，並且跨越 0°", () => {
    expect(signedDifference(10, 40)).toBe(30);
    expect(signedDifference(40, 10)).toBe(-30);
    expect(signedDifference(350, 20)).toBe(30);
    expect(signedDifference(20, 350)).toBe(-30);
    expect(signedDifference(0, 180)).toBe(180);
  });
});

describe("相位的容許度邊界", () => {
  it("預設容許度：合相 7°，沖、拱、刑、六合各 6°", () => {
    expect(DEFAULT_ORBS).toEqual({ conjunction: 7, opposition: 6, trine: 6, square: 6, sextile: 6 });
  });

  it("差距剛好等於容許度時成立，多一點點就不成立", () => {
    // 合相 7°
    expect(aspectBetween(at("sun", 100), at("moon", 107), DEFAULT_ORBS)?.type).toBe("conjunction");
    expect(aspectBetween(at("sun", 100), at("moon", 107.01), DEFAULT_ORBS)).toBeNull();
    // 六分相 60° ± 6°
    expect(aspectBetween(at("sun", 100), at("moon", 154), DEFAULT_ORBS)?.type).toBe("sextile");
    expect(aspectBetween(at("sun", 100), at("moon", 166), DEFAULT_ORBS)?.type).toBe("sextile");
    expect(aspectBetween(at("sun", 100), at("moon", 153.99), DEFAULT_ORBS)).toBeNull();
    expect(aspectBetween(at("sun", 100), at("moon", 166.01), DEFAULT_ORBS)).toBeNull();
    // 四分相 90° ± 6°
    expect(aspectBetween(at("sun", 100), at("moon", 196), DEFAULT_ORBS)?.type).toBe("square");
    expect(aspectBetween(at("sun", 100), at("moon", 196.01), DEFAULT_ORBS)).toBeNull();
    // 三分相 120° ± 6°
    expect(aspectBetween(at("sun", 100), at("moon", 214), DEFAULT_ORBS)?.type).toBe("trine");
    expect(aspectBetween(at("sun", 100), at("moon", 213.99), DEFAULT_ORBS)).toBeNull();
    // 對分相 180° ± 6°
    expect(aspectBetween(at("sun", 100), at("moon", 274), DEFAULT_ORBS)?.type).toBe("opposition");
    expect(aspectBetween(at("sun", 100), at("moon", 273.99), DEFAULT_ORBS)).toBeNull();
  });

  it("各相位之間的空檔不成相位", () => {
    for (const lon of [110, 130, 150, 170, 200, 230, 250, 270]) {
      expect(aspectBetween(at("sun", 100), at("moon", lon), DEFAULT_ORBS)).toBeNull();
    }
  });

  it("回報實際角距與差距", () => {
    const a = aspectBetween(at("sun", 10), at("moon", 132.5), DEFAULT_ORBS);
    expect(a).toMatchObject({ a: "sun", b: "moon", type: "trine", angle: 120 });
    expect(a?.separation).toBeCloseTo(122.5, 9);
    expect(a?.orb).toBeCloseTo(2.5, 9);
  });

  it("跨越 0° 牡羊的合相與對分相", () => {
    const conj = aspectBetween(at("sun", 358), at("moon", 3), DEFAULT_ORBS);
    expect(conj?.type).toBe("conjunction");
    expect(conj?.orb).toBeCloseTo(5, 9);
    const opp = aspectBetween(at("sun", 359), at("moon", 177), DEFAULT_ORBS);
    expect(opp?.type).toBe("opposition");
    expect(opp?.orb).toBeCloseTo(2, 9);
  });

  it("容許度設為 0 時只有完全準確才成立", () => {
    const tight = { conjunction: 0, opposition: 0, trine: 0, square: 0, sextile: 0 };
    expect(aspectBetween(at("sun", 10), at("moon", 100), tight)?.type).toBe("square");
    expect(aspectBetween(at("sun", 10), at("moon", 100.001), tight)).toBeNull();
  });

  it("容許度大到兩種相位重疊時，取差距較小的那一種", () => {
    const wide = { conjunction: 40, opposition: 6, trine: 6, square: 6, sextile: 40 };
    // 角距 25°：離合相 25°、離六分相 35°
    expect(aspectBetween(at("sun", 0), at("moon", 25), wide)?.type).toBe("conjunction");
    // 角距 35°：離合相 35°、離六分相 25°
    expect(aspectBetween(at("sun", 0), at("moon", 35), wide)?.type).toBe("sextile");
  });
});

describe("入相與出相", () => {
  it("快的星從後面追上慢的星是入相，超過之後是出相", () => {
    // 月亮在 95°，每天走 13°；太陽在 100°，每天走 1°
    expect(aspectBetween(at("sun", 100, 1), at("moon", 95, 13), DEFAULT_ORBS)?.phase).toBe("applying");
    expect(aspectBetween(at("sun", 100, 1), at("moon", 105, 13), DEFAULT_ORBS)?.phase).toBe("separating");
  });

  it("與兩點的先後順序無關", () => {
    expect(aspectBetween(at("moon", 95, 13), at("sun", 100, 1), DEFAULT_ORBS)?.phase).toBe("applying");
    expect(aspectBetween(at("moon", 105, 13), at("sun", 100, 1), DEFAULT_ORBS)?.phase).toBe("separating");
  });

  it("四分相：角距還沒到 90° 且正在拉開是入相", () => {
    // 角距 87°，月亮比較快，角距持續變大
    expect(aspectBetween(at("sun", 0, 1), at("moon", 87, 13), DEFAULT_ORBS)?.phase).toBe("applying");
    // 角距 93°，繼續拉開，已經過了 90°
    expect(aspectBetween(at("sun", 0, 1), at("moon", 93, 13), DEFAULT_ORBS)?.phase).toBe("separating");
  });

  it("逆行的星往回走向準確相位是入相", () => {
    // 水星在 103° 逆行，太陽在 100° 順行：兩者互相靠近
    expect(aspectBetween(at("sun", 100, 1), at("mercury", 103, -1), DEFAULT_ORBS)?.phase).toBe("applying");
    // 水星在 97° 逆行：已經錯開，越離越遠
    expect(aspectBetween(at("sun", 100, 1), at("mercury", 97, -1), DEFAULT_ORBS)?.phase).toBe("separating");
  });

  it("對分相在 180° 兩側的判定", () => {
    // 月亮在太陽前方 178°，繼續往前：靠近 180°
    expect(aspectBetween(at("sun", 0, 1), at("moon", 178, 13), DEFAULT_ORBS)?.phase).toBe("applying");
    // 月亮在太陽前方 182°（等於後方 178°），繼續往前：遠離 180°
    expect(aspectBetween(at("sun", 0, 1), at("moon", 182, 13), DEFAULT_ORBS)?.phase).toBe("separating");
  });

  it("差距為 0 或兩點速度相同時標為正相位", () => {
    expect(aspectBetween(at("sun", 100, 1), at("moon", 220, 13), DEFAULT_ORBS)?.phase).toBe("exact");
    expect(aspectBetween(at("sun", 100, 1), at("venus", 102, 1), DEFAULT_ORBS)?.phase).toBe("exact");
  });
});

describe("整組相位", () => {
  it("每一對只算一次，並且可以排除指定的組合", () => {
    const points = [at("sun", 0, 1), at("moon", 90, 13), at("asc", 180, 360), at("mc", 270, 360)];
    const all = findAspects(points, DEFAULT_ORBS);
    // 0-90、0-180、0-270、90-180、90-270、180-270 六對都成相位
    expect(all).toHaveLength(6);
    const withoutAngles = findAspects(points, DEFAULT_ORBS, (a, b) => a === "asc" && b === "mc");
    expect(withoutAngles).toHaveLength(5);
    expect(withoutAngles.some((x) => x.a === "asc" && x.b === "mc")).toBe(false);
  });
});
