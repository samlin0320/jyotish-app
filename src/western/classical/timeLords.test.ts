// SPDX-License-Identifier: AGPL-3.0-only
// 法達與小限的測試：年數加總、次期切分、晝夜順序，以及小限每 12 年回到同一宮。
import { describe, expect, it } from "vitest";
import { SIGN_RULERS } from "@/western/constants";
import {
  FIRDARIA_CYCLE,
  FIRDARIA_DAY_ORDER,
  FIRDARIA_NIGHT_ORDER,
  FIRDARIA_YEAR_DAYS,
  PROFECTION_YEAR_DAYS,
  activeFirdaria,
  firdariaPeriods,
  profectionAt,
  profectionMonths,
  profectionYear,
  profectionYears,
} from "./timeLords";

// 虛構出生時刻
const BIRTH = Date.UTC(1990, 0, 1, 0, 0, 0);
const DAY_MS = 86_400_000;
const firdariaYearMs = FIRDARIA_YEAR_DAYS * DAY_MS;

/** 時間戳是毫秒的大數字，toBeCloseTo 的位數對它沒有意義，改用容許毫秒數比較 */
function expectNear(actual: number, expected: number, toleranceMs = 1) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(toleranceMs);
}
const profectionYearMs = PROFECTION_YEAR_DAYS * DAY_MS;

describe("法達順序", () => {
  it("晝夜兩套順序的年數都剛好 75 年", () => {
    for (const order of [FIRDARIA_DAY_ORDER, FIRDARIA_NIGHT_ORDER]) {
      expect(order).toHaveLength(9);
      expect(order.reduce((sum, s) => sum + s.years, 0)).toBe(75);
    }
  });

  it("日生盤由太陽起算，夜生盤由月亮起算", () => {
    expect(FIRDARIA_DAY_ORDER.map((s) => s.lord)).toEqual([
      "sun",
      "venus",
      "mercury",
      "moon",
      "saturn",
      "jupiter",
      "mars",
      "northNode",
      "southNode",
    ]);
    expect(FIRDARIA_NIGHT_ORDER.map((s) => s.lord)).toEqual([
      "moon",
      "saturn",
      "jupiter",
      "mars",
      "sun",
      "venus",
      "mercury",
      "northNode",
      "southNode",
    ]);
  });

  it("兩套順序是同一個行星循環，只是起點不同", () => {
    const day = FIRDARIA_DAY_ORDER.slice(0, 7).map((s) => s.lord);
    const night = FIRDARIA_NIGHT_ORDER.slice(0, 7).map((s) => s.lord);
    expect(day).toEqual([...FIRDARIA_CYCLE]);
    const at = day.indexOf("moon");
    expect(night).toEqual([...day.slice(at), ...day.slice(0, at)]);
  });

  it("各行星的年數符合傳統：日 10、金 8、水 13、月 9、土 11、木 12、火 7", () => {
    const years = Object.fromEntries(FIRDARIA_DAY_ORDER.map((s) => [s.lord, s.years]));
    expect(years).toEqual({
      sun: 10,
      venus: 8,
      mercury: 13,
      moon: 9,
      saturn: 11,
      jupiter: 12,
      mars: 7,
      northNode: 3,
      southNode: 2,
    });
  });
});

