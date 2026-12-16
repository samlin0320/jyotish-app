// SPDX-License-Identifier: AGPL-3.0-only
// 分盤主宰名稱的測試：各分盤的排列規則，以及參考站三筆示範盤的編號與名稱。
import { describe, expect, it } from "vitest";
import { DEMO_1990, DEMO_1997, DEMO_2000 } from "../testing/strengthDemos";
import { DEITY_VARGAS, deityNames, vargaDeities, vargaDeity, type DeityVarga } from "./vargaDeities";

/** 第 rashi 座（0 = 牡羊）的 degree 度 */
const at = (rashi: number, degree: number): number => rashi * 30 + degree;
const label = (longitude: number, varga: DeityVarga): string => {
  const d = vargaDeity(longitude, varga);
  return `${d.index} ${d.name}`;
};
const labels = (longitude: number): string[] => vargaDeities(longitude).map((d) => `D${d.varga} ${d.index} ${d.name}`);

describe("名稱表", () => {
  it("各分盤名稱表的長度：D2 2、D3 3、D4 4、D7 7、D9 3、D10 10、D12 4、D16 4、D20 20、D24 12、D27 27、D30 5、D40 12、D45 3、D60 60", () => {
    const lengths = DEITY_VARGAS.map((varga) => deityNames(varga, 0).length);

    expect(lengths).toEqual([2, 3, 4, 7, 3, 10, 4, 4, 20, 12, 27, 5, 12, 3, 60]);
  });

  it("只有 D20 的奇數座與偶數座用不同的名稱表", () => {
    for (const varga of DEITY_VARGAS) {
      const same = deityNames(varga, 0) === deityNames(varga, 1);

      expect(same).toBe(varga !== 20);
    }
    expect(deityNames(20, 1)).toHaveLength(20);
  });

  it("整個黃道掃過一遍，編號都在名稱表的範圍內，名稱與編號對得上", () => {
    for (let longitude = 0.05; longitude < 360; longitude += 0.1) {
      for (const d of vargaDeities(longitude)) {
        const names = deityNames(d.varga, Math.floor(longitude / 30));

        expect(d.index).toBeGreaterThanOrEqual(1);
        expect(d.index).toBeLessThanOrEqual(names.length);
        expect(d.name).toBe(names[d.index - 1]);
      }
    }
  });
});

describe("vargaDeity 的排列規則", () => {
  it("D2：奇數座前半 Devas、後半 Pitris；偶數座相反", () => {
    expect([label(at(0, 10), 2), label(at(0, 20), 2)]).toEqual(["1 Devas (Sun)", "2 Pitris (Moon)"]);
    expect([label(at(1, 10), 2), label(at(1, 20), 2)]).toEqual(["2 Pitris (Moon)", "1 Devas (Sun)"]);
  });

  it("D3：啟動座從 Naarada、固定座從 Agastya、變動座從 Durvaasa 起循環", () => {
    expect([5, 15, 25].map((deg) => label(at(0, deg), 3))).toEqual(["1 Naarada", "2 Agastya", "3 Durvaasa"]);
    expect([5, 15, 25].map((deg) => label(at(1, deg), 3))).toEqual(["2 Agastya", "3 Durvaasa", "1 Naarada"]);
    expect([5, 15, 25].map((deg) => label(at(2, deg), 3))).toEqual(["3 Durvaasa", "1 Naarada", "2 Agastya"]);
  });

  it("D9：啟動座從 Deva、固定座從 Manushya、變動座從 Raakshasa 起循環", () => {
    expect([1, 4, 8].map((deg) => label(at(0, deg), 9))).toEqual(["1 Deva", "2 Manushya", "3 Raakshasa"]);
    expect([1, 4, 8].map((deg) => label(at(1, deg), 9))).toEqual(["2 Manushya", "3 Raakshasa", "1 Deva"]);
    expect([1, 4, 8].map((deg) => label(at(2, deg), 9))).toEqual(["3 Raakshasa", "1 Deva", "2 Manushya"]);
  });

  it("D7、D10、D16、D24、D60：奇數座順排、偶數座倒排", () => {
    expect([label(at(0, 1), 7), label(at(1, 1), 7), label(at(1, 29), 7)]).toEqual(["1 Kshaara", "7 Suddha Jala", "1 Kshaara"]);
    expect([label(at(0, 1), 10), label(at(1, 1), 10)]).toEqual(["1 Indra", "10 Ananta"]);
    expect([label(at(0, 1), 16), label(at(1, 1), 16), label(at(0, 8), 16)]).toEqual(["1 Brahma", "4 Surya", "1 Brahma"]);
    expect([label(at(0, 1), 24), label(at(1, 1), 24)]).toEqual(["1 Skanda", "12 Bheema"]);
    expect([label(at(0, 0.1), 60), label(at(1, 0.1), 60)]).toEqual(["1 Ghora", "60 Chandra-rekha"]);
  });

  it("D4、D12、D40、D27：每個星座都從第一個名稱起順排，偶數座也不倒排", () => {
    expect([label(at(1, 1), 4), label(at(1, 29), 4)]).toEqual(["1 Sanaka", "4 Sanaatana"]);
    expect([label(at(1, 1), 12), label(at(1, 11), 12)]).toEqual(["1 Ganesa", "1 Ganesa"]);
    expect([label(at(1, 0.5), 40), label(at(1, 9.1), 40)]).toEqual(["1 Vishnu", "1 Vishnu"]);
    expect([label(at(1, 0.5), 27), label(at(1, 29.5), 27)]).toEqual(["1 Aswini Kumaara", "27 Pooshan"]);
  });

  it("D20：奇數座與偶數座的第一個名稱不同", () => {
    expect([label(at(0, 1), 20), label(at(1, 1), 20)]).toEqual(["1 Kaali", "1 Dayaa"]);
  });

  it("D30：五份不等長，奇數座 5、5、8、7、5 度，偶數座倒過來", () => {
    expect([3, 7, 12, 20, 27].map((deg) => label(at(0, deg), 30))).toEqual(["1 Agni", "2 Vaayu", "3 Indra", "4 Kubera", "5 Varuna"]);
    expect([3, 8, 15, 22, 27].map((deg) => label(at(1, deg), 30))).toEqual(["5 Varuna", "4 Kubera", "3 Indra", "2 Vaayu", "1 Agni"]);
  });

  it("D45：奇數座順排、偶數座倒排，再依啟動、固定、變動座輪替起點", () => {
    expect([0, 4, 8].map((rashi) => label(at(rashi, 0.1), 45))).toEqual(["1 Brahma", "2 Shiva", "3 Vishnu"]);
    expect([3, 1, 5].map((rashi) => label(at(rashi, 0.1), 45))).toEqual(["3 Vishnu", "1 Brahma", "2 Shiva"]);
  });

  it("分界上的度數算進後一份", () => {
    expect(label(at(0, 10), 3)).toBe("2 Agastya");
    expect(label(at(0, 5), 30)).toBe("2 Vaayu");
    expect(label(at(0, 15), 2)).toBe("2 Pitris (Moon)");
  });

  it("超出 0 到 360 的黃經先換回範圍內", () => {
    expect(vargaDeity(365, 3)).toEqual(vargaDeity(5, 3));
    expect(vargaDeity(-355, 60)).toEqual(vargaDeity(5, 60));
  });
});

