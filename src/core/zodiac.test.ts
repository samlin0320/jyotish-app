// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { dignityOf, isCombust } from "./chart";
import { RASHI_LORDS, VIMSHOTTARI_ORDER } from "./constants";
import { karanaIndexOf, karanaNameIndex, nityaYogaOf, tithiOf } from "./panchang";
import { houseFrom, nakshatraOf, navamsaRashiOf, nthHouseFrom, rashiOf } from "./zodiac";

describe("月宿", () => {
  it("27 宿的起點與宿主循環", () => {
    expect(nakshatraOf(0)).toMatchObject({ index: 0, pada: 1, lord: "ketu" });
    expect(nakshatraOf(13.34)).toMatchObject({ index: 1, pada: 1, lord: "venus" });
    expect(nakshatraOf(120)).toMatchObject({ index: 9, pada: 1, lord: "ketu" }); // Magha 起於獅子 0°
    expect(nakshatraOf(240)).toMatchObject({ index: 18, pada: 1, lord: "ketu" }); // Mula 起於射手 0°
    expect(nakshatraOf(359.999)).toMatchObject({ index: 26, pada: 4, lord: "mercury" });
    for (let i = 0; i < 27; i++) {
      expect(nakshatraOf(i * (360 / 27) + 0.001).lord).toBe(VIMSHOTTARI_ORDER[i % 9]);
    }
  });

  it("Pada 交界", () => {
    expect(nakshatraOf(3.33).pada).toBe(1);
    expect(nakshatraOf(3.34).pada).toBe(2);
    expect(nakshatraOf(10.01).pada).toBe(4);
  });
});

describe("Navamsa", () => {
  it("與傳統規則一致：活動座從本座、固定座從第 9 座、變動座從第 5 座起算", () => {
    for (let rashi = 0; rashi < 12; rashi++) {
      const start = [0, 8, 4][rashi % 3]; // 活動、固定、變動
      for (let part = 0; part < 9; part++) {
        const longitude = rashi * 30 + part * (30 / 9) + 0.01;
        expect(navamsaRashiOf(longitude)).toBe((rashi + start + part) % 12);
      }
    }
  });

  it("每個 Pada 對應一個 Navamsa，從 Ashwini 第一足的 Mesha 開始循環", () => {
    for (let pada = 0; pada < 108; pada++) {
      expect(navamsaRashiOf(pada * (360 / 108) + 0.001)).toBe(pada % 12);
    }
  });
});

describe("宮位", () => {
  it("整宮制", () => {
    expect(houseFrom(0, 0)).toBe(1);
    expect(houseFrom(3, 2)).toBe(12);
    expect(houseFrom(10, 4)).toBe(7);
    expect(nthHouseFrom(10, 7)).toBe(4);
    expect(rashiOf(-1)).toBe(11);
  });
});

describe("廟旺落陷", () => {
  it("旺位與落陷", () => {
    expect(dignityOf("sun", 0, 10)).toBe("exalted");
    expect(dignityOf("sun", 6, 10)).toBe("debilitated");
    expect(dignityOf("saturn", 6, 20)).toBe("exalted");
    expect(dignityOf("saturn", 0, 20)).toBe("debilitated");
    expect(dignityOf("jupiter", 9, 5)).toBe("debilitated");
  });

  it("同一星座內依度數分段", () => {
    expect(dignityOf("moon", 1, 2)).toBe("exalted");
    expect(dignityOf("moon", 1, 15)).toBe("moolatrikona");
    expect(dignityOf("mercury", 5, 10)).toBe("exalted");
    expect(dignityOf("mercury", 5, 17)).toBe("moolatrikona");
    expect(dignityOf("mercury", 5, 25)).toBe("own");
    expect(dignityOf("sun", 4, 10)).toBe("moolatrikona");
    expect(dignityOf("sun", 4, 25)).toBe("own");
  });

  it("友敵與交點", () => {
    expect(dignityOf("sun", 8, 5)).toBe("friend"); // 木星的星座
    expect(dignityOf("sun", 10, 5)).toBe("enemy"); // 土星的星座
    expect(dignityOf("moon", 0, 5)).toBe("neutral"); // 火星的星座
    expect(dignityOf("rahu", 1, 5)).toBe("none");
    expect(RASHI_LORDS).toHaveLength(12);
  });

  it("燃燒", () => {
    expect(isCombust("mercury", 100, 110, false)).toBe(true);
    expect(isCombust("mercury", 100, 113, true)).toBe(false); // 逆行時容許度 12°
    expect(isCombust("venus", 359, 5, false)).toBe(true); // 跨越 0°
    expect(isCombust("sun", 10, 10, false)).toBe(false);
    expect(isCombust("rahu", 10, 10, false)).toBe(false);
  });
});

describe("Panchang 純函式", () => {
  it("Tithi", () => {
    expect(tithiOf(100, 100.5)).toBe(1);
    expect(tithiOf(100, 279.9)).toBe(15);
    expect(tithiOf(100, 280.1)).toBe(16);
    expect(tithiOf(100, 99.9)).toBe(30);
  });

  it("Karana：60 個半 Tithi 中，1 個 Kimstughna、56 個循環、3 個固定", () => {
    expect(karanaNameIndex(0)).toBe(10);
    expect(karanaNameIndex(1)).toBe(0);
    expect(karanaNameIndex(7)).toBe(6);
    expect(karanaNameIndex(8)).toBe(0);
    expect(karanaNameIndex(56)).toBe(6);
    expect(karanaNameIndex(57)).toBe(7);
    expect(karanaNameIndex(58)).toBe(8);
    expect(karanaNameIndex(59)).toBe(9);
    expect(karanaIndexOf(0, 359.9)).toBe(59);
  });

  it("Nitya Yoga", () => {
    expect(nityaYogaOf(0, 0.1)).toBe(0);
    expect(nityaYogaOf(200, 159.99)).toBe(26);
  });
});
