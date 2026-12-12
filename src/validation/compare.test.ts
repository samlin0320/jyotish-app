// SPDX-License-Identifier: AGPL-3.0-only
// 比對邏輯的測試。這裡用的是人工編的數字，不需要載入星曆。
import { describe, expect, it } from "vitest";
import { BODIES, compare, signedDiffArcsec, type Body, type CompareOptions, type OursRow } from "./compare";
import { formatDayNumber, formatSignDms } from "./ours";

const BASE: Record<Body, number> = {
  lagna: 60.25,
  sun: 46.45,
  moon: 143.22,
  mars: 336.72,
  mercury: 22.03,
  jupiter: 79.07,
  venus: 8.0,
  saturn: 271.03,
  rahu: 285.53,
  ketu: 105.53,
};

function ours(id: string, shift = 0): OursRow {
  return {
    id,
    utcOffsetMinutes: 480,
    ayanamsa: 23.72,
    longitudes: Object.fromEntries(BODIES.map((b) => [b, (BASE[b] + shift) % 360])) as Record<Body, number>,
    moonSpeed: 13.2,
    sunSpeed: 0.9856,
    moonNakshatra: 10,
    moonPada: 3,
    dashaLord: "venus",
    dashaEndDay: 9337,
  };
}

/** 把本程式的值寫成參考值的格式，可逐項加上偏移（角秒） */
function reference(row: OursRow, offsets: Partial<Record<Body, number>> = {}, extra: Record<string, string> = {}) {
  return {
    id: row.id,
    ...Object.fromEntries(BODIES.map((b) => [b, ((row.longitudes[b] + (offsets[b] ?? 0) / 3600 + 360) % 360).toFixed(7)])),
    moon_nakshatra: String(row.moonNakshatra + 1),
    moon_pada: String(row.moonPada),
    dasha_lord: row.dashaLord,
    dasha_end: formatDayNumber(row.dashaEndDay),
    ...extra,
  };
}

const options = (expectedCases: number): CompareOptions => ({ toleranceArcsec: 60, dashaToleranceDays: 1, expectedCases });
const rows = (n: number) => Array.from({ length: n }, (_, i) => ours(`C${String(i + 1).padStart(3, "0")}`, i * 7.3));

describe("黃經差", () => {
  it("跨過 0 度時取短的那一邊", () => {
    expect(signedDiffArcsec(0.01, 359.99)).toBeCloseTo(72, 6);
    expect(signedDiffArcsec(359.99, 0.01)).toBeCloseTo(-72, 6);
    expect(signedDiffArcsec(10, 10)).toBe(0);
  });
});

describe("結論", () => {
  it("沒有填任何值：尚未開始", () => {
    const all = rows(3);
    const result = compare(all, all.map((r) => ({ id: r.id, sun: "", moon: "" })), options(3));
    expect(result.verdict).toBe("empty");
    expect(result.casesStarted).toBe(0);
  });

  it("全部填完且一致：通過", () => {
    const all = rows(5);
    const result = compare(all, all.map((r) => reference(r)), options(5));
    expect(result.verdict).toBe("pass");
    expect(result.casesComplete).toBe(5);
    expect(result.valuesCompared).toBe(50);
    expect(result.failures).toEqual([]);
  });

  it("只填了一部分：不算通過，即使填的都一致", () => {
    const all = rows(5);
    const result = compare(all, all.slice(0, 2).map((r) => reference(r)), options(5));
    expect(result.verdict).toBe("incomplete");
    expect(result.casesComplete).toBe(2);
  });

  it("計都可以不填，仍算填完", () => {
    const all = rows(2);
    const result = compare(all, all.map((r) => ({ ...reference(r), ketu: "" })), options(2));
    expect(result.verdict).toBe("pass");
  });

  it("少了 Dasha 結束日就不算填完", () => {
    const all = rows(2);
    const result = compare(all, all.map((r) => ({ ...reference(r), dasha_end: "" })), options(2));
    expect(result.verdict).toBe("incomplete");
  });

  it("看不懂的格子讓結論變成未通過，而不是被悄悄略過", () => {
    const all = rows(2);
    const result = compare(all, all.map((r) => ({ ...reference(r), mars: "??" })), options(2));
    expect(result.verdict).toBe("fail");
    expect(result.parseErrors).toHaveLength(2);
    expect(result.parseErrors[0]).toMatchObject({ id: "C001", column: "mars" });
  });
});

