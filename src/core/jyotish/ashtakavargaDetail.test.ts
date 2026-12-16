// SPDX-License-Identifier: AGPL-3.0-only
// 八分點延伸計算的測試。位置只用星座序號：一組虛構的，加上參考站三筆公開示範盤的星座位置。
import { describe, expect, it } from "vitest";
import {
  BENEFIC_PLACES,
  SOURCES,
  bhinnashtakavarga,
  computeAshtakavarga,
  type AshtakavargaPositions,
  type AshtakavargaTarget,
  type Bhinnashtakavarga,
} from "./ashtakavarga";
import {
  EKADHIPATYA_PAIRS,
  GRAHA_GUNAKARA,
  KAKSHYA_LORDS,
  RASHI_GUNAKARA,
  ekadhipatyaShodhana,
  kakshyaOf,
  kakshyaSegment,
  occupiedRashis,
  pindaMap,
  prastaraOf,
  reduceBav,
  trikonaShodhana,
} from "./ashtakavargaDetail";

/** 虛構盤：太陽牡羊、月亮金牛、火星摩羯、水星雙魚、木星巨蟹、金星雙魚、土星天秤、上升獅子 */
const SAMPLE: AshtakavargaPositions = { sun: 0, moon: 1, mars: 9, mercury: 11, jupiter: 3, venus: 11, saturn: 6, lagna: 4 };

/** 示範盤的星座位置（0 = 牡羊）：2000-03-01 16:30、1997-09-17 08:30、1990-04-20 08:30，皆為台北 */
const DEMO_2000: AshtakavargaPositions = { sun: 10, moon: 8, mars: 11, mercury: 10, jupiter: 0, venus: 9, saturn: 0, lagna: 3 };
const DEMO_1997: AshtakavargaPositions = { sun: 5, moon: 11, mars: 6, mercury: 4, jupiter: 9, venus: 6, saturn: 11, lagna: 6 };
const DEMO_1990: AshtakavargaPositions = { sun: 0, moon: 9, mars: 10, mercury: 0, jupiter: 2, venus: 10, saturn: 9, lagna: 1 };

/** 只有點數的 BAV；約減與 Pinda 只看點數，不看是誰給的 */
const bavFromPoints = (target: AshtakavargaTarget, points: number[]): Bhinnashtakavarga => ({
  target,
  points,
  contributors: points.map(() => []),
  total: points.reduce((a, b) => a + b, 0),
});

const pindas = (target: AshtakavargaTarget, positions: AshtakavargaPositions): number[] => {
  const r = reduceBav(bhinnashtakavarga(target, positions), positions);
  return [r.rashiPinda, r.grahaPinda, r.sodhyaPinda];
};

describe("prastaraOf", () => {
  it("每個來源一列，列內的 1 就是它給點的星座，逐星座加總等於 BAV", () => {
    // Arrange
    const bav = bhinnashtakavarga("sun", SAMPLE);

    // Act
    const table = prastaraOf(bav);

    // Assert
    expect(table.rows.map((r) => r.source)).toEqual([...SOURCES]);
    // 月亮在金牛，對太陽的吉位 3,6,10,11 → 巨蟹、天秤、水瓶、雙魚
    expect(table.rows[1].bindus).toEqual([0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1]);
    for (const r of table.rows) expect(r.total).toBe(BENEFIC_PLACES.sun[r.source].length);
    for (let rashi = 0; rashi < 12; rashi++) {
      expect(table.rows.reduce((s, r) => s + r.bindus[rashi], 0)).toBe(bav.points[rashi]);
    }
    expect(table.points).toEqual(bav.points);
  });

  it("回傳的點數是複本，改它不會動到原本的 BAV", () => {
    const bav = bhinnashtakavarga("mars", SAMPLE);
    const before = [...bav.points];

    prastaraOf(bav).points[0] = 99;

    expect(bav.points).toEqual(before);
  });
});

