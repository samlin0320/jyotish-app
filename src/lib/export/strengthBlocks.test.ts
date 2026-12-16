// SPDX-License-Identifier: AGPL-3.0-only
// 力量與分盤統計七塊的匯出測試：用參考站的三筆公開示範盤（台北）核對數值，另外檢查區塊組成、缺資料時的說明與隱私。
// 宮位力量的宮主分數與 Ishta／Kashta 的 C 取自本專案的 Shadbala，這裡只核對不經過 Shadbala 的欄位，以及兩邊算法相同的月亮。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import { loadShadbalaSwe, runShadbala, type ShadbalaRun } from "@/core/jyotish/shadbala-astro";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { ChartFacts } from "@/core/types";
import { vargaMethodsOf } from "@/core/vargaMethods";
import type { Profile } from "../storage";
import { buildStrengthBlocks, strengthBlocks, type StrengthExtras } from "./strengthBlocks";
import type { ExportBlock, ExportOptions } from "./types";

const OPTIONS: ExportOptions = { includeBirth: false, now: Date.UTC(2030, 0, 1), dashaSystem: "vimshottari", dashaStart: "moon" };
const IDS = ["varga-deities", "vaiseshikamsa", "bhava-bala", "ishta-kashta", "drishti-strength", "vimsopaka", "amsa-bala"];
const NEEDS_SHADBALA = ["bhava-bala", "ishta-kashta"];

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

const charts = {} as Record<DemoKey, ChartFacts>;
const runs = {} as Record<DemoKey, ShadbalaRun>;
beforeAll(async () => {
  const eph = await createSwissEphemeris();
  const swe = await loadShadbalaSwe();
  for (const key of Object.keys(DEMOS) as DemoKey[]) {
    const { birth } = DEMOS[key];
    charts[key] = computeChart(birth, { ayanamsa: "lahiri", node: "true" }, eph);
    runs[key] = runShadbala(swe, charts[key], { latitude: birth.latitude, longitude: birth.longitude, tzId: birth.tzId })!;
  }
});

const build = (key: DemoKey, options: ExportOptions = OPTIONS, extras: StrengthExtras = { shadbala: runs[key] }): ExportBlock[] =>
  buildStrengthBlocks({ profile: DEMOS[key], chart: charts[key], options }, extras);
const linesOf = (key: DemoKey, id: string): string[] => build(key).find((b) => b.id === id)!.text.split("\n");
/** 以開頭的幾個欄位找出那一列，回傳所有欄位 */
const cellsOf = (lines: string[], ...prefix: (string | number)[]): string[] => lines.find((line) => line.startsWith(`${prefix.join(" | ")} | `))!.split(" | ");
const numberAt = (cells: string[], index: number): number => Number.parseFloat(cells[index]);

