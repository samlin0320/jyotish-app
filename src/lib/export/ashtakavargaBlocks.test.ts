// SPDX-License-Identifier: AGPL-3.0-only
// Ashtakavarga 延伸四塊的匯出測試：用參考站的三筆公開示範盤（台北）核對數值，另外檢查區塊組成與隱私。
// 月亮那一張 BAV 的點數取決於 ashtakavarga.ts 的貢獻表，這裡的數值核對只取其餘七張。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { ChartFacts } from "@/core/types";
import type { Profile } from "../storage";
import { ashtakavargaDetailBlocks } from "./ashtakavargaBlocks";
import type { ExportBlock, ExportOptions } from "./types";

const OPTIONS: ExportOptions = { includeBirth: false, now: Date.UTC(2030, 0, 1), dashaSystem: "vimshottari", dashaStart: "moon" };

const profileAt = (localDateTime: string): Profile => ({
  id: "fixture",
  label: "示範盤",
  placeName: "台北",
  birth: { localDateTime, timePrecision: "exact", tzId: "Asia/Taipei", latitude: 25.05, longitude: 121.58 },
  createdAt: 0,
  updatedAt: 0,
});

const DEMOS = { y2000: profileAt("2000-03-01T16:30"), y1997: profileAt("1997-09-17T08:30"), y1990: profileAt("1990-04-20T08:30") };
type DemoKey = keyof typeof DEMOS;

let eph: Ephemeris;
const charts = {} as Record<DemoKey, ChartFacts>;
beforeAll(async () => {
  eph = await createSwissEphemeris();
  for (const key of Object.keys(DEMOS) as DemoKey[]) charts[key] = computeChart(DEMOS[key].birth, { ayanamsa: "lahiri", node: "true" }, eph);
});

const build = (key: DemoKey, options: ExportOptions = OPTIONS): ExportBlock[] => ashtakavargaDetailBlocks({ profile: DEMOS[key], chart: charts[key], options });
const linesOf = (key: DemoKey, id: string): string[] => build(key).find((b) => b.id === id)!.text.split("\n");
/** 以某個開頭找出那一列，回傳去掉開頭後的欄位 */
const cellsAfter = (lines: string[], prefix: string): string => lines.find((line) => line.startsWith(`${prefix} | `))!.slice(prefix.length + 3);

describe("ashtakavargaDetailBlocks 的組成", () => {
  it("依序回傳四塊，代號與標題固定，每塊第一行是標題", () => {
    const blocks = build("y2000");

    expect(blocks.map((b) => [b.id, b.title])).toEqual([
      ["prastara", "Prastara 貢獻明細"],
      ["kakshya", "Kakshya 八段"],
      ["av-reduction", "Ashtakavarga 約減與 Pinda"],
      ["pinda-map", "Pinda 對應宿／星座"],
    ]);
    for (const b of blocks) expect(b.text.split("\n")[0]).toBe(`=== ${b.title} ===`);
  });

  it("出生時間不明（沒有上升）時四塊都只寫無法計算，不丟例外", () => {
    const chart: ChartFacts = { ...charts.y2000, lagna: null };

    const blocks = ashtakavargaDetailBlocks({ profile: DEMOS.y2000, chart, options: OPTIONS });

    expect(blocks.map((b) => b.id)).toEqual(["prastara", "kakshya", "av-reduction", "pinda-map"]);
    for (const b of blocks) expect(b.text.split("\n")).toEqual([`=== ${b.title} ===`, "八分點需要上升點，出生時間不明時無法計算。"]);
  });

  it("不論有沒有勾「包含出生資料」，內容都不含出生日期、時間、地點與經緯度", () => {
    for (const includeBirth of [false, true]) {
      const all = build("y2000", { ...OPTIONS, includeBirth })
        .map((b) => b.text)
        .join("\n");

      for (const secret of ["2000-03-01", "03-01", "16:30", "台北", "Taipei", "25.05", "121.58"]) expect(all).not.toContain(secret);
    }
  });

  it("產生區塊不會變動傳入的命盤", () => {
    const before = structuredClone(charts.y1997);

    build("y1997");

    expect(charts.y1997).toEqual(before);
  });
});

