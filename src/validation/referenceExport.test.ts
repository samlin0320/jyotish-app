// SPDX-License-Identifier: AGPL-3.0-only
// 參考系統匯出檔的讀取與比對。測試用的「參考系統」是本程式自己（或刻意改壞的版本），
// 所以這裡驗證的是流程抓不抓得到差異，不是計算正不正確。
import { beforeAll, describe, expect, it } from "vitest";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import { buildCases } from "./cases";
import { compare } from "./compare";
import { computeCases, type ComputedCase } from "./ours";
import {
  birthUtcMs,
  compareDashaSequence,
  computeForExport,
  EXPORT_FORMAT,
  ianaOffsetMinutes,
  oursRowForExport,
  readReferenceExport,
  referenceRecordForExport,
  toExportChart,
  type ExportChart,
  type ReferenceExport,
} from "./referenceExport";

let eph: Ephemeris;
let computed: ComputedCase[];
let charts: ExportChart[];

function exportOf(list: ExportChart[], node: "true" | "mean" = "true"): ReferenceExport {
  return {
    format: EXPORT_FORMAT,
    version: 1,
    system: "測試",
    exportedAt: "2026-01-01T00:00:00.000Z",
    settings: { zodiac: "sidereal", ayanamsa: "Lahiri", node, ephemeris: "測試", dashaYearDays: 365.25 },
    charts: list,
  };
}

function toChart(item: ComputedCase): ExportChart {
  const [date, time] = item.case.localDateTime.split("T");
  return toExportChart(
    item.case.id,
    {
      date,
      time,
      latitude: item.case.place.latitude,
      longitude: item.case.place.longitude,
      utcOffsetMinutes: item.chart.meta.utcOffsetMinutes,
    },
    item.chart,
  );
}

function runCompare(list: ExportChart[], node: "true" | "mean" = "true") {
  const read = readReferenceExport(JSON.stringify(exportOf(list)));
  const ours = read.charts.map((c) => oursRowForExport(c, computeForExport(c, node, eph)));
  return compare(ours, read.charts.map(referenceRecordForExport), {
    toleranceArcsec: 60,
    dashaToleranceDays: 1,
    expectedCases: list.length,
  });
}

beforeAll(async () => {
  eph = await createSwissEphemeris();
  computed = computeCases(buildCases(), eph);
  charts = computed.map(toChart);
});

describe("讀取匯出檔", () => {
  it("格式正確的檔案：200 張盤都讀得進來", () => {
    const read = readReferenceExport(JSON.stringify(exportOf(charts)));
    expect(read.charts).toHaveLength(200);
    expect(read.skipped).toEqual([]);
  });

  it("誤拿通訊錄匯出檔時，說明這不是計算結果匯出檔", () => {
    const contacts = JSON.stringify({ schemaVersion: "1.0", type: "CONTACTS_DATABASE_ALL", contacts: [] });
    expect(() => readReferenceExport(contacts)).toThrow(/通訊錄匯出檔/);
    expect(() => readReferenceExport("not json")).toThrow(/不是有效的 JSON/);
    expect(() => readReferenceExport(JSON.stringify({ ...exportOf([]), settings: { node: "north" } }))).toThrow(/settings\.node/);
  });

  it("個別的盤有問題時略過並說明原因，其餘照常讀取", () => {
    const broken = structuredClone(charts.slice(0, 6));
    // @ts-expect-error 刻意拿掉必要欄位
    delete broken[1].planets.mars;
    broken[2].ascendant = 400;
    broken[3].input.time = "7:5";
    broken[4].error = "計算失敗";
    broken[5].id = broken[0].id;
    const read = readReferenceExport(JSON.stringify(exportOf(broken)));
    expect(read.charts.map((c) => c.id)).toEqual([charts[0].id]);
    expect(read.skipped.map((s) => s.reason)).toEqual([
      expect.stringContaining("planets.mars"),
      expect.stringContaining("ascendant"),
      expect.stringContaining("input.time"),
      expect.stringContaining("計算失敗"),
      expect.stringContaining("編號重複"),
    ]);
  });

  it("度數寫成文字（例如 \"6°\"）不會被接受", () => {
    const bad = structuredClone(charts[0]);
    // @ts-expect-error 刻意放入文字
    bad.planets.sun.longitude = "6°";
    expect(readReferenceExport(JSON.stringify(exportOf([bad]))).skipped[0].reason).toContain("planets.sun");
  });
});

