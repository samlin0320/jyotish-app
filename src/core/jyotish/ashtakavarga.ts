// SPDX-License-Identifier: AGPL-3.0-only
// 八分點（Ashtakavarga）。
//
// 採用的規則：Brihat Parashara Hora Shastra（BPHS）〈Ashtakavarga〉章的 Parashara 貢獻表。
// 八個參照點（七曜與上升）各自從「它所在的星座」起算，在表列的宮位各投一點（bindu）。
//   - Bhinnashtakavarga（BAV）：某一顆星從八個參照點得到的點數，分布在十二星座。
//     各星的總點數是固定的：太陽 48、月亮 49、火星 39、水星 54、木星 56、金星 52、土星 39。
//   - Sarvashtakavarga（SAV）：七曜的 BAV 逐星座相加，總和固定為 337。
//     上升自己的八分點（Lagnashtakavarga，49 點）依 BPHS 另外列出，不計入 SAV。
//   - Rahu、Ketu 不參與。
//
// 流派差異：各書的表在少數幾格不同。這裡依 BPHS Ch. 66（英譯本 sloka 46–48、56–58）：
//   - 月亮的 BAV 中木星給點的位置是 1,2,4,7,8,10,11（Varahamihira 一派以 12 取代 2）；
//   - 金星的 BAV 中火星給點的位置是 3,4,6,9,11,12（另一派以 5 取代 4）。
// 月亮的 BAV 中「月亮自己」與「火星」誰在第 9 座給點，各版本也有出入：B. V. Raman
// 《Ashtakavarga System of Prediction》作月亮 1,3,6,7,10,11、火星 2,3,5,6,9,10,11；
// 這裡採另一個版本（月亮 1,3,6,7,9,10,11；火星 2,3,5,6,10,11），兩者總點數都是 49。
// 選這一版是因為它和參考軟體一致：用三筆示範盤逐格比對過月亮的 BAV 與 SAV。
//
// 這個檔案只做整數運算，不依賴星曆、React 或瀏覽器 API。
import { SEVEN } from "../constants";
import type { ChartFacts, GrahaId } from "../types";

/** 八個參照點：七曜加上升 */
export type AshtakavargaSource = (typeof SOURCES)[number];
/** 有自己一張 BAV 的對象：七曜加上升 */
export type AshtakavargaTarget = AshtakavargaSource;

export const SOURCES = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "lagna"] as const;

type Table = Record<AshtakavargaTarget, Record<AshtakavargaSource, readonly number[]>>;

/**
 * Parashara 貢獻表。
 * BENEFIC_PLACES[對象][參照點] = 從參照點所在星座起算（含本座為第 1）會得到一點的宮位。
 */