describe("Prastara 貢獻明細", () => {
  it("SAV 一列，之後八張表各有欄名、八個來源與 BAV 共十列", () => {
    const lines = linesOf("y2000", "prastara");

    expect(lines.filter((l) => l.startsWith("【"))).toHaveLength(8);
    expect(lines.filter((l) => l.startsWith("貢獻來源 | "))).toHaveLength(8);
    expect(lines.filter((l) => l.startsWith("BAV | "))).toHaveLength(8);
    expect(lines.filter((l) => l.startsWith("上升 (As) | "))).toHaveLength(8);
    expect(lines.filter((l) => l.startsWith("七曜合計 | "))).toHaveLength(1);
  });

  it("2000-03-01 示範盤太陽那一張與參考站逐格一致", () => {
    const lines = linesOf("y2000", "prastara");
    const table = lines.slice(lines.indexOf("【太陽 (Su) 的 Prastara】") + 2, lines.indexOf("【太陽 (Su) 的 Prastara】") + 11);

    expect(table).toEqual([
      "太陽 (Su) | 0 | 1 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 8",
      "月亮 (Mo) | 0 | 1 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 4",
      "火星 (Ma) | 1 | 0 | 1 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 8",
      "水星 (Me) | 1 | 0 | 1 | 1 | 0 | 0 | 1 | 1 | 1 | 1 | 0 | 0 | 7",
      "木星 (Ju) | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 | 4",
      "金星 (Ve) | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 3",
      "土星 (Sa) | 1 | 1 | 0 | 1 | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 0 | 8",
      "上升 (As) | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 6",
      "BAV | 4 | 4 | 4 | 3 | 2 | 5 | 6 | 4 | 7 | 3 | 4 | 2 | 48",
    ]);
  });

  it("另外兩筆示範盤上升那一張的 BAV 與參考站一致", () => {
    const bavRows = (key: DemoKey) => linesOf(key, "prastara").filter((l) => l.startsWith("BAV | "));

    expect(bavRows("y1997")[7]).toBe("BAV | 1 | 5 | 5 | 4 | 6 | 2 | 3 | 4 | 6 | 5 | 4 | 4 | 49");
    expect(bavRows("y1990")[7]).toBe("BAV | 5 | 2 | 5 | 5 | 0 | 4 | 5 | 5 | 3 | 3 | 6 | 6 | 49");
  });
});

describe("Kakshya 八段", () => {
  const summary = (key: DemoKey): string[] =>
    linesOf(key, "kakshya")
      .slice(4)
      .map((line) => {
        const cells = line.split(" | ");
        return [cells[0], cells[1], cells[3], cells[5], cells[6]].join(" | ");
      });

  it("2000-03-01 示範盤八個對象的星座、段、主星與給點都與參考站一致", () => {
    expect(summary("y2000")).toEqual([
      "太陽 (Su) | 水瓶座 | 5 | 金星 (Ve) | 0",
      "月亮 (Mo) | 射手座 | 6 | 水星 (Me) | 1",
      "火星 (Ma) | 雙魚座 | 6 | 水星 (Me) | 0",
      "水星 (Me) | 水瓶座 | 5 | 金星 (Ve) | 1",
      "木星 (Ju) | 牡羊座 | 3 | 火星 (Ma) | 1",
      "金星 (Ve) | 摩羯座 | 6 | 水星 (Me) | 0",
      "土星 (Sa) | 牡羊座 | 5 | 金星 (Ve) | 0",
      "上升 (As) | 巨蟹座 | 8 | 上升 (As) | 0",
    ]);
  });

  it("1997-09-17 示範盤與參考站一致", () => {
    expect(summary("y1997")).toEqual([
      "太陽 (Su) | 處女座 | 1 | 土星 (Sa) | 1",
      "月亮 (Mo) | 雙魚座 | 1 | 土星 (Sa) | 0",
      "火星 (Ma) | 天秤座 | 8 | 上升 (As) | 1",
      "水星 (Me) | 獅子座 | 4 | 太陽 (Su) | 1",
      "木星 (Ju) | 摩羯座 | 6 | 水星 (Me) | 1",
      "金星 (Ve) | 天秤座 | 4 | 太陽 (Su) | 0",
      "土星 (Sa) | 雙魚座 | 7 | 月亮 (Mo) | 0",
      "上升 (As) | 天秤座 | 3 | 火星 (Ma) | 1",
    ]);
  });

  it("1990-04-20 示範盤與參考站一致", () => {
    expect(summary("y1990")).toEqual([
      "太陽 (Su) | 牡羊座 | 2 | 木星 (Ju) | 1",
      "月亮 (Mo) | 摩羯座 | 8 | 上升 (As) | 0",
      "火星 (Ma) | 水瓶座 | 2 | 木星 (Ju) | 0",
      "水星 (Me) | 牡羊座 | 7 | 月亮 (Mo) | 1",
      "木星 (Ju) | 雙子座 | 4 | 太陽 (Su) | 1",
      "金星 (Ve) | 水瓶座 | 6 | 水星 (Me) | 1",
      "土星 (Sa) | 摩羯座 | 1 | 土星 (Sa) | 0",
      "上升 (As) | 金牛座 | 7 | 月亮 (Mo) | 0",
    ]);
  });

  it("每一列寫出度數與該段的範圍", () => {
    const sun = linesOf("y2000", "kakshya")[4].split(" | ");

    expect(sun[2]).toMatch(/^17°1\d′$/);
    expect(sun[4]).toBe("15°00′–18°45′");
  });
});

