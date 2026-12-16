// SPDX-License-Identifier: AGPL-3.0-only
// Pachakadi、Marana Karaka Sthana、燃燒、Graha Yuddha 的測試。位置都是手工指定的虛構數字。
import { describe, expect, it } from "vitest";
import { COMBUSTION_ORB } from "../constants";
import type { FriendshipPositions } from "./friendship";
import {
  PACHAKADI_TABLE,
  computeCombustion,
  computeGrahaYuddha,
  computeMaranaKaraka,
  computePachakadi,
  type ConditionGraha,
} from "./grahaConditions";

const POSITIONS: FriendshipPositions = { sun: 10, moon: 8, mars: 11, mercury: 10, jupiter: 0, venus: 9, saturn: 0 };

describe("computePachakadi", () => {
  it("七曜各四項，共 28 列，依 Pachaka、Bodhaka、Karaka、Vedhaka 排列", () => {
    const rows = computePachakadi(POSITIONS);

    expect(rows).toHaveLength(28);
    expect(rows.slice(0, 4).map((r) => [r.of, r.role, r.graha, r.place])).toEqual([
      ["sun", "pachaka", "saturn", 6],
      ["sun", "bodhaka", "mars", 7],
      ["sun", "karaka", "jupiter", 9],
      ["sun", "vedhaka", "venus", 11],
    ]);
  });

  it("列出規定位置落在哪個星座與對象實際的位置", () => {
    // 太陽在水瓶：第 6 座是巨蟹；土星在牡羊，是太陽起算的第 3 座
    const row = computePachakadi(POSITIONS)[0];

    expect(row).toMatchObject({ rashi: 3, actual: 3, holds: false });
  });

  it("對象剛好落在規定位置時成立", () => {
    // 月亮在射手，太陽在水瓶是第 3 座；火星在雙魚，水星在水瓶是第 12 座
    const holding = computePachakadi(POSITIONS)
      .filter((r) => r.holds)
      .map((r) => [r.of, r.role]);

    expect(holding).toEqual([
      ["moon", "vedhaka"],
      ["mars", "vedhaka"],
    ]);
  });

  it("表裡的對象都不是自己，位置都在 2 到 12 之間", () => {
    const entries = Object.entries(PACHAKADI_TABLE);

    for (const [of, rules] of entries) {
      expect(rules).toHaveLength(4);
      for (const [graha, place] of rules) {
        expect(graha).not.toBe(of);
        expect(place >= 2 && place <= 12).toBe(true);
      }
    }
  });
});

describe("computeMaranaKaraka", () => {
  it("太陽第 12、月亮第 8、火星與水星第 7、木星第 3、金星第 6、土星第 1、Rahu 第 9", () => {
    const houses = { sun: 12, moon: 6, mars: 1, mercury: 7, jupiter: 4, venus: 6, saturn: 6, rahu: 9, ketu: 3 };

    const rows = computeMaranaKaraka(houses);

    expect(rows.map((r) => [r.id, r.sthana, r.matches])).toEqual([
      ["sun", 12, true],
      ["moon", 8, false],
      ["mars", 7, false],
      ["mercury", 7, true],
      ["jupiter", 3, false],
      ["venus", 6, true],
      ["saturn", 1, false],
      ["rahu", 9, true],
    ]);
  });

  it("沒有宮位的星略過", () => {
    const rows = computeMaranaKaraka({ sun: 12 });

    expect(rows).toEqual([{ id: "sun", house: 12, sthana: 12, matches: true }]);
  });
});

const graha = (id: ConditionGraha["id"], longitude: number, extra: Partial<ConditionGraha> = {}): ConditionGraha => ({ id, longitude, retrograde: false, ...extra });

describe("computeCombustion", () => {
  it("只列月亮到土星，門檻與命盤用的是同一張表", () => {
    const grahas = [graha("sun", 100), graha("moon", 150), graha("mars", 110), graha("rahu", 101)];

    const rows = computeCombustion(grahas);

    expect(rows.map((r) => r.id)).toEqual(["moon", "mars"]);
    expect(rows[1]).toMatchObject({ distance: 10, orb: COMBUSTION_ORB.mars!.direct, combust: true });
  });

  it("逆行的水星門檻較小：相距 13° 順行算燃燒，逆行不算", () => {
    const direct = computeCombustion([graha("sun", 100), graha("mercury", 113)])[0];
    const retrograde = computeCombustion([graha("sun", 100), graha("mercury", 113, { retrograde: true })])[0];

    expect(direct).toMatchObject({ orb: 14, combust: true });
    expect(retrograde).toMatchObject({ orb: 12, combust: false });
  });

  it("角距剛好等於門檻不算燃燒；跨過 0° 也取最短角距", () => {
    const atOrb = computeCombustion([graha("sun", 100), graha("jupiter", 111)])[0];
    const acrossZero = computeCombustion([graha("sun", 358), graha("jupiter", 3)])[0];

    expect(atOrb.combust).toBe(false);
    expect(acrossZero).toMatchObject({ distance: 5, combust: true });
  });

  it("缺少太陽時丟出錯誤", () => {
    expect(() => computeCombustion([graha("moon", 10)])).toThrow("sun");
  });
});

describe("computeGrahaYuddha", () => {
  it("五顆星裡相距 1° 以內才算交戰；太陽、月亮、交點不參戰", () => {
    const grahas = [graha("sun", 50.2), graha("moon", 50.1), graha("mars", 50), graha("jupiter", 51.5), graha("rahu", 50.3)];

    const wars = computeGrahaYuddha(grahas);

    expect(wars).toEqual([]);
  });

  it("黃緯偏北的一方為勝", () => {
    const grahas = [graha("mars", 50, { latitude: -0.4 }), graha("jupiter", 50.6, { latitude: 0.9 })];

    const wars = computeGrahaYuddha(grahas);

    expect(wars).toHaveLength(1);
    expect(wars[0].pair).toEqual(["mars", "jupiter"]);
    expect(wars[0].distance).toBeCloseTo(0.6, 9);
    expect(wars[0].winner).toBe("jupiter");
  });

  it("金星參戰就是勝方，不看黃緯", () => {
    const grahas = [graha("venus", 200, { latitude: -2 }), graha("saturn", 200.9, { latitude: 2 })];

    const wars = computeGrahaYuddha(grahas);

    expect(wars[0].winner).toBe("venus");
  });

  it("黃緯相同或沒有黃緯時不判定勝負", () => {
    const sameLatitude = computeGrahaYuddha([graha("mars", 10, { latitude: 1 }), graha("mercury", 10.5, { latitude: 1 })]);
    const noLatitude = computeGrahaYuddha([graha("mars", 10), graha("mercury", 10.5)]);

    expect(sameLatitude[0].winner).toBeNull();
    expect(noLatitude[0].winner).toBeNull();
  });
});
