// SPDX-License-Identifier: AGPL-3.0-only
// D150（Nadiamsa）名稱的測試：只用自己造的黃經，測序號的數法與兩套名稱清單。
import { describe, expect, it } from "vitest";
import type { ChartFacts } from "./types";
import {
  DEFAULT_NADIAMSA_NAMING,
  NADIAMSA_COUNT,
  NADIAMSA_NAMES,
  NADIAMSA_NAMINGS,
  isNadiamsaNaming,
  nadiamsaName,
  nadiamsaNumber,
  nadiamsaOf,
  nadiamsaRows,
} from "./nadiamsaNames";
import { vargaMethodsOf } from "./vargaMethods";

/** 星座序號加度數、分 → 黃經 */
const at = (rashi: number, degree: number, minute = 0) => rashi * 30 + degree + minute / 60;

const ARIES = 0, TAURUS = 1, GEMINI = 2, CANCER = 3, LEO = 4, VIRGO = 5, LIBRA = 6, SCORPIO = 7;
const SAGITTARIUS = 8, CAPRICORN = 9, AQUARIUS = 10, PISCES = 11;
const MOVABLE = [ARIES, CANCER, LIBRA, CAPRICORN];
const FIXED = [TAURUS, LEO, SCORPIO, AQUARIUS];
const DUAL = [GEMINI, VIRGO, SAGITTARIUS, PISCES];

const UNEQUAL = "unequal";

describe("名稱體系清單", () => {
  it("第一個是預設，代號不重複，名稱與說明不是空的", () => {
    expect(NADIAMSA_NAMINGS[0].id).toBe(DEFAULT_NADIAMSA_NAMING);
    expect(new Set(NADIAMSA_NAMINGS.map((n) => n.id)).size).toBe(NADIAMSA_NAMINGS.length);
    for (const naming of NADIAMSA_NAMINGS) {
      expect(naming.label.trim()).not.toBe("");
      expect(naming.note.trim()).not.toBe("");
    }
  });

  it("isNadiamsaNaming 只認清單裡的代號", () => {
    expect(isNadiamsaNaming("deva-keralam")).toBe(true);
    expect(isNadiamsaNaming("cg-rajan")).toBe(true);
    expect(isNadiamsaNaming("default")).toBe(false);
    expect(isNadiamsaNaming(undefined)).toBe(false);
  });

  it("每一套都剛好 150 個名稱，沒有空字串", () => {
    for (const naming of NADIAMSA_NAMINGS) {
      const names = NADIAMSA_NAMES[naming.id];
      expect(names).toHaveLength(NADIAMSA_COUNT);
      expect(names.every((name) => name.trim() !== "")).toBe(true);
    }
  });

  it("兩套的頭尾相同：第 1 號 Vasudha、第 150 號 Parameswari", () => {
    for (const naming of NADIAMSA_NAMINGS) {
      expect(nadiamsaName(1, naming.id)).toBe("Vasudha");
      expect(nadiamsaName(NADIAMSA_COUNT, naming.id)).toBe("Parameswari");
    }
  });

  it("D150 的劃分方式清單裡有不等分這個代號", () => {
    expect(vargaMethodsOf(150).map((m) => m.id)).toContain(UNEQUAL);
  });
});

