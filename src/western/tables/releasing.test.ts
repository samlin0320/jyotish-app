// SPDX-License-Identifier: AGPL-3.0-only
// 黃道釋放（福點、精神點兩個分頁共用）的單元測試。出生時刻與黃經都是虛構的。
import { describe, expect, it } from "vitest";
import {
  RELEASING_MONTH_DAYS,
  RELEASING_YEAR_DAYS,
  SIGN_MINOR_YEARS,
  activeReleasing,
  releasingSignAt,
  subPeriodsOf,
  zodiacalReleasing,
} from "./releasing";

const DAY = 86_400_000;
/** 虛構的出生時刻：2000-01-01T00:00Z */
const BIRTH = Date.UTC(2000, 0, 1);
/** 虛構的點：雙子座 10° */
const LOT = 70;

describe("小年表", () => {
  it("對宮的星座長度相同（同一顆守護星）", () => {
    expect(SIGN_MINOR_YEARS[0]).toBe(SIGN_MINOR_YEARS[7]); // 牡羊、天蠍 → 火星 15
    expect(SIGN_MINOR_YEARS[1]).toBe(SIGN_MINOR_YEARS[6]); // 金牛、天秤 → 金星 8
    expect(SIGN_MINOR_YEARS[2]).toBe(SIGN_MINOR_YEARS[5]); // 雙子、處女 → 水星 20
    expect(SIGN_MINOR_YEARS[8]).toBe(SIGN_MINOR_YEARS[11]); // 射手、雙魚 → 木星 12
  });

  it("摩羯 27、水瓶 30、巨蟹 25、獅子 19", () => {
    expect(SIGN_MINOR_YEARS[9]).toBe(27);
    expect(SIGN_MINOR_YEARS[10]).toBe(30);
    expect(SIGN_MINOR_YEARS[3]).toBe(25);
    expect(SIGN_MINOR_YEARS[4]).toBe(19);
  });
});

describe("星座順序與解縛", () => {
  it("前十二段依黃道順序從起點走一圈", () => {
    const signs = Array.from({ length: 12 }, (_, i) => releasingSignAt(2, i).sign);
    expect(signs).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1]);
    expect(signs.every((_, i) => releasingSignAt(2, i).loosing === false)).toBe(true);
  });

  it("走滿一圈之後跳到起點的對宮，而且標成解縛", () => {
    expect(releasingSignAt(2, 12)).toEqual({ sign: 8, loosing: true });
    expect(releasingSignAt(2, 13)).toEqual({ sign: 9, loosing: false });
    expect(releasingSignAt(2, 23)).toEqual({ sign: 7, loosing: false });
    // 第二圈走完再跳一次，回到原本的起點
    expect(releasingSignAt(2, 24)).toEqual({ sign: 2, loosing: true });
  });
});

describe("主期", () => {
  const periods = zodiacalReleasing(LOT, BIRTH, BIRTH + 60 * 365 * DAY);

  it("從點所在的星座起算，長度是小年乘上 360 日", () => {
    expect(periods[0].sign).toBe(2);
    expect(periods[0].ruler).toBe("mercury");
    expect(periods[0].startUtc).toBe(BIRTH);
    expect(periods[0].endUtc - periods[0].startUtc).toBe(20 * RELEASING_YEAR_DAYS * DAY);
    expect(periods[1].sign).toBe(3);
    expect(periods[1].startUtc).toBe(periods[0].endUtc);
  });

  it("會排到指定時刻之後才停", () => {
    const last = periods[periods.length - 1];
    expect(last.endUtc).toBeGreaterThanOrEqual(BIRTH + 60 * 365 * DAY);
  });
});

describe("次期", () => {
  const start = BIRTH;
  const end = BIRTH + 20 * RELEASING_YEAR_DAYS * DAY;
  const sub = subPeriodsOf(2, start, end);

  it("由主期的星座起算，以 30 日為一個月", () => {
    expect(sub[0].sign).toBe(2);
    expect(sub[0].endUtc - sub[0].startUtc).toBe(20 * RELEASING_MONTH_DAYS * DAY);
    expect(sub[1].sign).toBe(3);
    expect(sub[1].endUtc - sub[1].startUtc).toBe(25 * RELEASING_MONTH_DAYS * DAY);
  });

  it("第十三段解縛，跳到起點的對宮", () => {
    expect(sub[12].sign).toBe(8);
    expect(sub[12].loosing).toBe(true);
  });

  it("最後一段被主期截斷，整串剛好填滿主期", () => {
    const last = sub[sub.length - 1];
    expect(last.truncated).toBe(true);
    expect(last.endUtc).toBe(end);
    expect(sub[0].startUtc).toBe(start);
    for (let i = 1; i < sub.length; i += 1) expect(sub[i].startUtc).toBe(sub[i - 1].endUtc);
    expect(sub.filter((p) => p.truncated)).toHaveLength(1);
  });

  it("主期短的時候第一段就被截斷", () => {
    const short = subPeriodsOf(2, start, start + 10 * RELEASING_MONTH_DAYS * DAY);
    expect(short).toHaveLength(1);
    expect(short[0].truncated).toBe(true);
    expect(short[0].length).toBe(20);
  });
});

describe("某一刻正在走的主期與次期", () => {
  const periods = zodiacalReleasing(LOT, BIRTH, BIRTH + 60 * 365 * DAY);

  it("出生當下走的是第一段主期與第一段次期", () => {
    const now = activeReleasing(periods, BIRTH);
    expect(now.level1?.sign).toBe(2);
    expect(now.level2?.sign).toBe(2);
  });

  it("主期之內換了次期", () => {
    const at = BIRTH + 21 * RELEASING_MONTH_DAYS * DAY;
    const now = activeReleasing(periods, at);
    expect(now.level1?.sign).toBe(2);
    expect(now.level2?.sign).toBe(3);
  });

  it("出生之前沒有任何一段", () => {
    const before = activeReleasing(periods, BIRTH - DAY);
    expect(before.level1).toBeNull();
    expect(before.level2).toBeNull();
  });
});
