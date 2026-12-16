// SPDX-License-Identifier: AGPL-3.0-only
// Ishta／Kashta 與 Rashmi 的測試：公式的端點，以及以參考站列出的 U、C 為輸入時各欄是否一致。
import { describe, expect, it } from "vitest";
import { ishtaKashta, ishtaKashtaOf } from "./ishtaKashta";
import type { PlanetShadbala, SevenId, ShadbalaResult } from "./shadbala";

describe("ishtaKashta", () => {
  it("U、C 都是 60 時 Ishta 60、Kashta 0，兩種 Rashmi 都是 7", () => {
    const r = ishtaKashta(60, 60);

    expect(r.ishta).toBe(60);
    expect(r.kashta).toBe(0);
    expect([r.uchchaRashmi, r.cheshtaRashmi, r.subhaRashmi, r.asubhaRashmi]).toEqual([7, 7, 7, 1]);
  });

  it("U、C 都是 0 時 Ishta 0、Kashta 60，兩種 Rashmi 都是 1", () => {
    const r = ishtaKashta(0, 0);

    expect(r.ishta).toBe(0);
    expect(r.kashta).toBe(60);
    expect([r.uchchaRashmi, r.cheshtaRashmi, r.subhaRashmi, r.asubhaRashmi]).toEqual([1, 1, 1, 7]);
  });

  it("算術平均法的 Ishta 與 Kashta 相加恆為 60，Subha 與 Asubha Rashmi 相加恆為 8", () => {
    for (const [u, c] of [[12.5, 47], [59, 1], [30, 30]]) {
      const r = ishtaKashta(u, c);

      expect(r.parasaraIshta + r.parasaraKashta).toBeCloseTo(60, 12);
      expect(r.subhaRashmi + r.asubhaRashmi).toBeCloseTo(8, 12);
    }
  });

  it("超出 0 到 60 的輸入先收回範圍內，不會開出負數的平方根", () => {
    const r = ishtaKashta(61, -1);

    expect(r.uchcha).toBe(60);
    expect(r.cheshta).toBe(0);
    expect(Number.isNaN(r.kashta)).toBe(false);
  });

  it("以參考站 2000-03-01 示範盤的 U、C 為輸入，各欄與參考站一致", () => {
    // Arrange：參考站列的 [U, C, Ishta, Kashta, Uchcha Rashmi, Cheshta Rashmi, Subha, Asubha, 算術 Ishta, 算術 Kashta]
    const rows = [
      [42.402604, 23.402604, 31.501291, 25.377527, 5.24026, 3.34026, 4.29026, 3.70974, 32.902604, 27.097396],
      [0.47322, 22.196258, 3.240943, 47.437696, 1.047322, 3.219626, 2.133474, 5.866526, 11.334739, 48.665261],
    ];

    for (const [u, c, ...expected] of rows) {
      // Act
      const r = ishtaKashta(u, c);

      // Assert
      const actual = [r.ishta, r.kashta, r.uchchaRashmi, r.cheshtaRashmi, r.subhaRashmi, r.asubhaRashmi, r.parasaraIshta, r.parasaraKashta];
      actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 5));
    }
  });

  it("以參考站另外兩筆示範盤的 U、C 為輸入，平方根法的結果也一致", () => {
    // 1997-09-17 木星、1990-04-20 金星
    expect(ishtaKashta(4.666845, 47.812115).ishta).toBeCloseTo(14.937595, 5);
    expect(ishtaKashta(4.666845, 47.812115).kashta).toBeCloseTo(25.9691, 5);
    expect(ishtaKashta(47.894835, 27.299504).ishta).toBeCloseTo(36.159442, 5);
    expect(ishtaKashta(47.894835, 27.299504).kashta).toBeCloseTo(19.895851, 5);
  });
});

describe("ishtaKashtaOf", () => {
  it("U 取 Shadbala 的 Uchcha Bala、C 取 Cheshta Bala，七曜各一筆", () => {
    // Arrange：只填會被讀到的欄位
    const ids: SevenId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
    const planets = Object.fromEntries(
      ids.map((id, i) => [id, { id, sthana: { uchcha: 10 + i }, cheshta: 20 + i } as unknown as PlanetShadbala]),
    ) as ShadbalaResult["planets"];

    // Act
    const result = ishtaKashtaOf({ planets });

    // Assert
    expect(Object.keys(result)).toEqual(ids);
    expect(result.mars.uchcha).toBe(12);
    expect(result.mars.cheshta).toBe(22);
    expect(result.mars.ishta).toBeCloseTo(Math.sqrt(12 * 22), 12);
  });
});