export const BENEFIC_PLACES: Table = {
  sun: {
    sun: [1, 2, 4, 7, 8, 9, 10, 11],
    moon: [3, 6, 10, 11],
    mars: [1, 2, 4, 7, 8, 9, 10, 11],
    mercury: [3, 5, 6, 9, 10, 11, 12],
    jupiter: [5, 6, 9, 11],
    venus: [6, 7, 12],
    saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    lagna: [3, 4, 6, 10, 11, 12],
  },
  moon: {
    sun: [3, 6, 7, 8, 10, 11],
    moon: [1, 3, 6, 7, 9, 10, 11],
    mars: [2, 3, 5, 6, 10, 11],
    mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    // BPHS Ch. 66 sloka 46–48；Varahamihira 一派作 1,4,7,8,10,11,12
    jupiter: [1, 2, 4, 7, 8, 10, 11],
    venus: [3, 4, 5, 7, 9, 10, 11],
    saturn: [3, 5, 6, 11],
    lagna: [3, 6, 10, 11],
  },
  mars: {
    sun: [3, 5, 6, 10, 11],
    moon: [3, 6, 11],
    mars: [1, 2, 4, 7, 8, 10, 11],
    mercury: [3, 5, 6, 11],
    jupiter: [6, 10, 11, 12],
    venus: [6, 8, 11, 12],
    saturn: [1, 4, 7, 8, 9, 10, 11],
    lagna: [1, 3, 6, 10, 11],
  },
  mercury: {
    sun: [5, 6, 9, 11, 12],
    moon: [2, 4, 6, 8, 10, 11],
    mars: [1, 2, 4, 7, 8, 9, 10, 11],
    mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    jupiter: [6, 8, 11, 12],
    venus: [1, 2, 3, 4, 5, 8, 9, 11],
    saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  jupiter: {
    sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    moon: [2, 5, 7, 9, 11],
    mars: [1, 2, 4, 7, 8, 10, 11],
    mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    venus: [2, 5, 6, 9, 10, 11],
    saturn: [3, 5, 6, 12],
    lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  venus: {
    sun: [8, 11, 12],
    moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    // BPHS Ch. 66 sloka 56–58；另一派作 3,5,6,9,11,12
    mars: [3, 4, 6, 9, 11, 12],
    mercury: [3, 5, 6, 9, 11],
    jupiter: [5, 8, 9, 10, 11],
    venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    saturn: [3, 4, 5, 8, 9, 10, 11],
    lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  saturn: {
    sun: [1, 2, 4, 7, 8, 10, 11],
    moon: [3, 6, 11],
    mars: [3, 5, 6, 10, 11, 12],
    mercury: [6, 8, 9, 10, 11, 12],
    jupiter: [5, 6, 11, 12],
    venus: [6, 11, 12],
    saturn: [3, 5, 6, 11],
    lagna: [1, 3, 4, 6, 10, 11],
  },
  // Lagnashtakavarga（BPHS）。不計入 Sarvashtakavarga。
  lagna: {
    sun: [3, 4, 6, 10, 11, 12],
    moon: [3, 6, 10, 11, 12],
    mars: [1, 3, 6, 10, 11],
    mercury: [1, 2, 4, 6, 8, 10, 11],
    jupiter: [1, 2, 4, 5, 6, 7, 9, 10, 11],
    venus: [1, 2, 3, 4, 5, 8, 9],
    saturn: [1, 3, 4, 6, 10, 11],
    lagna: [3, 6, 10, 11],
  },
};

/** 各對象 BAV 的固定總點數 */
export const BAV_TOTALS: Record<AshtakavargaTarget, number> = {
  sun: 48,
  moon: 49,
  mars: 39,
  mercury: 54,
  jupiter: 56,
  venus: 52,
  saturn: 39,
  lagna: 49,
};

/** Sarvashtakavarga 的固定總點數（七曜，不含上升） */
export const SAV_TOTAL = 337;

/** 八個參照點所在的星座，0 = Mesha 到 11 = Meena */
export type AshtakavargaPositions = Record<AshtakavargaSource, number>;

export interface Bhinnashtakavarga {
  target: AshtakavargaTarget;
  /** 十二星座各得幾點，索引 0 = Mesha */
  points: number[];
  /** 十二星座各由哪些參照點貢獻，順序同 SOURCES */
  contributors: AshtakavargaSource[][];
  total: number;
}

export interface AshtakavargaResult {
  positions: AshtakavargaPositions;
  /** 順序：太陽、月亮、火星、水星、木星、金星、土星、上升 */
  bav: Bhinnashtakavarga[];
  /** 七曜 BAV 的逐星座總和 */
  sav: number[];
  savTotal: number;
}

export function bhinnashtakavarga(target: AshtakavargaTarget, positions: AshtakavargaPositions): Bhinnashtakavarga {
  const contributors: AshtakavargaSource[][] = Array.from({ length: 12 }, () => []);
  for (const source of SOURCES) {
    for (const place of BENEFIC_PLACES[target][source]) {
      contributors[(positions[source] + place - 1) % 12].push(source);
    }
  }
  const points = contributors.map((list) => list.length);
  return { target, points, contributors, total: points.reduce((a, b) => a + b, 0) };
}

export function computeAshtakavarga(positions: AshtakavargaPositions): AshtakavargaResult {
  const bav = SOURCES.map((target) => bhinnashtakavarga(target, positions));
  const sav = Array.from({ length: 12 }, (_, rashi) =>
    bav.reduce((sum, row) => (row.target === "lagna" ? sum : sum + row.points[rashi]), 0),
  );
  return { positions, bav, sav, savTotal: sav.reduce((a, b) => a + b, 0) };
}

/** 從命盤取出八個參照點的星座；沒有上升（出生時間不明）時回傳 null */
export function ashtakavargaPositions(chart: ChartFacts): AshtakavargaPositions | null {
  if (!chart.lagna) return null;
  const rashiOf = (id: GrahaId): number => {
    const graha = chart.grahas.find((g) => g.id === id);
    if (!graha) throw new Error(`命盤缺少 ${id}`);
    return graha.rashi;
  };
  const positions = { lagna: chart.lagna.rashi } as AshtakavargaPositions;
  for (const id of SEVEN) positions[id as Exclude<AshtakavargaSource, "lagna">] = rashiOf(id);
  return positions;
}

/** 命盤的八分點；出生時間不明時回傳 null（上升是八個參照點之一，缺了就算不出來） */
export function ashtakavargaOf(chart: ChartFacts): AshtakavargaResult | null {
  const positions = ashtakavargaPositions(chart);
  return positions ? computeAshtakavarga(positions) : null;
}