describe("Kakshya", () => {
  it("每 3°45′ 一段，邊界上的度數算下一段，30° 算第八段", () => {
    expect([0, 3.74, 3.75, 7.5, 14.99, 15, 26.25, 29.999, 30].map(kakshyaSegment)).toEqual([1, 1, 2, 3, 4, 5, 8, 8, 8]);
  });

  it("度數不在 0 到 30 之間時丟出錯誤", () => {
    expect(() => kakshyaSegment(-0.1)).toThrow(RangeError);
    expect(() => kakshyaSegment(30.01)).toThrow(RangeError);
    expect(() => kakshyaSegment(Number.NaN)).toThrow(RangeError);
  });

  it("八段的主星依序是土星、木星、火星、太陽、金星、水星、月亮、上升", () => {
    expect(KAKSHYA_LORDS).toEqual(["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon", "lagna"]);
  });

  it("給點與否看該段主星有沒有在這張 BAV 的這個星座給點", () => {
    // Arrange：示範盤太陽在水瓶；金星在摩羯，對太陽的吉位 6,7,12 不含水瓶（第 2 位）
    const bav = bhinnashtakavarga("sun", DEMO_2000);

    // Act：17°12′ 是第五段（金星）；0° 是第一段（土星在牡羊，水瓶是它的第 11 位）
    const fifth = kakshyaOf(bav, 10, 17.2);
    const first = kakshyaOf(bav, 10, 0);

    // Assert
    expect(fifth).toEqual({ target: "sun", rashi: 10, segment: 5, lord: "venus", bindu: false });
    expect(first).toMatchObject({ segment: 1, lord: "saturn", bindu: true });
  });
});

describe("trikonaShodhana", () => {
  it("每組三方星座各減去三者中最小的值", () => {
    expect(trikonaShodhana([4, 4, 4, 3, 2, 5, 6, 4, 7, 3, 4, 2])).toEqual([2, 1, 0, 1, 0, 2, 2, 2, 5, 0, 0, 0]);
  });

  it("三方之一是 0 時那一組不變，三者相等時全部歸零", () => {
    // 火象 5,0,3 不變；土象 2,2,2 歸零
    expect(trikonaShodhana([5, 2, 5, 5, 0, 2, 5, 5, 3, 2, 6, 6])).toEqual([5, 0, 0, 0, 0, 0, 0, 0, 3, 0, 1, 1]);
  });

  it("不論點數如何，約減後每組三方至少有一個 0，而且不變動傳入的陣列", () => {
    for (const target of SOURCES) {
      const points = bhinnashtakavarga(target, SAMPLE).points;
      const before = [...points];

      const reduced = trikonaShodhana(points);

      expect(points).toEqual(before);
      for (let g = 0; g < 4; g++) expect(Math.min(reduced[g], reduced[g + 4], reduced[g + 8])).toBe(0);
    }
  });
});

