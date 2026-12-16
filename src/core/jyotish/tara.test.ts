// SPDX-License-Identifier: AGPL-3.0-only
// Nava Tara、特殊宿、星宿相位的手算案例。星宿用 0 到 26 的索引（0 = Ashwini）。
import { describe, expect, it } from "vitest";
import {
  NAKSHATRA_DRISHTI,
  SPECIAL_NAKSHATRAS,
  TARA_NAMES,
  computeNakshatraDrishti,
  countFromNakshatra,
  nthNakshatraFrom,
  specialNakshatras,
  taraGroups,
  taraOfCount,
  taraPlacement,
} from "./tara";

describe("起算序數", () => {
  it("參照宿本身是第 1，往回一宿是第 27", () => {
    expect(countFromNakshatra(19, 19)).toBe(1);
    expect(countFromNakshatra(19, 18)).toBe(27);
    expect(countFromNakshatra(19, 1)).toBe(10); // 跨過第 27 宿繞回來
  });

  it("nthNakshatraFrom 與 countFromNakshatra 互為反運算", () => {
    for (let reference = 0; reference < 27; reference++) {
      for (let count = 1; count <= 27; count++) {
        expect(countFromNakshatra(reference, nthNakshatraFrom(reference, count))).toBe(count);
      }
    }
  });
});

describe("Nava Tara", () => {
  it("第 1、10、19 宿都是 Janma，第 9、18、27 宿都是 Parama Mitra", () => {
    expect([1, 10, 19].map(taraOfCount)).toEqual(["Janma", "Janma", "Janma"]);
    expect([9, 18, 27].map(taraOfCount)).toEqual(["Parama Mitra", "Parama Mitra", "Parama Mitra"]);
    expect(taraOfCount(3)).toBe("Vipat");
    expect(taraOfCount(16)).toBe("Naidhana");
  });

  it("從第 20 宿起算：Janma 是第 20、2、11 宿，Parama Mitra 是第 1、10、19 宿", () => {
    const groups = taraGroups(19);

    expect(groups.map((g) => g.tara)).toEqual([...TARA_NAMES]);
    expect(groups[0].nakshatras.map((n) => n + 1)).toEqual([20, 2, 11]);
    expect(groups[8].nakshatras.map((n) => n + 1)).toEqual([1, 10, 19]);
  });

  it("九類合起來剛好是 27 宿各一次", () => {
    for (let reference = 0; reference < 27; reference++) {
      const all = taraGroups(reference).flatMap((g) => g.nakshatras);
      expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 27 }, (_, i) => i));
    }
  });

  it("某一宿的序數與類別", () => {
    // 參照第 20 宿：第 24 宿是第 5 宿 Pratyak，第 8 宿是第 16 宿 Naidhana
    expect(taraPlacement(19, 23)).toEqual({ count: 5, tara: "Pratyak" });
    expect(taraPlacement(19, 7)).toEqual({ count: 16, tara: "Naidhana" });
  });
});

describe("特殊宿", () => {
  it("十一個名稱與起算序數", () => {
    expect(SPECIAL_NAKSHATRAS.map((s) => `${s.name} ${s.count}`)).toEqual([
      "Janma 1",
      "Karma 10",
      "Samudayika 18",
      "Sanghatika 16",
      "Jati 4",
      "Naidhana 7",
      "Desa 12",
      "Abhisheka 13",
      "Adhana 19",
      "Vainasika 22",
      "Manasa 25",
    ]);
  });

  it("從第 20 宿起算：Karma 落在第 2 宿，Manasa 落在第 17 宿", () => {
    const items = specialNakshatras(19);

    expect(items.find((s) => s.name === "Janma")?.nakshatra).toBe(19);
    expect(items.find((s) => s.name === "Karma")?.nakshatra).toBe(1);
    expect(items.find((s) => s.name === "Manasa")?.nakshatra).toBe(16);
  });
});

describe("星宿相位", () => {
  it("七曜各自的起算序數；Rahu、Ketu 沒有", () => {
    expect(NAKSHATRA_DRISHTI.sun).toEqual([14, 15]);
    expect(NAKSHATRA_DRISHTI.mars).toEqual([1, 3, 7, 8, 15]);
    expect(NAKSHATRA_DRISHTI.jupiter).toEqual([10, 15, 19]);
    expect(NAKSHATRA_DRISHTI.saturn).toEqual([3, 5, 15, 19]);
    expect(NAKSHATRA_DRISHTI.rahu).toBeUndefined();
    expect(NAKSHATRA_DRISHTI.ketu).toBeUndefined();
  });

  it("照到的宿跨過第 27 宿時繞回來，被照到的對象依上升、九曜的順序列出", () => {
    // 火星在第 27 宿：第 1、3、7、8、15 宿是第 27、2、6、7、14 宿
    const rows = computeNakshatraDrishti({ sun: 23, moon: 19, mars: 26, mercury: 23, jupiter: 0, venus: 21, saturn: 1, rahu: 7, ketu: 20, lagna: 8 });

    const mars = rows.find((r) => r.graha === "mars");
    expect(mars?.targets.map((n) => n + 1)).toEqual([27, 2, 6, 7, 14]);
    expect(mars?.aspected).toEqual(["mars", "saturn"]); // 火星自己在第 27 宿，土星在第 2 宿
    // 金星在第 22 宿：照第 22、9 宿，上升在第 9 宿
    expect(rows.find((r) => r.graha === "venus")?.aspected).toEqual(["lagna", "venus"]);
    expect(rows.map((r) => r.graha)).toEqual(["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"]);
  });

  it("沒有上升時只看九曜；缺少位置的星不列", () => {
    const rows = computeNakshatraDrishti({ sun: 0, moon: 13 });

    expect(rows.map((r) => r.graha)).toEqual(["sun", "moon"]);
    // 太陽在第 1 宿照第 14、15 宿，月亮在第 14 宿
    expect(rows[0].aspected).toEqual(["moon"]);
    // 月亮在第 14 宿照第 27、1 宿，太陽在第 1 宿
    expect(rows[1].targets.map((n) => n + 1)).toEqual([27, 1]);
    expect(rows[1].aspected).toEqual(["sun"]);
  });
});