describe("Ashtakavarga 約減與 Pinda", () => {
  it("每個對象三列（原始、Trikona、Ekadhipatya），再加一張 Pinda 表", () => {
    const lines = linesOf("y2000", "av-reduction");

    expect(lines.filter((l) => l.includes(" | 原始 BAV | "))).toHaveLength(8);
    expect(lines.filter((l) => l.includes(" | Trikona Shodhana 後 | "))).toHaveLength(8);
    expect(lines.filter((l) => l.includes(" | Ekadhipatya Shodhana 後 | "))).toHaveLength(8);
    expect(lines.slice(-9)[0]).toBe("對象 | Rasi Pinda | Graha Pinda | Sodhya Pinda");
  });

  it("2000-03-01 示範盤太陽與上升的三個階段與參考站一致", () => {
    const lines = linesOf("y2000", "av-reduction");

    expect(cellsAfter(lines, "太陽 (Su) | 原始 BAV")).toBe("4 | 4 | 4 | 3 | 2 | 5 | 6 | 4 | 7 | 3 | 4 | 2 | 48");
    expect(cellsAfter(lines, "太陽 (Su) | Trikona Shodhana 後")).toBe("2 | 1 | 0 | 1 | 0 | 2 | 2 | 2 | 5 | 0 | 0 | 0 | 15");
    expect(cellsAfter(lines, "太陽 (Su) | Ekadhipatya Shodhana 後")).toBe("2 | 1 | 0 | 1 | 0 | 2 | 1 | 0 | 5 | 0 | 0 | 0 | 12");
    expect(cellsAfter(lines, "上升 (As) | Trikona Shodhana 後")).toBe("2 | 2 | 0 | 1 | 0 | 1 | 1 | 0 | 2 | 0 | 4 | 0 | 13");
    expect(cellsAfter(lines, "上升 (As) | Ekadhipatya Shodhana 後")).toBe("2 | 1 | 0 | 1 | 0 | 1 | 1 | 0 | 2 | 0 | 4 | 0 | 12");
  });

  it("三筆示範盤月亮以外七個對象的 Pinda 與參考站一致", () => {
    const pindaRows = (key: DemoKey) =>
      linesOf(key, "av-reduction")
        .slice(-8)
        .filter((l) => !l.startsWith("月亮"));

    expect(pindaRows("y2000")).toEqual([
      "太陽 (Su) | 92 | 55 | 147",
      "火星 (Ma) | 86 | 92 | 178",
      "水星 (Me) | 105 | 94 | 199",
      "木星 (Ju) | 72 | 31 | 103",
      "金星 (Ve) | 131 | 61 | 192",
      "土星 (Sa) | 146 | 50 | 196",
      "上升 (As) | 103 | 80 | 183",
    ]);
    expect(pindaRows("y1997")).toEqual([
      "太陽 (Su) | 107 | 70 | 177",
      "火星 (Ma) | 132 | 105 | 237",
      "水星 (Me) | 161 | 135 | 296",
      "木星 (Ju) | 117 | 40 | 157",
      "金星 (Ve) | 135 | 95 | 230",
      "土星 (Sa) | 122 | 80 | 202",
      "上升 (As) | 156 | 55 | 211",
    ]);
    expect(pindaRows("y1990")).toEqual([
      "太陽 (Su) | 115 | 90 | 205",
      "火星 (Ma) | 76 | 40 | 116",
      "水星 (Me) | 127 | 45 | 172",
      "木星 (Ju) | 95 | 50 | 145",
      "金星 (Ve) | 64 | 40 | 104",
      "土星 (Sa) | 77 | 50 | 127",
      "上升 (As) | 84 | 75 | 159",
    ]);
  });
});

describe("Pinda 對應宿／星座", () => {
  it("七曜各十二宮共 84 列，不含上升", () => {
    const rows = linesOf("y2000", "pinda-map").slice(4);

    expect(rows).toHaveLength(84);
    expect(rows.some((l) => l.startsWith("上升"))).toBe(false);
    expect(rows.filter((l) => l.startsWith("土星 (Sa) | "))).toHaveLength(12);
  });

  it("2000-03-01 示範盤太陽與土星的幾列與參考站一致", () => {
    const rows = linesOf("y2000", "pinda-map");

    expect(rows).toContain("太陽 (Su) | 1 | 水瓶座 | 147 | 4 | 588 | 21 Uttara Ashadha（斗宿） | 21、3、12 | 12 雙魚座");
    expect(rows).toContain("太陽 (Su) | 11 | 射手座 | 147 | 7 | 1029 | 3 Krittika（昴宿） | 3、12、21 | 9 射手座");
    expect(rows).toContain("土星 (Sa) | 2 | 金牛座 | 196 | 4 | 784 | 1 Ashwini（婁宿） | 1、10、19 | 4 巨蟹座");
    expect(rows).toContain("土星 (Sa) | 12 | 雙魚座 | 196 | 2 | 392 | 14 Chitra（角宿） | 14、23、5 | 8 天蠍座");
  });

  it("另外兩筆示範盤太陽第一宮與參考站一致", () => {
    expect(linesOf("y1997", "pinda-map")).toContain("太陽 (Su) | 1 | 處女座 | 177 | 5 | 885 | 21 Uttara Ashadha（斗宿） | 21、3、12 | 9 射手座");
    expect(linesOf("y1990", "pinda-map")).toContain("太陽 (Su) | 1 | 牡羊座 | 205 | 4 | 820 | 10 Magha（星宿） | 10、19、1 | 4 巨蟹座");
  });
});
