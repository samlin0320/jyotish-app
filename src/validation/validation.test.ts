// SPDX-License-Identifier: AGPL-3.0-only
// 案例集與整條比對流程的測試（實際載入星曆）。
// 注意：「自己跟自己比」只能證明流程沒有寫錯，不能證明計算正確。計算是否正確要靠參考軟體的數值。
import { beforeAll, describe, expect, it } from "vitest";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import { isValidTimeZone, parseLocalDateTime, zonedToUtc } from "@/core/time";
import { buildCases, CASE_COUNT } from "./cases";
import { compare, REFERENCE_COLUMNS } from "./compare";
import { parseCsvRecords, toCsv } from "./csv";
import {
  casesTable,
  computeCases,
  oursTable,
  referenceTemplateTable,
  selfReferenceRecords,
  toOursRow,
  type ComputedCase,
} from "./ours";
import { renderReport, renderSummary } from "./report";

const OPTIONS = { toleranceArcsec: 60, dashaToleranceDays: 1, expectedCases: CASE_COUNT };
const cases = buildCases();
let eph: Ephemeris;
let computed: ComputedCase[];

beforeAll(async () => {
  eph = await createSwissEphemeris();
  computed = computeCases(cases, eph);
});

describe("案例集", () => {
  it("剛好 200 張，編號不重複", () => {
    expect(cases).toHaveLength(200);
    expect(new Set(cases.map((c) => c.id)).size).toBe(200);
    expect(cases[0].id).toBe("C001");
    expect(cases[199].id).toBe("C200");
  });

  it("每次產生的內容都相同", () => {
    expect(buildCases()).toEqual(cases);
  });

  it("時區都有效，當地時間都只對應到一個時刻", () => {
    for (const c of cases) {
      expect(isValidTimeZone(c.place.tzId), c.id).toBe(true);
      expect(zonedToUtc(parseLocalDateTime(c.localDateTime), c.place.tzId).status, c.id).toBe("ok");
    }
  });

  it("座標都是整角分，方便在參考軟體輸入相同的值", () => {
    for (const c of cases) {
      expect(Math.abs(c.place.latitude * 60 - Math.round(c.place.latitude * 60)), c.id).toBeLessThan(1e-9);
      expect(Math.abs(c.place.longitude * 60 - Math.round(c.place.longitude * 60)), c.id).toBeLessThan(1e-9);
    }
  });

  it("涵蓋規格要求的範圍：不同年代、緯度、時區、日光節約邊界", () => {
    const years = cases.map((c) => Number(c.localDateTime.slice(0, 4)));
    expect(Math.min(...years)).toBeLessThanOrEqual(1900);
    expect(Math.max(...years)).toBeGreaterThanOrEqual(2040);
    const latitudes = cases.map((c) => c.place.latitude);
    expect(Math.max(...latitudes)).toBeGreaterThan(65);
    expect(Math.min(...latitudes)).toBeLessThan(-50);
    expect(latitudes.filter((x) => x < 0).length).toBeGreaterThanOrEqual(15);
    expect(new Set(cases.map((c) => c.place.tzId)).size).toBeGreaterThanOrEqual(25);
    expect(cases.filter((c) => c.category.includes("邊界")).length).toBeGreaterThanOrEqual(10);
  });

  it("各種時差都有：整點、半小時、45 分鐘、日光節約時間", () => {
    const offsets = new Set(computed.map((c) => c.chart.meta.utcOffsetMinutes));
    expect(offsets.has(480)).toBe(true);
    expect(offsets.has(540)).toBe(true);
    expect(offsets.has(330)).toBe(true);
    expect(offsets.has(345)).toBe(true);
    expect([...offsets].some((o) => o < 0)).toBe(true);
    // 臺北在夏令時間內是 UTC+9，其餘時間是 UTC+8
    const taipei = (local: string) => computed.find((c) => c.case.place.name === "Taipei" && c.case.localDateTime === local)!;
    expect(taipei("1979-07-01T03:00").chart.meta.utcOffsetMinutes).toBe(540);
    expect(taipei("1979-06-30T22:30").chart.meta.utcOffsetMinutes).toBe(480);
    expect(taipei("1979-10-01T06:00").chart.meta.utcOffsetMinutes).toBe(480);
  });
});