describe("容許範圍", () => {
  it("59 角秒通過，61 角秒不通過", () => {
    const all = rows(2);
    const result = compare(all, [reference(all[0], { sun: 59 }), reference(all[1], { sun: -61 })], options(2));
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toMatchObject({ id: "C002", body: "sun" });
    expect(result.failures[0].diffArcsec).toBeCloseTo(-61, 1);
    expect(result.verdict).toBe("fail");
  });

  it("容許範圍可以調整", () => {
    const all = rows(1);
    const result = compare(all, [reference(all[0], { sun: 61 })], { ...options(1), toleranceArcsec: 120 });
    expect(result.verdict).toBe("pass");
  });

  it("差異很小但剛好跨過星座交界：另外列出，不算未通過", () => {
    const row = ours("C001");
    row.longitudes.lagna = 59.999;
    const result = compare([row], [{ ...reference(row), lagna: formatSignDms(60.002) }], options(1));
    expect(result.failures).toEqual([]);
    expect(result.signCrossings).toHaveLength(1);
    expect(result.signCrossings[0]).toMatchObject({ body: "lagna", signDiffers: true });
    expect(result.verdict).toBe("pass");
  });

  it("Dasha 結束日差 1 天通過，差 2 天不通過", () => {
    const all = rows(2);
    const result = compare(
      all,
      [
        reference(all[0], {}, { dasha_end: formatDayNumber(all[0].dashaEndDay + 1) }),
        reference(all[1], {}, { dasha_end: formatDayNumber(all[1].dashaEndDay - 2) }),
      ],
      options(2),
    );
    expect(result.dashaFailures).toEqual([{ id: "C002", diffDays: -2 }]);
  });

  it("月宿、Pada、Dasha 主星不同都會列出", () => {
    const row = ours("C001");
    const result = compare(
      [row],
      [reference(row, {}, { moon_nakshatra: "Magha", moon_pada: "4", dasha_lord: "Ketu" })],
      options(1),
    );
    expect(result.nakshatraMismatches).toEqual([{ id: "C001", ours: 10, reference: 9 }]);
    expect(result.padaMismatches).toEqual([{ id: "C001", ours: 3, reference: 4 }]);
    expect(result.dashaLordMismatches).toEqual([{ id: "C001", ours: "venus", reference: "ketu" }]);
    expect(result.verdict).toBe("fail");
  });
});

describe("輸入檢查", () => {
  it("不認得的編號與重複的編號都會回報", () => {
    const all = rows(2);
    const result = compare(all, [reference(all[0]), reference(all[0], { sun: 500 }), { id: "C999", sun: "1" }], options(2));
    expect(result.unknownIds).toEqual(["C999"]);
    expect(result.duplicateIds).toEqual(["C001"]);
    expect(result.failures).toEqual([]);
  });

  it("UTC 時差不同會列出", () => {
    const row = ours("C001");
    const result = compare([row], [reference(row, {}, { ref_utc_offset: "+09:00" })], options(1));
    expect(result.offsetMismatches).toEqual([{ id: "C001", ours: 480, reference: 540 }]);
  });
});

describe("原因提示", () => {
  it("整體偏向同一邊：提示 ayanamsa", () => {
    const all = rows(4);
    const shift = Object.fromEntries(BODIES.map((b) => [b, 80])) as Record<Body, number>;
    const result = compare(all, all.map((r) => reference(r, shift)), options(4));
    expect(result.hints.some((h) => h.includes("ayanamsa"))).toBe(true);
  });

  it("整體偏移不會被誤認成出生時間不同", () => {
    const all = rows(4);
    const shift = Object.fromEntries(BODIES.map((b) => [b, 80])) as Record<Body, number>;
    const result = compare(all, all.map((r) => reference(r, shift)), options(4));
    expect(result.timeOffsetEstimates).toEqual([]);
    expect(result.hints.some((h) => h.includes("日光節約時間"))).toBe(false);
  });

  it("只有羅睺偏很多：提示交點種類", () => {
    const all = rows(4);
    const result = compare(all, all.map((r) => reference(r, { rahu: 4300, ketu: 4300 })), options(4));
    expect(result.hints.some((h) => h.includes("交點"))).toBe(true);
    expect(result.hints.some((h) => h.includes("ayanamsa"))).toBe(false);
  });

  it("月亮的差異相當於一小時：提示時區或日光節約時間，並換算成分鐘", () => {
    const row = ours("C001");
    const hourOfMoon = (row.moonSpeed / 24) * 3600;
    const result = compare([row], [reference(row, { moon: hourOfMoon, sun: 148, lagna: 54000 })], options(1));
    expect(result.timeOffsetEstimates[0].minutes).toBeCloseTo(60, 0);
    expect(result.hints.some((h) => h.includes("日光節約時間"))).toBe(true);
  });

  it("只有上升超出：提示經緯度與時間", () => {
    const all = rows(3);
    const result = compare(all, all.map((r) => reference(r, { lagna: 200 })), options(3));
    expect(result.hints.some((h) => h.includes("經緯度"))).toBe(true);
  });

  it("月亮一致但 Dasha 日期不同：提示年長度", () => {
    const row = ours("C001");
    const result = compare([row], [reference(row, {}, { dasha_end: formatDayNumber(row.dashaEndDay + 40) })], options(1));
    expect(result.hints.some((h) => h.includes("365.25"))).toBe(true);
  });

  it("完全一致時沒有任何提示", () => {
    const all = rows(4);
    expect(compare(all, all.map((r) => reference(r)), options(4)).hints).toEqual([]);
  });
});