describe("strengthBlocks 的組成", () => {
  it("依序回傳七塊，代號與標題固定，每塊第一行是標題", () => {
    const blocks = build("y2000");

    expect(blocks.map((b) => [b.id, b.title])).toEqual([
      ["varga-deities", "分盤主宰名稱"],
      ["vaiseshikamsa", "Vaiseshikamsa"],
      ["bhava-bala", "宮位力量（三項）"],
      ["ishta-kashta", "Ishta／Kashta 與 Rashmi"],
      ["drishti-strength", "行星相位強度"],
      ["vimsopaka", "Vimsopaka Bala 分盤力量"],
      ["amsa-bala", "Amsa Bala／Vaiseshikamsa 分盤計數"],
    ]);
    for (const b of blocks) expect(b.text.split("\n")[0]).toBe(`=== ${b.title} ===`);
  });

  it("沒有 Shadbala 的結果時，用到它的兩塊只寫說明，其餘五塊不受影響", () => {
    const full = build("y2000");

    const bare = build("y2000", OPTIONS, {});

    expect(bare.map((b) => b.id)).toEqual(IDS);
    for (const b of bare) {
      if (NEEDS_SHADBALA.includes(b.id)) {
        expect(b.text.split("\n")).toHaveLength(2);
        expect(b.text).toContain("Shadbala");
      } else {
        expect(b.text).toBe(full.find((x) => x.id === b.id)!.text);
      }
    }
  });

  it("strengthBlocks 從選項裡同名的 shadbala 欄位讀結果", () => {
    const options = { ...OPTIONS, shadbala: runs.y1997 };

    const blocks = strengthBlocks({ profile: DEMOS.y1997, chart: charts.y1997, options });

    expect(blocks.map((b) => b.text)).toEqual(build("y1997").map((b) => b.text));
    expect(strengthBlocks({ profile: DEMOS.y1997, chart: charts.y1997, options: OPTIONS }).find((b) => b.id === "bhava-bala")!.text.split("\n")).toHaveLength(2);
  });

  it("出生時間不明（沒有上升）時不丟例外：主宰名稱不列上升，宮位力量與 Ishta／Kashta 只寫說明", () => {
    const chart: ChartFacts = { ...charts.y2000, lagna: null };

    const blocks = buildStrengthBlocks({ profile: DEMOS.y2000, chart, options: OPTIONS }, { shadbala: null });

    expect(blocks.map((b) => b.id)).toEqual(IDS);
    const deities = blocks[0].text.split("\n");
    expect(deities.some((line) => line.startsWith("上升"))).toBe(false);
    expect(deities.filter((line) => / \| D\d+ \| /.test(line))).toHaveLength(9 * 15);
    for (const id of NEEDS_SHADBALA) expect(blocks.find((b) => b.id === id)!.text).toContain("出生時間不明");
  });

  it("不論有沒有勾「包含出生資料」，內容都不含出生日期、時間、地點與經緯度", () => {
    for (const includeBirth of [false, true]) {
      const all = build("y2000", { ...OPTIONS, includeBirth })
        .map((b) => b.text)
        .join("\n");

      for (const secret of ["2000-03-01", "03-01", "16:30", "台北", "Taipei", "示範盤"]) expect(all).not.toContain(secret);
      // 經緯度：前後不接其他數字的 25.05、121.58
      expect(all).not.toMatch(/(^|[^\d.])25\.05(?!\d)/m);
      expect(all).not.toMatch(/(^|[^\d.])121\.58(?!\d)/m);
    }
  });

  it("產生區塊不會變動傳入的命盤與 Shadbala 結果", () => {
    const chartBefore = structuredClone(charts.y1990);
    const runBefore = structuredClone(runs.y1990);

    build("y1990");

    expect(charts.y1990).toEqual(chartBefore);
    expect(runs.y1990).toEqual(runBefore);
  });
});

describe("分盤主宰名稱", () => {
  it("上升與九曜各十五張分盤，共 150 列", () => {
    const rows = linesOf("y2000", "varga-deities").filter((line) => / \| D\d+ \| /.test(line));

    expect(rows).toHaveLength(150);
    expect(rows.slice(0, 15).map((line) => line.split(" | ")[1])).toEqual(["D2", "D3", "D4", "D7", "D9", "D10", "D12", "D16", "D20", "D24", "D27", "D30", "D40", "D45", "D60"]);
  });

  it("2000-03-01 示範盤的幾列與參考站一致", () => {
    const lines = linesOf("y2000", "varga-deities");

    expect(lines).toContain("上升 (As) | D20 | 20 | Aparaajitaa");
    expect(lines).toContain("太陽 (Su) | D60 | 35 | Yama");
    expect(lines).toContain("月亮 (Mo) | D7 | 6 | Madya");
    expect(lines).toContain("羅睺 (Ra) | D45 | 1 | Brahma");
    expect(lines).toContain("計都 (Ke) | D27 | 9 | Ahi (Sarpa - Rahu)");
  });

  it("換一種分盤排法不影響主宰名稱", () => {
    const alternative = vargaMethodsOf(2)[1];

    const changed = build("y2000", { ...OPTIONS, vargaMethods: { "2": alternative.id } });

    expect(changed[0].text).toBe(build("y2000")[0].text);
  });
});