describe("ekadhipatyaShodhana", () => {
  /** 只放牡羊／天蠍這一對的值，其餘是 0 */
  const pair = (aries: number, scorpio: number): number[] => [aries, 0, 0, 0, 0, 0, 0, scorpio, 0, 0, 0, 0];
  const reduce = (aries: number, scorpio: number, occupied: number[]): number[] => {
    const out = ekadhipatyaShodhana(pair(aries, scorpio), new Set(occupied));
    return [out[0], out[7]];
  };

  it("成對的是同一顆星主管的兩個星座，巨蟹與獅子不在內", () => {
    expect(EKADHIPATYA_PAIRS.flat().sort((a, b) => a - b)).toEqual([0, 1, 2, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("兩座都有星時不動", () => {
    expect(reduce(3, 5, [0, 7])).toEqual([3, 5]);
    expect(reduce(3, 3, [0, 7])).toEqual([3, 3]);
  });

  it("其中一座是 0 時不動", () => {
    expect(reduce(0, 4, [])).toEqual([0, 4]);
    expect(reduce(4, 0, [0])).toEqual([4, 0]);
  });

  it("兩座都沒有星：相等就都歸零，不等就都取較小的值", () => {
    expect(reduce(2, 2, [])).toEqual([0, 0]);
    expect(reduce(1, 3, [])).toEqual([1, 1]);
    expect(reduce(4, 3, [])).toEqual([3, 3]);
  });

  it("只有一座有星：沒星的那座比較大就降到一樣，相等或比較小就歸零；有星的那座不動", () => {
    expect(reduce(1, 3, [0])).toEqual([1, 1]);
    expect(reduce(3, 1, [7])).toEqual([1, 1]);
    expect(reduce(2, 2, [0])).toEqual([2, 0]);
    expect(reduce(4, 1, [0])).toEqual([4, 0]);
    expect(reduce(1, 4, [7])).toEqual([0, 4]);
  });

  it("巨蟹與獅子的點數原樣保留，傳入的陣列不被變動", () => {
    const points = [1, 2, 3, 4, 5, 3, 2, 1, 2, 3, 3, 2];
    const before = [...points];

    const reduced = ekadhipatyaShodhana(points, new Set());

    expect(points).toEqual(before);
    expect([reduced[3], reduced[4]]).toEqual([4, 5]);
  });

  it("示範盤月亮那一張：牡羊 1 有星、天蠍 3 沒星，結果是降到 1 而不是相減的 2", () => {
    // Arrange：參考站 2000-03-01 示範盤月亮的 BAV 經 Trikona Shodhana 後的值
    const trikona = [1, 4, 0, 3, 0, 4, 0, 3, 0, 0, 1, 0];

    // Act
    const reduced = ekadhipatyaShodhana(trikona, occupiedRashis(DEMO_2000));

    // Assert
    expect(reduced).toEqual([1, 4, 0, 3, 0, 4, 0, 1, 0, 0, 1, 0]);
  });
});

describe("reduceBav 與 Pinda", () => {
  it("乘數：星座 7,10,8,4,10,6,7,8,9,5,11,12；行星 5,5,8,5,10,7,5", () => {
    expect(RASHI_GUNAKARA).toEqual([7, 10, 8, 4, 10, 6, 7, 8, 9, 5, 11, 12]);
    expect(GRAHA_GUNAKARA).toEqual({ sun: 5, moon: 5, mars: 8, mercury: 5, jupiter: 10, venus: 7, saturn: 5 });
  });

  it("佔據的星座只看七曜，上升不算", () => {
    expect([...occupiedRashis(DEMO_2000)].sort((a, b) => a - b)).toEqual([0, 8, 9, 10, 11]);
  });

  it("2000-03-01 示範盤太陽那一張的三個階段與參考站一致", () => {
    const r = reduceBav(bhinnashtakavarga("sun", DEMO_2000), DEMO_2000);

    expect(r.raw).toEqual([4, 4, 4, 3, 2, 5, 6, 4, 7, 3, 4, 2]);
    expect(r.trikona).toEqual([2, 1, 0, 1, 0, 2, 2, 2, 5, 0, 0, 0]);
    expect(r.ekadhipatya).toEqual([2, 1, 0, 1, 0, 2, 1, 0, 5, 0, 0, 0]);
    // Rasi Pinda：2×7 + 1×10 + 1×4 + 2×6 + 1×7 + 5×9；Graha Pinda：月亮在射手 5×5、木星與土星在牡羊 2×10 + 2×5
    expect([r.rashiPinda, r.grahaPinda, r.sodhyaPinda]).toEqual([92, 55, 147]);
  });

  it("三筆示範盤：月亮以外七張表的 Rasi／Graha／Sodhya Pinda 與參考站一致", () => {
    // 乘數與約減規則由 2000 年那筆對出來，另外兩筆是樣本外驗證
    const expected: [AshtakavargaPositions, Partial<Record<AshtakavargaTarget, number[]>>][] = [
      [DEMO_2000, { sun: [92, 55, 147], mars: [86, 92, 178], mercury: [105, 94, 199], jupiter: [72, 31, 103], venus: [131, 61, 192], saturn: [146, 50, 196], lagna: [103, 80, 183] }],
      [DEMO_1997, { sun: [107, 70, 177], mars: [132, 105, 237], mercury: [161, 135, 296], jupiter: [117, 40, 157], venus: [135, 95, 230], saturn: [122, 80, 202], lagna: [156, 55, 211] }],
      [DEMO_1990, { sun: [115, 90, 205], mars: [76, 40, 116], mercury: [127, 45, 172], jupiter: [95, 50, 145], venus: [64, 40, 104], saturn: [77, 50, 127], lagna: [84, 75, 159] }],
    ];
    for (const [positions, table] of expected) {
      for (const [target, want] of Object.entries(table)) expect(pindas(target as AshtakavargaTarget, positions), target).toEqual(want);
    }
  });

  it("以參考站列出的月亮原始 BAV 為輸入，三筆示範盤的約減與 Pinda 都與參考站一致", () => {
    const cases: [AshtakavargaPositions, number[], number[], number[]][] = [
      [DEMO_2000, [6, 6, 3, 4, 5, 6, 3, 4, 5, 2, 4, 1], [1, 4, 0, 3, 0, 4, 0, 1, 0, 0, 1, 0], [102, 25, 127]],
      [DEMO_1997, [3, 3, 3, 6, 7, 1, 2, 5, 5, 4, 5, 5], [0, 2, 1, 1, 4, 0, 0, 0, 2, 3, 0, 0], [105, 50, 155]],
      [DEMO_1990, [4, 2, 7, 5, 2, 3, 5, 6, 3, 4, 3, 5], [2, 0, 4, 0, 0, 0, 2, 0, 1, 2, 0, 0], [79, 80, 159]],
    ];
    for (const [positions, raw, ekadhipatya, want] of cases) {
      const r = reduceBav(bavFromPoints("moon", raw), positions);

      expect(r.ekadhipatya).toEqual(ekadhipatya);
      expect([r.rashiPinda, r.grahaPinda, r.sodhyaPinda]).toEqual(want);
    }
  });

  it("Sodhya Pinda 永遠是另外兩個的和，約減只會讓點數變小或不變", () => {
    for (const positions of [SAMPLE, DEMO_2000, DEMO_1997, DEMO_1990]) {
      for (const bav of computeAshtakavarga(positions).bav) {
        const r = reduceBav(bav, positions);

        expect(r.sodhyaPinda).toBe(r.rashiPinda + r.grahaPinda);
        r.raw.forEach((value, rashi) => {
          expect(r.trikona[rashi]).toBeLessThanOrEqual(value);
          expect(r.ekadhipatya[rashi]).toBeLessThanOrEqual(r.trikona[rashi]);
          expect(r.ekadhipatya[rashi]).toBeGreaterThanOrEqual(0);
        });
      }
    }
  });
});

describe("pindaMap", () => {
  it("從該星所在星座起十二宮，乘積取 27 與 12 的餘數；與參考站 2000-03-01 示範盤太陽的各列一致", () => {
    // Arrange
    const reduction = reduceBav(bhinnashtakavarga("sun", DEMO_2000), DEMO_2000);

    // Act
    const rows = pindaMap(reduction, DEMO_2000.sun);

    // Assert
    expect(rows.map((r) => r.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(rows.map((r) => r.rashi)).toEqual([10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(rows[0]).toEqual({ house: 1, rashi: 10, bindus: 4, product: 588, nakshatra: 21, trineNakshatras: [21, 3, 12], rashiNumber: 12 });
    expect(rows[7]).toMatchObject({ bindus: 5, product: 735, nakshatra: 6, trineNakshatras: [6, 15, 24], rashiNumber: 3 });
    expect(rows[10]).toMatchObject({ bindus: 7, product: 1029, nakshatra: 3, trineNakshatras: [3, 12, 21], rashiNumber: 9 });
    expect(rows.map((r) => r.nakshatra)).toEqual([21, 24, 21, 21, 21, 9, 24, 6, 18, 21, 3, 9]);
    expect(rows.map((r) => r.rashiNumber)).toEqual([12, 6, 12, 12, 12, 9, 6, 3, 6, 12, 9, 9]);
  });

  it("餘數是 0 時算第 27 宿、第 12 座，點數是 0 的星座也一樣", () => {
    // Arrange：Sodhya Pinda 108 = 27 × 4 = 12 × 9
    const reduction = { ...reduceBav(bavFromPoints("sun", [1, 0, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3]), SAMPLE), sodhyaPinda: 108 };

    // Act
    const rows = pindaMap(reduction, 0);

    // Assert
    expect(rows[0]).toMatchObject({ product: 108, nakshatra: 27, trineNakshatras: [27, 9, 18], rashiNumber: 12 });
    expect(rows[1]).toMatchObject({ bindus: 0, product: 0, nakshatra: 27, rashiNumber: 12 });
  });

  it("同組三宿相隔九宿，都落在 1 到 27", () => {
    const reduction = reduceBav(bhinnashtakavarga("saturn", DEMO_1990), DEMO_1990);

    for (const r of pindaMap(reduction, DEMO_1990.saturn)) {
      const [a, b, c] = r.trineNakshatras;
      expect(a).toBe(r.nakshatra);
      expect((b - a + 27) % 27).toBe(9);
      expect((c - a + 27) % 27).toBe(18);
      for (const n of r.trineNakshatras) expect(n >= 1 && n <= 27).toBe(true);
    }
  });
});
