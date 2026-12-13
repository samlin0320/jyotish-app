// SPDX-License-Identifier: AGPL-3.0-only
// 希臘十年的測試。這一套規則是從參考來源的示範盤歸納出來的，三輪的次序與長度都對得上；
// 下面把那三輪的「次序」與「月數」寫成測試當成回歸基準（次序與長度是演算法，不是出生資料）。
// 測試用的出生時刻都是虛構的。
import { describe, expect, it } from "vitest";
import {
  DECENNIAL_MONTHS,
  DECENNIAL_MONTH_DAYS,
  DECENNIAL_YEAR_DAYS,
  MINOR_YEARS,
  activeDecennial,
  decennialAge,
  decennials,
  nextLord,
  orderFrom,
  startingLord,
} from "./decennials";

const DAY_MS = 86_400_000;
/** 虛構的出生時刻 */
const BIRTH = Date.UTC(1988, 4, 17, 3, 40);

describe("小年數", () => {
  it("七顆星的小年數相加等於 129，也就是一輪的月數", () => {
    const total = Object.values(MINOR_YEARS).reduce((a, b) => a + b, 0);
    expect(total).toBe(129);
    expect(total).toBe(DECENNIAL_MONTHS);
  });

  it("一輪 129 個月、每月 30 日，等於 10.75 個 360 日年", () => {
    expect((DECENNIAL_MONTHS * DECENNIAL_MONTH_DAYS) / DECENNIAL_YEAR_DAYS).toBeCloseTo(10.75, 12);
  });
});

describe("迦勒底星序", () => {
  it("晝生盤從太陽起，夜生盤從月亮起", () => {
    expect(startingLord(true)).toBe("sun");
    expect(startingLord(false)).toBe("moon");
  });

  // 參考來源示範盤（晝生）第一輪觀察到的次序就是這一串
  it("從太陽起的次序是 日金水月土木火", () => {
    expect(orderFrom("sun")).toEqual(["sun", "venus", "mercury", "moon", "saturn", "jupiter", "mars"]);
  });

  it("每一輪的主星換成迦勒底星序的下一顆", () => {
    expect(nextLord("sun")).toBe("venus");
    expect(nextLord("venus")).toBe("mercury");
    expect(nextLord("mercury")).toBe("moon");
    expect(nextLord("moon")).toBe("saturn");
    expect(nextLord("mars")).toBe("sun");
  });

  it("任何一顆起算都是七顆不重複", () => {
    for (const lord of ["sun", "moon", "saturn"] as const) {
      expect(new Set(orderFrom(lord)).size).toBe(7);
    }
  });
});

describe("各輪與子期", () => {
  const periods = decennials(BIRTH, true, 40);

  it("第一輪由太陽掌管，子期月數是 19 8 20 25 30 12 15", () => {
    expect(periods[0].lord).toBe("sun");
    expect(periods[0].subPeriods.map((s) => s.months)).toEqual([19, 8, 20, 25, 30, 12, 15]);
  });

  it("第二輪由金星掌管，子期月數是 8 20 25 30 12 15 19", () => {
    expect(periods[1].lord).toBe("venus");
    expect(periods[1].subPeriods.map((s) => s.lord)).toEqual([
      "venus",
      "mercury",
      "moon",
      "saturn",
      "jupiter",
      "mars",
      "sun",
    ]);
    expect(periods[1].subPeriods.map((s) => s.months)).toEqual([8, 20, 25, 30, 12, 15, 19]);
  });

  it("第三輪由水星掌管，子期月數是 20 25 30 12 15 19 8", () => {
    expect(periods[2].lord).toBe("mercury");
    expect(periods[2].subPeriods.map((s) => s.months)).toEqual([20, 25, 30, 12, 15, 19, 8]);
  });

  // 第一段是太陽的 19 個月，19 × 30 = 570 日
  it("第一段結束在出生後整整 570 日", () => {
    expect(periods[0].subPeriods[0].endUtc).toBe(BIRTH + 570 * DAY_MS);
  });

  it("每一輪都是 3870 日，年紀剛好差 10.75", () => {
    for (const period of periods) {
      expect(period.endUtc - period.startUtc).toBe(3870 * DAY_MS);
      expect(period.endAge - period.startAge).toBeCloseTo(10.75, 10);
    }
  });

  it("子期首尾相接，而且填滿整輪", () => {
    for (const period of periods) {
      expect(period.subPeriods[0].startUtc).toBe(period.startUtc);
      expect(period.subPeriods.at(-1)!.endUtc).toBe(period.endUtc);
      for (let i = 1; i < period.subPeriods.length; i += 1) {
        expect(period.subPeriods[i].startUtc).toBe(period.subPeriods[i - 1].endUtc);
      }
    }
  });

  it("各輪首尾相接，第一輪從出生起算", () => {
    expect(periods[0].startUtc).toBe(BIRTH);
    expect(periods[0].startAge).toBe(0);
    for (let i = 1; i < periods.length; i += 1) {
      expect(periods[i].startUtc).toBe(periods[i - 1].endUtc);
    }
  });

  it("夜生盤從月亮起，次序跟著變", () => {
    const night = decennials(BIRTH, false, 15);
    expect(night[0].lord).toBe("moon");
    expect(night[0].subPeriods.map((s) => s.months)).toEqual([25, 30, 12, 15, 19, 8, 20]);
    expect(night[1].lord).toBe("saturn");
  });

  it("不會超出年齡上限", () => {
    for (const maxAge of [5, 30, 90]) {
      const list = decennials(BIRTH, true, maxAge);
      expect(list.at(-1)!.startAge).toBeLessThanOrEqual(maxAge);
    }
  });
});

describe("年紀與查詢", () => {
  it("年紀以 360 日為一年", () => {
    expect(decennialAge(BIRTH, BIRTH + 360 * DAY_MS)).toBeCloseTo(1, 12);
    expect(decennialAge(BIRTH, BIRTH + 3870 * DAY_MS)).toBeCloseTo(10.75, 12);
  });

  it("查得到某一刻所在的輪與子期", () => {
    const periods = decennials(BIRTH, true, 40);
    // 出生後 600 日落在第一輪的第二段（金星，第 570–810 日）
    const active = activeDecennial(periods, BIRTH + 600 * DAY_MS)!;
    expect(active.period.lord).toBe("sun");
    expect(active.subPeriod.lord).toBe("venus");
  });

  it("出生之前查不到", () => {
    expect(activeDecennial(decennials(BIRTH, true, 40), BIRTH - DAY_MS)).toBeNull();
  });
});