describe("Vaiseshikamsa 與 Amsa Bala", () => {
  it("2000-03-01 示範盤火星：張數、稱號與成立的分盤和參考站一致", () => {
    const lines = linesOf("y2000", "amsa-bala");

    expect(lines).toContain("Shadvarga（6 張） | 火星 (Ma) | 4/6 | Chaamara | D3、D9、D12、D30");
    expect(lines).toContain("Saptavarga（7 張） | 火星 (Ma) | 5/7 | Chatra | D3、D7、D9、D12、D30");
    expect(lines).toContain("Dasavarga（10 張） | 火星 (Ma) | 5/10 | Simhaasana | D3、D7、D9、D12、D30");
    expect(lines).toContain("Shodasavarga（16 張） | 火星 (Ma) | 6/16 | Kerala | D3、D7、D9、D12、D24、D30");
    expect(lines).toContain("Shadvarga（6 張） | 金星 (Ve) | 0/6 | - | -");
  });

  it("另外兩筆示範盤的 Shodasavarga 幾列也和參考站一致", () => {
    expect(linesOf("y1997", "amsa-bala")).toContain("Shodasavarga（16 張） | 土星 (Sa) | 6/16 | Kerala | D7、D9、D16、D24、D30、D45");
    expect(linesOf("y1997", "amsa-bala")).toContain("Shodasavarga（16 張） | 水星 (Me) | 0/16 | - | -");
    expect(linesOf("y1990", "amsa-bala")).toContain("Shodasavarga（16 張） | 火星 (Ma) | 5/16 | Kanduka | D9、D12、D40、D45、D60");
    expect(linesOf("y1990", "amsa-bala")).toContain("Shodasavarga（16 張） | 太陽 (Su) | 4/16 | Nagapurusha | D1、D2、D3、D4");
  });

  it("Vaiseshikamsa 列出四組的張數，再列十六張分盤 × 七曜的依據", () => {
    const lines = linesOf("y2000", "vaiseshikamsa");

    expect(lines).toContain("Dasavarga（10 張） | 月亮 (Mo) | 4/10 | Gopura");
    expect(lines).toContain("D12 | 水星 (Me) | 處女 | 水星 | 自己的星座、入旺、Moolatrikona | 是");
    expect(lines).toContain("D7 | 月亮 (Mo) | 金牛 | 金星 | 入旺、Moolatrikona | 是");
    expect(lines).toContain("D1 | 太陽 (Su) | 水瓶 | 土星 | - | 否");
    expect(lines.filter((line) => /^D\d+ \| /.test(line))).toHaveLength(112);
  });

  it("兩塊的張數相同", () => {
    const summary = linesOf("y1990", "vaiseshikamsa").filter((line) => /張） \| /.test(line));
    const counts = linesOf("y1990", "amsa-bala").filter((line) => /張） \| /.test(line));

    expect(summary).toHaveLength(28);
    expect(counts.map((line) => line.split(" | ").slice(0, 4).join(" | "))).toEqual(summary);
  });
});

