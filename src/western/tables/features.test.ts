// SPDX-License-Identifier: AGPL-3.0-only
// 特徵（互容、接納、映點、緊要度數、曜升度數、同度）的單元測試。
// 所有位置都是直接給的虛構黃經，不牽涉任何真實出生資料。
import { describe, expect, it } from "vitest";
import { DEFAULT_ORBS } from "@/western/constants";
import type { Orbs, PlanetId } from "@/western/types";
import { chartFeatures, isAtHome, receptionOf, receptionsAt, type FeatureInput } from "./features";

const at = (sign: number, degree: number) => sign * 30 + degree;
const body = (id: PlanetId, longitude: number, speed = 1): FeatureInput => ({ id, longitude, speed });
const ORBS: Orbs = DEFAULT_ORBS;

describe("某顆星在某個位置握有的尊貴", () => {
  it("金星在雙魚 5° 有曜升、三分與界", () => {
    expect(receptionsAt("venus", at(11, 5)).sort()).toEqual(["exaltation", "term", "triplicity"]);
  });

  it("火星在摩羯 15° 有曜升、三分與面", () => {
    expect(receptionsAt("mars", at(9, 15)).sort()).toEqual(["exaltation", "face", "triplicity"]);
  });

  it("沒有任何尊貴時回傳空陣列", () => {
    // 雙魚 25° 的主星是木星（本垣）、金星（曜升）、火星（三分、界、面）、月亮（三分）
    expect(receptionsAt("saturn", at(11, 25))).toEqual([]);
  });

  it("本垣看的是星座的古典守護星", () => {
    expect(receptionsAt("jupiter", at(11, 25))).toContain("domicile");
    expect(receptionsAt("neptune", at(11, 25))).toEqual([]);
  });
});

describe("接納的成立條件", () => {
  it("落在自己廟宮的星不算被接納", () => {
    expect(isAtHome("mars", at(0, 13))).toBe(true);
    expect(isAtHome("mars", at(9, 13))).toBe(false);
    // 太陽在牡羊 13° 有曜升、三分與面，但火星在自己家裡，不算被接納
    expect(receptionsAt("sun", at(0, 13)).length).toBeGreaterThan(0);
    expect(receptionOf("mars", at(0, 13), "sun")).toEqual([]);
  });

  it("只有「面」太弱，不足以成立接納", () => {
    // 水星在金牛 2° 只有面
    expect(receptionsAt("mercury", at(1, 2))).toEqual(["face"]);
    expect(receptionOf("jupiter", at(1, 2), "mercury")).toEqual([]);
  });

  it("面以外的尊貴成立接納，面會一起列出來", () => {
    // 月亮在金牛 12° 有曜升、三分與面
    expect(receptionOf("saturn", at(1, 12), "moon").sort()).toEqual(["exaltation", "face", "triplicity"]);
  });
});