describe("輸出的表格", () => {
  it("每張表都是 200 列，欄數一致", () => {
    for (const table of [casesTable(computed), oursTable(computed), referenceTemplateTable(computed)]) {
      expect(table.rows).toHaveLength(200);
      for (const row of table.rows) expect(row).toHaveLength(table.header.length);
    }
  });

  it("空白的參考值表格比對後是「尚未填入」", () => {
    const table = referenceTemplateTable(computed);
    expect(table.header).toEqual([...REFERENCE_COLUMNS]);
    const records = parseCsvRecords(toCsv(table.header, table.rows));
    const result = compare(computed.map((c) => toOursRow(c, "true")), records, OPTIONS);
    expect(result.verdict).toBe("empty");
  });
});

describe("整條流程", () => {
  it("自己跟自己比：全部通過，差異只剩四捨五入到角秒的誤差", () => {
    const ours = computed.map((c) => toOursRow(c, "true"));
    const header = [...REFERENCE_COLUMNS];
    const records = selfReferenceRecords(computed, "true");
    // 經過 CSV 寫出再讀回，跟實際使用時走同一條路
    const roundTripped = parseCsvRecords(toCsv(header, records.map((r) => header.map((h) => r[h] ?? ""))));
    const result = compare(ours, roundTripped, OPTIONS);
    expect(result.verdict).toBe("pass");
    expect(result.casesComplete).toBe(200);
    expect(result.valuesCompared).toBe(2000);
    expect(result.parseErrors).toEqual([]);
    for (const s of result.stats) expect(s.maxAbsArcsec, s.body).toBeLessThanOrEqual(0.51);
    expect(result.hints).toEqual([]);
  });

  it("參考值用平均交點、本程式用真實交點：抓得到，而且提示交點種類", () => {
    const ours = computed.map((c) => toOursRow(c, "true"));
    const result = compare(ours, selfReferenceRecords(computed, "mean"), OPTIONS);
    expect(result.verdict).toBe("fail");
    const rahu = result.stats.find((s) => s.body === "rahu")!;
    expect(rahu.overTolerance).toBeGreaterThan(150);
    expect(result.failures.every((f) => f.body === "rahu" || f.body === "ketu")).toBe(true);
    expect(result.hints.some((h) => h.includes("交點"))).toBe(true);
    // 改用 --node mean 之後就一致了
    const mean = compare(computed.map((c) => toOursRow(c, "mean")), selfReferenceRecords(computed, "mean"), OPTIONS);
    expect(mean.verdict).toBe("pass");
  });

  it("參考值漏算了臺灣的夏令時間（晚一小時）：抓得到，而且換算出約 60 分鐘", () => {
    const dst = cases.filter((c) => c.category === "臺灣夏令時間");
    expect(dst.length).toBeGreaterThanOrEqual(10);
    // 模擬一套不知道臺灣夏令時間的軟體：把同一個當地時間當成 UTC+8，等於實際時刻晚了一小時
    const shifted = computeCases(
      dst.map((c) => {
        const t = new Date(`${c.localDateTime}:00Z`);
        t.setUTCHours(t.getUTCHours() + 1);
        return { ...c, localDateTime: t.toISOString().slice(0, 16) };
      }),
      eph,
    );
    const ours = computed.filter((c) => c.case.category === "臺灣夏令時間").map((c) => toOursRow(c, "true"));
    const result = compare(ours, selfReferenceRecords(shifted, "true"), { ...OPTIONS, expectedCases: dst.length });
    expect(result.verdict).toBe("fail");
    expect(result.timeOffsetEstimates).toHaveLength(dst.length);
    for (const t of result.timeOffsetEstimates) expect(t.minutes, t.id).toBeCloseTo(60, 0);
    expect(result.hints.some((h) => h.includes("日光節約時間"))).toBe(true);
  });

  it("報告與摘要寫得出來，而且說明這不是計算正確的證明", () => {
    const ours = computed.map((c) => toOursRow(c, "true"));
    const result = compare(ours, selfReferenceRecords(computed, "mean"), OPTIONS);
    const report = renderReport(result, {
      referenceFile: "validation/reference.csv",
      referenceEncoding: "UTF-8",
      node: "true",
      engineVersion: "test",
      ephemeris: "test",
      generatedAt: "2026-12-10T00:00:00.000Z",
    });
    expect(report).toContain("**結論：未通過**");
    expect(report).toContain("## 超出容許範圍的黃經");
    expect(report).toContain("這個工具無從判斷");
    expect(report).not.toContain("undefined");
    expect(report).not.toContain("NaN");
    expect(renderSummary(result)).toContain("結論：未通過");
  });
});