describe("Vimsopaka Bala", () => {
  it("2000-03-01 示範盤：四組合計與參考站一致，百分比在一半時進位", () => {
    const lines = linesOf("y2000", "vimsopaka");

    expect(lines).toContain("太陽 (Su) | 12.8000（64.00%） | 13.4500（67.25%） | 13.5000（67.50%） | 13.8000（69.00%）");
    expect(lines).toContain("火星 (Ma) | 15.3000（76.50%） | 15.7250（78.63%） | 12.7750（63.88%） | 12.0250（60.13%）");
    expect(lines).toContain("土星 (Sa) | 9.0000（45.00%） | 8.3750（41.88%） | 12.0000（60.00%） | 12.2500（61.25%）");
  });

  it("另外兩筆示範盤的合計也和參考站一致", () => {
    expect(linesOf("y1997", "vimsopaka")).toContain("金星 (Ve) | 17.6500（88.25%） | 17.2500（86.25%） | 16.8000（84.00%） | 16.9750（84.88%）");
    expect(linesOf("y1990", "vimsopaka")).toContain("土星 (Sa) | 18.9000（94.50%） | 18.0500（90.25%） | 15.4500（77.25%） | 14.9750（74.88%）");
  });

  it("明細列出星座、星座主星、關係、權重、關係分與得分，四組共 273 列", () => {
    const lines = linesOf("y2000", "vimsopaka");
    const shadvarga = lines.slice(lines.indexOf("【Shadvarga（6 張）明細】"), lines.indexOf("【Saptavarga（7 張）明細】"));

    expect(shadvarga).toContain("太陽 (Su) | D3 | 雙子 | 水星 | Shatru（敵） | 4 | 7 | 1.4");
    expect(shadvarga).toContain("太陽 (Su) | D12 | 獅子 | 太陽 | 自己的星座 | 2 | 20 | 2");
    expect(lines).toContain("土星 (Sa) | D4 | 天秤 | 金星 | Adhimitra（大友） | 0.5 | 18 | 0.45");
    expect(lines.filter((line) => / \| D\d+ \| /.test(line))).toHaveLength((6 + 7 + 10 + 16) * 7);
  });

  it("換一種 D2 排法會改變用到 D2 的分數", () => {
    const alternative = vargaMethodsOf(2)[1];

    const changed = build("y2000", { ...OPTIONS, vargaMethods: { "2": alternative.id } }).find((b) => b.id === "vimsopaka")!;

    expect(changed.text).not.toBe(build("y2000").find((b) => b.id === "vimsopaka")!.text);
  });
});

describe("行星相位強度", () => {
  it("七曜兩兩共 42 列", () => {
    expect(linesOf("y2000", "drishti-strength").filter((line) => line.includes("°"))).toHaveLength(42 + 1);
  });

  it("2000-03-01 示範盤：角距與相位值和參考站相差不到千分之一", () => {
    const lines = linesOf("y2000", "drishti-strength");
    const expected: [string, string, number, number][] = [
      ["太陽 (Su)", "土星 (Sa)", 61.372529, 16.372529],
      ["木星 (Ju)", "月亮 (Mo)", 252.919925, 53.540038],
      ["土星 (Sa)", "金星 (Ve)", 272.576055, 58.711972],
      ["水星 (Me)", "太陽 (Su)", 359.431353, 0],
    ];

    for (const [from, to, angle, strength] of expected) {
      const cells = cellsOf(lines, from, to);

      expect(numberAt(cells, 2)).toBeCloseTo(angle, 3);
      expect(numberAt(cells, 3)).toBeCloseTo(strength, 3);
    }
  });
});