describe("等分（每份 12′）的序號", () => {
  it("啟動星座從頭順數 1 到 150", () => {
    for (const rashi of MOVABLE) {
      expect(nadiamsaNumber(at(rashi, 0, 5))).toBe(1);
      expect(nadiamsaNumber(at(rashi, 0, 17))).toBe(2);
      expect(nadiamsaNumber(at(rashi, 15, 5))).toBe(76);
      expect(nadiamsaNumber(at(rashi, 29, 55))).toBe(150);
    }
  });

  it("固定星座從尾端逆數", () => {
    for (const rashi of FIXED) {
      expect(nadiamsaNumber(at(rashi, 0, 5))).toBe(150);
      expect(nadiamsaNumber(at(rashi, 0, 17))).toBe(149);
      expect(nadiamsaNumber(at(rashi, 15, 5))).toBe(75);
      expect(nadiamsaNumber(at(rashi, 29, 55))).toBe(1);
    }
  });

  it("變動星座從第 76 號數起，數到 150 再接 1 到 75", () => {
    for (const rashi of DUAL) {
      expect(nadiamsaNumber(at(rashi, 0, 5))).toBe(76);
      expect(nadiamsaNumber(at(rashi, 14, 55))).toBe(150);
      expect(nadiamsaNumber(at(rashi, 15, 5))).toBe(1);
      expect(nadiamsaNumber(at(rashi, 29, 55))).toBe(75);
    }
  });

  it("同一個星座裡 150 份各出現一次", () => {
    for (const rashi of [ARIES, TAURUS, GEMINI]) {
      const seen = new Set<number>();
      for (let part = 0; part < NADIAMSA_COUNT; part++) seen.add(nadiamsaNumber(at(rashi, 0, part * 12 + 6)));
      expect(seen.size).toBe(NADIAMSA_COUNT);
      expect(Math.min(...seen)).toBe(1);
      expect(Math.max(...seen)).toBe(NADIAMSA_COUNT);
    }
  });

  it("沒給劃分方式、給預設代號或不認得的代號都當成等分", () => {
    const lon = at(LEO, 7, 40);
    expect(nadiamsaNumber(lon, null)).toBe(nadiamsaNumber(lon));
    expect(nadiamsaNumber(lon, "default")).toBe(nadiamsaNumber(lon));
    expect(nadiamsaNumber(lon, "no-such-method")).toBe(nadiamsaNumber(lon));
  });

  it("原書序言的例子：啟動星座 10°52′ 是第 55 號 Seethala，同度數在固定星座是 Apavargaa", () => {
    expect(nadiamsaOf(at(CANCER, 10, 52))).toEqual({ number: 55, name: "Seethala" });
    expect(nadiamsaOf(at(SCORPIO, 10, 52))).toEqual({ number: 96, name: "Apavargaa" });
  });
});

describe("不等分的序號", () => {
  it("第一段寬 30′：0°20′ 在等分是第 2 份，在不等分還在第 1 段", () => {
    expect(nadiamsaNumber(at(ARIES, 0, 20))).toBe(2);
    expect(nadiamsaNumber(at(ARIES, 0, 20), UNEQUAL)).toBe(1);
  });

  it("數法與等分相同：啟動順數、固定逆數、變動從第 76 號起", () => {
    expect(nadiamsaNumber(at(LIBRA, 0, 20), UNEQUAL)).toBe(1);
    expect(nadiamsaNumber(at(AQUARIUS, 0, 20), UNEQUAL)).toBe(150);
    expect(nadiamsaNumber(at(PISCES, 0, 20), UNEQUAL)).toBe(76);
    expect(nadiamsaNumber(at(CAPRICORN, 29, 50), UNEQUAL)).toBe(150);
    expect(nadiamsaNumber(at(TAURUS, 29, 50), UNEQUAL)).toBe(1);
    expect(nadiamsaNumber(at(VIRGO, 29, 50), UNEQUAL)).toBe(75);
  });

  it("序號一律落在 1 到 150", () => {
    for (let lon = 0.01; lon < 360; lon += 0.37) {
      const number = nadiamsaNumber(lon, UNEQUAL);
      expect(number).toBeGreaterThanOrEqual(1);
      expect(number).toBeLessThanOrEqual(NADIAMSA_COUNT);
    }
  });
});