describe("法達期間", () => {
  const periods = firdariaPeriods(BIRTH, true);

  it("第一段從出生時刻開始，整串首尾相連、總長 75 年", () => {
    expect(periods[0].startUtc).toBe(BIRTH);
    for (let i = 1; i < periods.length; i += 1) {
      expect(periods[i].startUtc).toBe(periods[i - 1].endUtc);
    }
    const total = periods[periods.length - 1].endUtc - BIRTH;
    expect(total / firdariaYearMs).toBeCloseTo(75, 9);
  });

  it("行星大期分成七個等長次期，第一個次期的主星就是大期主星", () => {
    const sun = periods[0];
    expect(sun.subPeriods).toHaveLength(7);
    expect(sun.subPeriods[0].subLord).toBe("sun");
    expect(sun.subPeriods.map((s) => s.subLord)).toEqual([
      "sun",
      "venus",
      "mercury",
      "moon",
      "saturn",
      "jupiter",
      "mars",
    ]);
    const length = sun.endUtc - sun.startUtc;
    for (const sub of sun.subPeriods) {
      expectNear(sub.endUtc - sub.startUtc, length / 7);
      expect(sub.years).toBeCloseTo(10 / 7, 9);
    }
    expectNear(sun.subPeriods[6].endUtc, sun.endUtc);
  });

  it("夜生盤的次期也由大期主星起算，依同一個循環往下", () => {
    const night = firdariaPeriods(BIRTH, false);
    expect(night[0].lord).toBe("moon");
    expect(night[0].subPeriods.map((s) => s.subLord)).toEqual([
      "moon",
      "saturn",
      "jupiter",
      "mars",
      "sun",
      "venus",
      "mercury",
    ]);
  });

  it("兩個交點的期間不分次期", () => {
    const nodes = periods.filter((p) => p.lord === "northNode" || p.lord === "southNode");
    expect(nodes).toHaveLength(2);
    for (const node of nodes) expect(node.subPeriods).toEqual([]);
    expect(nodes[0].years).toBe(3);
    expect(nodes[1].years).toBe(2);
  });

  it("查得出某個時刻落在哪一段", () => {
    const atBirth = activeFirdaria(periods, BIRTH);
    expect(atBirth?.period.lord).toBe("sun");
    expect(atBirth?.sub?.subLord).toBe("sun");

    const at11 = activeFirdaria(periods, BIRTH + 11 * firdariaYearMs);
    expect(at11?.period.lord).toBe("venus");
    expect(at11?.sub?.subLord).toBe("venus");

    const at17 = activeFirdaria(periods, BIRTH + 17.9 * firdariaYearMs);
    expect(at17?.period.lord).toBe("venus");
    expect(at17?.sub?.subLord).toBe("sun"); // 金星大期的第七個次期：金、水、月、土、木、火、日

    expect(activeFirdaria(periods, BIRTH - DAY_MS)).toBe(null);
    expect(activeFirdaria(periods, BIRTH + 76 * firdariaYearMs)).toBe(null);
  });
});

describe("小限", () => {
  const ascSign = 7; // 天蠍座上升

  it("出生那一年是第一宮，主星是上升星座的守護星", () => {
    const first = profectionYear(BIRTH, ascSign, 0);
    expect(first.house).toBe(1);
    expect(first.sign).toBe(ascSign);
    expect(first.lord).toBe(SIGN_RULERS[ascSign]);
    expect(first.startUtc).toBe(BIRTH);
  });

  it("每年往前一宮，每 12 年回到同一宮與同一個星座", () => {
    for (const age of [0, 12, 24, 36, 48, 60]) {
      const year = profectionYear(BIRTH, ascSign, age);
      expect(year.house, `${age} 歲`).toBe(1);
      expect(year.sign, `${age} 歲`).toBe(ascSign);
    }
    for (let age = 0; age < 40; age += 1) {
      const year = profectionYear(BIRTH, ascSign, age);
      expect(year.house).toBe((age % 12) + 1);
      expect(year.sign).toBe((ascSign + age) % 12);
      expect(year.lord).toBe(SIGN_RULERS[(ascSign + age) % 12]);
    }
  });

  it("連續年份首尾相連，每段長度為一個平回歸年", () => {
    const years = profectionYears(BIRTH, ascSign, 0, 13);
    expect(years).toHaveLength(13);
    for (let i = 1; i < years.length; i += 1) {
      expectNear(years[i].startUtc, years[i - 1].endUtc);
    }
    expectNear(years[0].endUtc - years[0].startUtc, profectionYearMs);
    expect(years[12].house).toBe(1);
  });

  it("年、月、日三層都查得出來，月由當年的星座起算", () => {
    const at = profectionAt(BIRTH, ascSign, BIRTH + 100);
    expect(at?.year.house).toBe(1);
    expect(at?.month.index).toBe(0);
    expect(at?.month.sign).toBe(ascSign);
    expect(at?.day.index).toBe(0);
    expect(at?.day.sign).toBe(ascSign);

    // 第 3 歲的第 5 個月：年走到第 4 宮，月再往前 4 個星座
    const mid = profectionAt(BIRTH, ascSign, BIRTH + 3 * profectionYearMs + 4.5 * (profectionYearMs / 12));
    expect(mid?.year.house).toBe(4);
    expect(mid?.month.index).toBe(4);
    expect(mid?.month.sign).toBe((ascSign + 3 + 4) % 12);
    expect(mid?.month.house).toBe(8);
  });

  it("一年裡剛好十二個月，星座依序往前推", () => {
    const year = profectionYear(BIRTH, ascSign, 5);
    const months = profectionMonths(year, ascSign);
    expect(months).toHaveLength(12);
    expect(months[0].sign).toBe(year.sign);
    expect(months[11].sign).toBe((year.sign + 11) % 12);
    expect(months[0].startUtc).toBe(year.startUtc);
    expectNear(months[11].endUtc, year.endUtc);
  });

  it("出生之前沒有小限", () => {
    expect(profectionAt(BIRTH, ascSign, BIRTH - 1)).toBe(null);
  });
});