describe("互容與接納", () => {
  const moon = body("moon", at(9, 15.66), 11.9);
  const saturn = body("saturn", at(1, 12.44), 0.08);

  it("兩邊互相有尊貴就是互容；再成相位時會標出相位", () => {
    const features = chartFeatures([moon, saturn], ORBS);
    const mutual = features.filter((f) => f.kind === "mutualReception");
    expect(mutual).toHaveLength(1);
    expect(mutual[0]).toMatchObject({ a: "moon", b: "saturn", atA: ["domicile"], aspect: "trine" });
    expect(mutual[0].kind === "mutualReception" && mutual[0].atB.sort()).toEqual([
      "exaltation",
      "face",
      "triplicity",
    ]);
  });

  it("沒有相位時仍然是互容，只是相位欄為 null", () => {
    // 水星在雙魚 11°38′ 與金星在水瓶 15°01′：互相有尊貴，彼此沒有主要相位
    const features = chartFeatures([body("mercury", at(11, 11.63)), body("venus", at(10, 15.01), 1.2)], ORBS);
    const mutual = features.filter((f) => f.kind === "mutualReception");
    expect(mutual).toHaveLength(1);
    expect(mutual[0].kind === "mutualReception" && mutual[0].aspect).toBeNull();
  });

  it("單向接納要有本垣或曜升，而且兩顆星成相位", () => {
    // 火星在牡羊（自己家）以曜升、三分、面接納摩羯的月亮，兩者成四分相
    const mars = body("mars", at(0, 13.86), 0.75);
    const features = chartFeatures([moon, mars], ORBS);
    const received = features.filter((f) => f.kind === "reception");
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ received: "moon", by: "mars", aspect: "square" });
  });

  it("只有三分或界時不算單向接納", () => {
    // 月亮以水象共同主星的身分「主宰」雙魚的太陽，兩者成六分相，但只有三分，不列
    const features = chartFeatures([body("sun", at(11, 11.06)), body("moon", at(9, 15.66), 11.9)], ORBS);
    expect(features.filter((f) => f.kind === "reception")).toHaveLength(0);
  });

  it("兩邊都沒有尊貴時什麼都不產生", () => {
    // 土星在雙子 10°：金星在這裡沒有任何尊貴，所以不會互容
    const features = chartFeatures([body("saturn", at(2, 10), 0.08), body("venus", at(4, 5), 1.2)], ORBS);
    expect(features.filter((f) => f.kind === "mutualReception" || f.kind === "reception")).toHaveLength(0);
  });
});

describe("映點、度數與同度", () => {
  it("互成映點的兩顆星會被列出來，差距超過容許度就不列", () => {
    // 映點 = 180° − 黃經：摩羯 15°40′ 的映點在射手 14°20′
    const moon = body("moon", at(9, 15.66), 11.9);
    const pluto = body("pluto", at(8, 12.845), 0.01);
    const hit = chartFeatures([moon, pluto], ORBS).filter((f) => f.kind === "antiscia");
    expect(hit).toHaveLength(1);
    expect(hit[0]).toMatchObject({ a: "moon", b: "pluto", contra: false });
    expect(hit[0].kind === "antiscia" && hit[0].orb).toBeCloseTo(1.495, 2);

    const far = chartFeatures([moon, body("pluto", at(8, 5), 0.01)], ORBS).filter((f) => f.kind === "antiscia");
    expect(far).toHaveLength(0);
  });

  it("反映點用 0° 牡羊—0° 天秤軸鏡射", () => {
    const saturn = body("saturn", at(1, 12.44), 0.08);
    const uranus = body("uranus", at(10, 18.17), 0.05);
    const hit = chartFeatures([saturn, uranus], ORBS).filter((f) => f.kind === "antiscia");
    expect(hit).toHaveLength(1);
    expect(hit[0]).toMatchObject({ contra: true });
    expect(hit[0].kind === "antiscia" && hit[0].orb).toBeCloseTo(0.61, 2);
  });

  it("緊要度數、曜升度數與同度", () => {
    const features = chartFeatures(
      [body("mars", at(0, 13.86), 0.75), body("jupiter", at(1, 2.74), 0.19), body("saturn", at(1, 12.44), 0.08)],
      ORBS,
    );
    expect(features.filter((f) => f.kind === "criticalDegree").map((f) => f.kind === "criticalDegree" && f.id)).toEqual([
      "mars",
    ]);
    const exalt = features.filter((f) => f.kind === "exaltationDegree");
    expect(exalt).toHaveLength(1);
    expect(exalt[0]).toMatchObject({ id: "jupiter", exaltDegree: 3 });

    // 牡羊 13° 與金牛 12° 不同度
    expect(features.filter((f) => f.kind === "sameDegree")).toHaveLength(0);
    const same = chartFeatures([body("sun", at(11, 11.06)), body("mercury", at(11, 11.63), -1.04)], ORBS).filter(
      (f) => f.kind === "sameDegree",
    );
    expect(same).toHaveLength(1);
    expect(same[0]).toMatchObject({ a: "sun", b: "mercury", degree: 11 });
  });
});