describe("兩套名稱的差別", () => {
  it("Deva Keralam 的 Sudhakarasama 在 C. G. Rajan 那一套是 Sadaakari、Samaa 兩個", () => {
    expect(nadiamsaName(6, "deva-keralam")).toBe("Sudhakarasama");
    expect(nadiamsaName(7, "deva-keralam")).toBe("Saumya");
    expect(nadiamsaName(6, "cg-rajan")).toBe("Sadaakari");
    expect(nadiamsaName(7, "cg-rajan")).toBe("Samaa");
    expect(nadiamsaName(8, "cg-rajan")).toBe("Saumya");
  });

  it("Deva Keralam 的 Kamadrukkara-Veerini 在 C. G. Rajan 那一套是 Kaamadhuk、Karaveerani 兩個", () => {
    expect(nadiamsaName(48, "deva-keralam")).toBe("Kamadrukkara-Veerini");
    expect(nadiamsaName(49, "cg-rajan")).toBe("Kaamadhuk");
    expect(nadiamsaName(50, "cg-rajan")).toBe("Karaveerani");
  });

  it("C. G. Rajan 的 Raudra、Kaantha 分成兩號，Rakshajalaplava 併成一號", () => {
    expect(nadiamsaName(53, "cg-rajan")).toBe("Raudra");
    expect(nadiamsaName(54, "cg-rajan")).toBe("Kaantha");
    expect(nadiamsaName(93, "cg-rajan")).toBe("Mangala");
    expect(nadiamsaName(114, "cg-rajan")).toBe("Rakshajalaplava");
    expect(nadiamsaName(115, "cg-rajan")).toBe("Vaaruni");
  });

  it("接近尾端時兩套又對齊：第 145 號是 Sathayagna／Sathayaghna", () => {
    expect(nadiamsaName(145, "deva-keralam")).toBe("Sathayagna");
    expect(nadiamsaName(145, "cg-rajan")).toBe("Sathayaghna");
  });
});

describe("nadiamsaName", () => {
  it("沒給名稱體系或給不認得的代號時用預設的那一套", () => {
    expect(nadiamsaName(6)).toBe("Sudhakarasama");
    expect(nadiamsaName(6, null)).toBe("Sudhakarasama");
    expect(nadiamsaName(6, "no-such-naming")).toBe("Sudhakarasama");
  });

  it("序號不在 1 到 150 或不是整數時丟出 RangeError", () => {
    expect(() => nadiamsaName(0)).toThrow(RangeError);
    expect(() => nadiamsaName(151)).toThrow(RangeError);
    expect(() => nadiamsaName(1.5)).toThrow(RangeError);
  });
});

describe("nadiamsaRows", () => {
  const grahas = [
    { id: "sun", longitude: at(ARIES, 0, 5) },
    { id: "moon", longitude: at(TAURUS, 0, 5) },
    { id: "mars", longitude: at(GEMINI, 0, 5) },
  ];

  it("先列上升，再照盤裡的順序列行星", () => {
    const chart = { lagna: { longitude: at(CANCER, 10, 52) }, grahas } as unknown as ChartFacts;
    expect(nadiamsaRows(chart)).toEqual([
      { id: "lagna", number: 55, name: "Seethala" },
      { id: "sun", number: 1, name: "Vasudha" },
      { id: "moon", number: 150, name: "Parameswari" },
      { id: "mars", number: 76, name: "Mahaamaayaa" },
    ]);
  });

  it("沒有上升時只列行星", () => {
    const chart = { lagna: null, grahas } as unknown as ChartFacts;
    expect(nadiamsaRows(chart).map((row) => row.id)).toEqual(["sun", "moon", "mars"]);
  });

  it("劃分方式與名稱體系都照傳進來的設定", () => {
    const chart = { lagna: null, grahas: [{ id: "sun", longitude: at(ARIES, 1, 6) }] } as unknown as ChartFacts;
    // 1°06′：等分是第 6 份；不等分的分界 1°00′ 之前有 0、30′、40′、45′ 四個，所以是第 5 段
    expect(nadiamsaRows(chart, "default", "cg-rajan")).toEqual([{ id: "sun", number: 6, name: "Sadaakari" }]);
    expect(nadiamsaRows(chart, UNEQUAL, "cg-rajan")).toEqual([{ id: "sun", number: 5, name: "Sankari" }]);
  });
});