describe("參考站示範盤", () => {
  it("2000-03-01 示範盤的上升：十五張分盤的編號與名稱和參考站一致", () => {
    expect(labels(DEMO_2000.ascendant)).toEqual([
      "D2 1 Devas (Sun)", "D3 3 Durvaasa", "D4 4 Sanaatana", "D7 1 Kshaara", "D9 3 Raakshasa",
      "D10 1 Indra", "D12 4 Ahi (Sarpa)", "D16 1 Brahma", "D20 20 Aparaajitaa", "D24 1 Skanda",
      "D27 27 Pooshan", "D30 1 Agni", "D40 3 Marichi", "D45 2 Shiva", "D60 3 Deva",
    ]);
  });

  it("1997-09-17 示範盤的月亮（變動、偶數座）和參考站一致", () => {
    expect(labels(DEMO_1997.longitudes.moon)).toEqual([
      "D2 2 Pitris (Moon)", "D3 3 Durvaasa", "D4 1 Sanaka", "D7 7 Suddha Jala", "D9 1 Deva",
      "D10 9 Brahma", "D12 2 Aswini Kumaras", "D16 3 Shiva", "D20 3 Chinna-seershaa", "D24 10 Govinda",
      "D27 4 Brahma", "D30 5 Varuna", "D40 5 Brahma", "D45 3 Vishnu", "D60 53 Nirmala",
    ]);
  });

  it("1990-04-20 示範盤的上升（固定、偶數座；沒有用來歸納規則）和參考站一致", () => {
    expect(labels(DEMO_1990.ascendant)).toEqual([
      "D2 1 Devas (Sun)", "D3 1 Naarada", "D4 4 Sanaatana", "D7 2 Ksheera", "D9 3 Raakshasa",
      "D10 2 Agni", "D12 3 Yama", "D16 3 Shiva", "D20 18 Bhairavi", "D24 4 Viswa-karmaa",
      "D27 24 Varuna", "D30 1 Agni", "D40 11 Kaala", "D45 2 Shiva", "D60 9 Garala",
    ]);
  });

  it("2000-03-01 示範盤的羅睺（啟動、偶數座）的 D45 是 Brahma、D27 是第 9 位", () => {
    expect(label(DEMO_2000.rahu, 45)).toBe("1 Brahma");
    expect(label(DEMO_2000.rahu, 27)).toBe("9 Ahi (Sarpa - Rahu)");
  });
});