describe("宮位力量", () => {
  const bhavaRow = (key: DemoKey, house: number): string[] => {
    const lines = linesOf(key, "bhava-bala");
    return cellsOf(lines.slice(0, lines.indexOf("【Bhava Drishti Bala 明細】")), house);
  };

  it("2000-03-01 示範盤：中點、宮主、Digbala、Drishti Bala 與參考站一致", () => {
    const digs = [30, 20, 40, 30, 40, 20, 30, 10, 10, 60, 50, 50];
    const drishti = [39.928903, 75.063593, 54.397579, 43.518404, 25.745809, 41.124418, -9.643032, -4.565588, -0.520085, 22.951853, 34.335223, 7.662921];
    const lords = ["月亮", "太陽", "水星", "金星", "火星", "木星", "土星", "土星", "木星", "火星", "金星", "水星"];

    for (let house = 1; house <= 12; house++) {
      const cells = bhavaRow("y2000", house);

      expect(numberAt(cells, 1)).toBeCloseTo((118.975633 + 30 * (house - 1)) % 360, 3);
      expect(cells[3]).toBe(lords[house - 1]);
      expect(cells[5]).toBe(String(digs[house - 1]));
      expect(numberAt(cells, 6)).toBeCloseTo(drishti[house - 1], 2);
    }
  });

  it("Bhavadhipati Bala 是宮主的 Shadbala 總分，合計是三項相加，Rupa 是合計除以 60", () => {
    const cells = bhavaRow("y1997", 1);

    expect(cells[3]).toBe("金星");
    expect(numberAt(cells, 4)).toBeCloseTo(runs.y1997.planets.venus.total, 5);
    expect(numberAt(cells, 7)).toBeCloseTo(numberAt(cells, 4) + numberAt(cells, 5) + numberAt(cells, 6), 4);
    expect(numberAt(cells, 8)).toBeCloseTo(numberAt(cells, 7) / 60, 5);
  });

  it("明細共 84 列；2000-03-01 示範盤第 12 宮土星的相位值超過 60，與參考站一致", () => {
    const lines = linesOf("y2000", "bhava-bala");
    const detail = lines.slice(lines.indexOf("【Bhava Drishti Bala 明細】") + 2);

    expect(detail).toHaveLength(84);
    const saturn = cellsOf(detail, 12, "土星 (Sa)");
    expect(numberAt(saturn, 3)).toBeCloseTo(70.395293, 3);
    expect(saturn.slice(4, 6)).toEqual(["0.25", "凶"]);
    expect(numberAt(saturn, 6)).toBeCloseTo(-17.598823, 3);
    expect(cellsOf(detail, 1, "水星 (Me)").slice(4, 6)).toEqual(["1", "吉"]);
  });

  it("另外兩筆示範盤第 1 宮的 Digbala 與 Drishti Bala 也和參考站一致", () => {
    expect(bhavaRow("y1997", 1)[5]).toBe("60");
    expect(numberAt(bhavaRow("y1997", 1), 6)).toBeCloseTo(38.206851, 2);
    expect(bhavaRow("y1990", 1)[5]).toBe("30");
    expect(numberAt(bhavaRow("y1990", 1), 6)).toBeCloseTo(-12.244921, 2);
  });
});

describe("Ishta／Kashta 與 Rashmi", () => {
  it("七曜各一列，U、C 就是 Shadbala 的 Uchcha Bala 與 Cheshta Bala", () => {
    const lines = linesOf("y1990", "ishta-kashta");
    const mars = cellsOf(lines, "火星 (Ma)");

    expect(lines.filter((line) => /^\S+ \(\w+\) \| /.test(line))).toHaveLength(7);
    expect(numberAt(mars, 1)).toBeCloseTo(runs.y1990.planets.mars.sthana.uchcha, 5);
    expect(numberAt(mars, 2)).toBeCloseTo(runs.y1990.planets.mars.cheshta, 5);
  });

  it("三筆示範盤的 U 與參考站一致", () => {
    // 參考站列的太陽、土星的 U
    const expected: Record<DemoKey, [number, number]> = { y2000: [42.402604, 0.47322], y1997: [13.220645, 8.391497], y1990: [58.650671, 36.189543] };

    for (const key of Object.keys(expected) as DemoKey[]) {
      const lines = linesOf(key, "ishta-kashta");

      expect(numberAt(cellsOf(lines, "太陽 (Su)"), 1)).toBeCloseTo(expected[key][0], 3);
      expect(numberAt(cellsOf(lines, "土星 (Sa)"), 1)).toBeCloseTo(expected[key][1], 3);
    }
  });

  it("2000-03-01 示範盤月亮的整列與參考站一致", () => {
    // 月亮的 C 是 Paksha Bala，兩邊算法相同
    const expected = [16.267888, 18.468049, 17.333094, 42.617836, 2.626789, 2.846805, 2.736797, 5.263203, 17.367968, 42.632032];

    const moon = cellsOf(linesOf("y2000", "ishta-kashta"), "月亮 (Mo)");

    expected.forEach((value, i) => expect(numberAt(moon, i + 1)).toBeCloseTo(value, 3));
  });
});