describe("用匯出檔的輸入重算並比對", () => {
  it("出生時刻依匯出檔記載的時差換算", () => {
    const chart = structuredClone(charts[0]);
    chart.input = { ...chart.input, date: "1990-06-01", time: "06:10", utcOffsetMinutes: 480 };
    expect(new Date(birthUtcMs(chart)).toISOString()).toBe("1990-05-31T22:10:00.000Z");
    chart.input.time = "06:10:30";
    chart.input.utcOffsetMinutes = -330;
    expect(new Date(birthUtcMs(chart)).toISOString()).toBe("1990-06-01T11:40:30.000Z");
  });

  it("參考系統就是本程式時：全部通過，差異趨近於零", () => {
    const result = runCompare(charts);
    expect(result.verdict).toBe("pass");
    expect(result.casesComplete).toBe(200);
    expect(result.dashaCompared).toBe(200);
    for (const s of result.stats) expect(s.maxAbsArcsec, s.body).toBeLessThan(0.05);
    for (const chart of charts.slice(0, 20)) {
      expect(compareDashaSequence(chart, computeForExport(chart, "true", eph), 1)).toEqual([]);
    }
  });

  it("參考系統把度數無條件進位成整數：抓得到", () => {
    const rounded = structuredClone(charts.slice(0, 20));
    for (const chart of rounded) {
      for (const p of Object.values(chart.planets)) p.longitude = Math.ceil(p.longitude) % 360;
    }
    const result = runCompare(rounded);
    expect(result.verdict).toBe("fail");
    expect(result.failures.length).toBeGreaterThan(100);
  });

  it("參考系統用平均交點：只有羅睺、計都不同", () => {
    const mean = computed.slice(0, 30).map((item) => {
      const chart = toChart(item);
      chart.planets.rahu.longitude = item.rahuMean;
      chart.planets.ketu.longitude = (item.rahuMean + 180) % 360;
      return chart;
    });
    const result = runCompare(mean);
    expect(result.failures.every((f) => f.body === "rahu" || f.body === "ketu")).toBe(true);
    expect(result.failures.length).toBeGreaterThan(30);
    expect(runCompare(mean, "mean").failures).toEqual([]);
  });

  it("參考系統的 Dasha 一年以 360 天計：逐段比對會列出來", () => {
    const chart = structuredClone(charts[0]);
    const birth = birthUtcMs(chart);
    for (const period of chart.vimshottari!) {
      const shrink = (iso: string) => new Date(birth + ((Date.parse(iso) - birth) * 360) / 365.25).toISOString();
      period.start = shrink(period.start);
      period.end = shrink(period.end);
    }
    const diffs = compareDashaSequence(chart, computeForExport(chart, "true", eph), 1);
    expect(diffs.length).toBeGreaterThanOrEqual(8);
    expect(diffs[0].problem).toContain("結束日相差");
  });

  it("Dasha 清單從更早的段落開始也對得上", () => {
    const chart = structuredClone(charts[0]);
    const first = chart.vimshottari![0];
    chart.vimshottari!.unshift({ lord: "ketu", start: "1900-01-01T00:00:00Z", end: first.start });
    expect(compareDashaSequence(chart, computeForExport(chart, "true", eph), 1)).toEqual([]);
    expect(referenceRecordForExport(chart).dasha_lord).toBe(first.lord);
  });

  it("主星順序不同時回報並停止往下比", () => {
    const chart = structuredClone(charts[0]);
    chart.vimshottari![1].lord = chart.vimshottari![1].lord === "sun" ? "moon" : "sun";
    const diffs = compareDashaSequence(chart, computeForExport(chart, "true", eph), 1);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]).toMatchObject({ index: 2 });
  });
});

describe("時差判定", () => {
  it("臺灣夏令時間內的時刻，本程式判定為 UTC+9", () => {
    const chart = structuredClone(charts[0]);
    chart.input = { ...chart.input, date: "1955-07-15", time: "09:00" };
    expect(ianaOffsetMinutes(chart, "Asia/Taipei")).toBe(540);
    chart.input.date = "1990-07-15";
    expect(ianaOffsetMinutes(chart, "Asia/Taipei")).toBe(480);
  });
});
