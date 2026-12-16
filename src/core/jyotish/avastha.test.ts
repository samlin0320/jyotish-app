// SPDX-License-Identifier: AGPL-3.0-only
// Baladi、Jagradadi、Sayanadi 的測試。位置都是手工指定的虛構數字。
import { describe, expect, it } from "vitest";
import { SAYANADI_NAMES, baladiOf, computeSayanadi, jagradadiOf, navamsaPartOf, runningGhati } from "./avastha";

describe("baladiOf", () => {
  it("奇數星座每 6° 依序是 Bala、Kumara、Yuva、Vriddha、Mrita", () => {
    const degrees = [0, 5.99, 6, 12, 18, 24, 29.99];

    const states = degrees.map((degree) => baladiOf(0, degree));

    expect(states).toEqual(["bala", "bala", "kumara", "yuva", "vriddha", "mrita", "mrita"]);
  });

  it("偶數星座順序相反：開頭是 Mrita，結尾是 Bala", () => {
    const degrees = [0, 6, 12, 18, 24];

    const states = degrees.map((degree) => baladiOf(1, degree));

    expect(states).toEqual(["mrita", "vriddha", "yuva", "kumara", "bala"]);
  });
});

describe("jagradadiOf", () => {
  it("在自己的星座是 Jagrat，對主星沒有關係可言", () => {
    const result = jagradadiOf("venus", 6, 12);

    expect(result).toEqual({ state: "jagrat", basis: "own_or_exalted", lord: "venus", relation: null });
  });

  it("在旺位星座是 Jagrat，仍列出對星座主星的關係", () => {
    const result = jagradadiOf("sun", 0, 6);

    expect(result).toEqual({ state: "jagrat", basis: "own_or_exalted", lord: "mars", relation: "friend" });
  });

  it("在落陷星座是 Sushupti，依據是落陷而不是敵友", () => {
    const result = jagradadiOf("jupiter", 9, 19);

    expect(result).toEqual({ state: "sushupti", basis: "debilitated", lord: "saturn", relation: "neutral" });
  });

  it("在敵星的星座是 Sushupti", () => {
    const result = jagradadiOf("sun", 10, 17);

    expect(result).toEqual({ state: "sushupti", basis: "enemy", lord: "saturn", relation: "enemy" });
  });

  it("在友星或中立星的星座是 Swapna", () => {
    const inFriendSign = jagradadiOf("mars", 11, 20);
    const inNeutralSign = jagradadiOf("moon", 8, 21);

    expect(inFriendSign).toMatchObject({ state: "swapna", basis: "friend_or_neutral", relation: "friend" });
    expect(inNeutralSign).toMatchObject({ state: "swapna", basis: "friend_or_neutral", relation: "neutral" });
  });
});

describe("Sayanadi 的中間值", () => {
  it("Ghati 取正在走的那一個：日出當下是第 1 個，滿 24 分鐘進到第 2 個", () => {
    const minutes = [0, 23.9, 24, 609.67];

    const ghatis = minutes.map(runningGhati);

    expect(ghatis).toEqual([1, 1, 2, 26]);
  });

  it("星座內每 3°20′ 一段，共九段", () => {
    const degrees = [0, 3.33, 3.34, 17.2, 29.99];

    const parts = degrees.map(navamsaPartOf);

    expect(parts).toEqual([1, 1, 2, 6, 9]);
  });
});

describe("computeSayanadi", () => {
  it("C × P × A ＋ M ＋ G ＋ L 除以 12 的餘數就是狀態序號", () => {
    // 太陽：第 24 宿、星座內 17.2°（第 6 段）；月亮第 20 宿；日出後 610 分鐘（第 26 個 Ghati）；上升巨蟹
    const input = {
      grahas: [{ id: "sun" as const, degree: 17.2, nakshatraIndex: 23 }],
      moonNakshatraIndex: 19,
      minutesSinceSunrise: 610,
      lagnaRashi: 3,
    };

    const result = computeSayanadi(input);

    expect(result).toMatchObject({ moonNakshatra: 20, ghati: 26, lagna: 4 });
    // 24 × 1 × 6 ＋ 20 ＋ 26 ＋ 4 ＝ 194，194 除以 12 餘 2
    expect(result.rows[0]).toEqual({ id: "sun", nakshatra: 24, grahaNumber: 1, navamsaPart: 6, sum: 194, index: 2 });
    expect(SAYANADI_NAMES[result.rows[0].index - 1]).toBe("Upavesana");
  });

  it("餘數是 0 時當作第 12 種（Nidra）", () => {
    // 土星：第 21 宿、第 1 段：21 × 7 × 1 ＋ 23 ＋ 8 ＋ 2 ＝ 180
    const input = {
      grahas: [{ id: "saturn" as const, degree: 1.4, nakshatraIndex: 20 }],
      moonNakshatraIndex: 22,
      minutesSinceSunrise: 178,
      lagnaRashi: 1,
    };

    const row = computeSayanadi(input).rows[0];

    expect(row.sum).toBe(180);
    expect(row.index).toBe(12);
    expect(SAYANADI_NAMES[row.index - 1]).toBe("Nidra");
  });

  it("行星序號依太陽到 Ketu 排 1 到 9", () => {
    const input = {
      grahas: [
        { id: "rahu" as const, degree: 0, nakshatraIndex: 0 },
        { id: "ketu" as const, degree: 0, nakshatraIndex: 0 },
      ],
      moonNakshatraIndex: 0,
      minutesSinceSunrise: 0,
      lagnaRashi: 0,
    };

    const numbers = computeSayanadi(input).rows.map((row) => row.grahaNumber);

    expect(numbers).toEqual([8, 9]);
  });
});
