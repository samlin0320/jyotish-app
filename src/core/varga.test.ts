// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { VARGA_NUMBERS, vargaPosition, vargaRashiOf, type VargaNumber } from "./varga";
import { navamsaRashiOf } from "./zodiac";

/** 星座序號加度數 → 黃經 */
const at = (rashi: number, degree: number) => rashi * 30 + degree;

const ARIES = 0, TAURUS = 1, GEMINI = 2, CANCER = 3, LEO = 4, VIRGO = 5, LIBRA = 6, SCORPIO = 7;
const SAGITTARIUS = 8, CAPRICORN = 9, AQUARIUS = 10, PISCES = 11;

describe("vargaPosition", () => {
  it("每個分盤的結果都落在 0 到 11、度數在 0 到 30 之間", () => {
    for (const n of VARGA_NUMBERS) {
      for (let lon = 0; lon < 360; lon += 0.37) {
        const p = vargaPosition(lon, n);
        expect(p.rashi).toBeGreaterThanOrEqual(0);
        expect(p.rashi).toBeLessThanOrEqual(11);
        expect(p.degree).toBeGreaterThanOrEqual(0);
        expect(p.degree).toBeLessThanOrEqual(30);
      }
    }
  });

  it("D1 就是原本的星座與度數", () => {
    const p = vargaPosition(at(VIRGO, 20.8), 1);
    expect(p.rashi).toBe(VIRGO);
    expect(p.degree).toBeCloseTo(20.8, 9);
  });

  it("D9 與既有的 navamsaRashiOf 完全一致", () => {
    for (let lon = 0; lon < 360; lon += 0.11) {
      expect(vargaRashiOf(lon, 9)).toBe(navamsaRashiOf(lon));
    }
  });

  it("D2：奇數星座前半獅子、後半巨蟹；偶數星座相反", () => {
    expect(vargaRashiOf(at(ARIES, 10), 2)).toBe(LEO);
    expect(vargaRashiOf(at(ARIES, 20), 2)).toBe(CANCER);
    expect(vargaRashiOf(at(TAURUS, 10), 2)).toBe(CANCER);
    expect(vargaRashiOf(at(TAURUS, 20), 2)).toBe(LEO);
  });

  it("D3：本座、第五、第九", () => {
    expect(vargaRashiOf(at(GEMINI, 5), 3)).toBe(GEMINI);
    expect(vargaRashiOf(at(GEMINI, 15), 3)).toBe(LIBRA);
    expect(vargaRashiOf(at(GEMINI, 25), 3)).toBe(AQUARIUS);
  });

  it("D4：本座、第四、第七、第十", () => {
    expect(vargaRashiOf(at(LEO, 1), 4)).toBe(LEO);
    expect(vargaRashiOf(at(LEO, 8), 4)).toBe(SCORPIO);
    expect(vargaRashiOf(at(LEO, 16), 4)).toBe(AQUARIUS);
    expect(vargaRashiOf(at(LEO, 29), 4)).toBe(TAURUS);
  });

  it("D7：奇數星座從本座、偶數星座從第七座起", () => {
    expect(vargaRashiOf(at(ARIES, 1), 7)).toBe(ARIES);
    expect(vargaRashiOf(at(ARIES, 29), 7)).toBe(LIBRA);
    expect(vargaRashiOf(at(TAURUS, 1), 7)).toBe(SCORPIO);
    expect(vargaRashiOf(at(TAURUS, 29), 7)).toBe(TAURUS);
  });

  it("D10：奇數星座從本座、偶數星座從第九座起", () => {
    expect(vargaRashiOf(at(ARIES, 4), 10)).toBe(TAURUS);
    expect(vargaRashiOf(at(TAURUS, 1), 10)).toBe(CAPRICORN);
    expect(vargaRashiOf(at(CANCER, 29), 10)).toBe(SAGITTARIUS);
  });

  it("D12：從本座起，每 2°30′ 一分", () => {
    expect(vargaRashiOf(at(SCORPIO, 0.5), 12)).toBe(SCORPIO);
    expect(vargaRashiOf(at(SCORPIO, 3), 12)).toBe(SAGITTARIUS);
    expect(vargaRashiOf(at(SCORPIO, 29.9), 12)).toBe(LIBRA);
  });

  it("D16、D20、D45 依啟動、固定、變動決定起點", () => {
    expect(vargaRashiOf(at(ARIES, 0.1), 16)).toBe(ARIES);
    expect(vargaRashiOf(at(TAURUS, 0.1), 16)).toBe(LEO);
    expect(vargaRashiOf(at(GEMINI, 0.1), 16)).toBe(SAGITTARIUS);
    expect(vargaRashiOf(at(ARIES, 0.1), 20)).toBe(ARIES);
    expect(vargaRashiOf(at(TAURUS, 0.1), 20)).toBe(SAGITTARIUS);
    expect(vargaRashiOf(at(GEMINI, 0.1), 20)).toBe(LEO);
    expect(vargaRashiOf(at(CANCER, 0.1), 45)).toBe(ARIES);
    expect(vargaRashiOf(at(LEO, 0.1), 45)).toBe(LEO);
    expect(vargaRashiOf(at(VIRGO, 0.1), 45)).toBe(SAGITTARIUS);
  });

  it("D24：奇數星座從獅子、偶數星座從巨蟹起", () => {
    expect(vargaRashiOf(at(ARIES, 0.5), 24)).toBe(LEO);
    expect(vargaRashiOf(at(TAURUS, 0.5), 24)).toBe(CANCER);
    expect(vargaRashiOf(at(ARIES, 2), 24)).toBe(VIRGO);
  });

  it("D27：火象從牡羊、土象從巨蟹、風象從天秤、水象從摩羯起", () => {
    expect(vargaRashiOf(at(LEO, 0.5), 27)).toBe(ARIES);
    expect(vargaRashiOf(at(VIRGO, 0.5), 27)).toBe(CANCER);
    expect(vargaRashiOf(at(AQUARIUS, 0.5), 27)).toBe(LIBRA);
    expect(vargaRashiOf(at(PISCES, 0.5), 27)).toBe(CAPRICORN);
  });

  it("D30：奇數與偶數星座的五段不等分", () => {
    expect(vargaRashiOf(at(ARIES, 4.9), 30)).toBe(ARIES);
    expect(vargaRashiOf(at(ARIES, 5), 30)).toBe(AQUARIUS);
    expect(vargaRashiOf(at(ARIES, 17.9), 30)).toBe(SAGITTARIUS);
    expect(vargaRashiOf(at(ARIES, 24), 30)).toBe(GEMINI);
    expect(vargaRashiOf(at(ARIES, 29), 30)).toBe(LIBRA);
    expect(vargaRashiOf(at(TAURUS, 4.9), 30)).toBe(TAURUS);
    expect(vargaRashiOf(at(TAURUS, 11), 30)).toBe(VIRGO);
    expect(vargaRashiOf(at(TAURUS, 19), 30)).toBe(PISCES);
    expect(vargaRashiOf(at(TAURUS, 24), 30)).toBe(CAPRICORN);
    expect(vargaRashiOf(at(TAURUS, 29), 30)).toBe(SCORPIO);
  });

  it("D30 的度數：每 1° 放大成 30°，不照段寬放大", () => {
    // 牡羊 17.25°：落在木星段（射手），度數是 0.25° × 30 = 7.5°
    const p = vargaPosition(at(ARIES, 17.25), 30);
    expect(p.rashi).toBe(SAGITTARIUS);
    expect(p.degree).toBeCloseTo(7.5, 9);
    // 金牛 4.5°：落在金星段（金牛），度數是 0.5° × 30 = 15°
    const q = vargaPosition(at(TAURUS, 4.5), 30);
    expect(q.rashi).toBe(TAURUS);
    expect(q.degree).toBeCloseTo(15, 9);
  });

  it("D40：奇數星座從牡羊、偶數星座從天秤起", () => {
    expect(vargaRashiOf(at(LEO, 0.1), 40)).toBe(ARIES);
    expect(vargaRashiOf(at(VIRGO, 0.1), 40)).toBe(LIBRA);
    expect(vargaRashiOf(at(LEO, 0.8), 40)).toBe(TAURUS);
  });

  it("D60：從本座起，每 30′ 一分", () => {
    expect(vargaRashiOf(at(CANCER, 0.2), 60)).toBe(CANCER);
    expect(vargaRashiOf(at(CANCER, 0.7), 60)).toBe(LEO);
    expect(vargaRashiOf(at(CANCER, 6.2), 60)).toBe(CANCER);
  });

  it("D11：連續排列，牡羊從牡羊、金牛從雙魚、雙子從水瓶起", () => {
    expect(vargaRashiOf(at(ARIES, 0.1), 11)).toBe(ARIES);
    expect(vargaRashiOf(at(TAURUS, 0.1), 11)).toBe(PISCES);
    expect(vargaRashiOf(at(GEMINI, 0.1), 11)).toBe(AQUARIUS);
    for (let lon = 0.01; lon < 360; lon += 0.53) {
      expect(vargaRashiOf(lon, 11)).toBe(Math.floor((lon * 11) / 30) % 12);
    }
  });

  it("D81 是 Navamsa 的 Navamsa", () => {
    for (let lon = 0.01; lon < 360; lon += 0.47) {
      expect(vargaRashiOf(lon, 81)).toBe(Math.floor((lon * 81) / 30) % 12);
    }
  });

  it("D108、D144 是兩層分盤的組合", () => {
    const lon = at(GEMINI, 7.3);
    expect(vargaRashiOf(lon, 108)).toBe(vargaRashiOf(vargaPosition(lon, 9).longitude, 12));
    expect(vargaRashiOf(lon, 144)).toBe(vargaRashiOf(vargaPosition(lon, 12).longitude, 12));
  });

  it("分盤內的度數是該分段走過的比例放大到 30 度", () => {
    // 處女 20°48′ 在 D9：每分 3°20′，第七分從 20° 起，走了 0°48′ → 0.8 / 3.3333 × 30 = 7.2
    const p = vargaPosition(at(VIRGO, 20.8), 9);
    expect(p.degree).toBeCloseTo(7.2, 6);
    expect(p.longitude).toBeCloseTo(p.rashi * 30 + 7.2, 6);
  });

  it("剛好在分界上的度數算進後一分", () => {
    for (const n of [3, 9, 12, 60] as VargaNumber[]) {
      const size = 30 / n;
      expect(vargaPosition(at(ARIES, size), n).degree).toBeLessThan(1e-3);
    }
  });
});
