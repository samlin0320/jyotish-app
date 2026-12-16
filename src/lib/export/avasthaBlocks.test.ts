// SPDX-License-Identifier: AGPL-3.0-only
// 「行星狀態與敏感度數」九塊的匯出測試：用參考站的三筆公開示範盤（台北）核對判定結果，
// 另外檢查區塊組成、隱私，以及沒有上升或沒有日出資料時的說明文字。
// 日出定義與參考站相同：日輪中心、不計大氣折射。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import { chartSpecialPoints, chartUpagrahas } from "@/core/jyotish/specialChart";
import { createSpecialAstro } from "@/core/jyotish/specialSunrise";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { ChartFacts } from "@/core/types";
import type { Profile } from "../storage";
import { avasthaBlocks } from "./avasthaBlocks";
import type { ExportBlock, ExportOptions, ExportSpecial } from "./types";

const LATITUDE = 25.05;
const LONGITUDE = 121.58;
const OPTIONS: ExportOptions = { includeBirth: false, now: Date.UTC(2030, 0, 1), dashaSystem: "vimshottari", dashaStart: "moon" };

const profileAt = (localDateTime: string): Profile => ({
  id: "fixture",
  label: "示範盤",
  placeName: "台北",
  birth: { localDateTime, timePrecision: "exact", tzId: "Asia/Taipei", latitude: LATITUDE, longitude: LONGITUDE },
  createdAt: 0,
  updatedAt: 0,
});

const DEMOS = { y2000: profileAt("2000-03-01T16:30"), y1997: profileAt("1997-09-17T08:30"), y1990: profileAt("1990-04-20T08:30") };
type DemoKey = keyof typeof DEMOS;
const DEMO_KEYS = Object.keys(DEMOS) as DemoKey[];

const charts = {} as Record<DemoKey, ChartFacts>;
const specials = {} as Record<DemoKey, ExportSpecial>;
let unknownTimeChart: ChartFacts;
beforeAll(async () => {
  const eph = await createSwissEphemeris();
  const astro = await createSpecialAstro();
  for (const key of DEMO_KEYS) {
    const chart = computeChart(DEMOS[key].birth, { ayanamsa: "lahiri", node: "true" }, eph);
    charts[key] = chart;
    specials[key] = {
      upagrahas: chartUpagrahas(chart, LATITUDE, LONGITUDE, "center", "eightfold", astro),
      points: chartSpecialPoints(chart, LATITUDE, LONGITUDE, "center", astro),
    };
  }
  unknownTimeChart = computeChart({ ...DEMOS.y2000.birth, timePrecision: "unknown" }, { ayanamsa: "lahiri", node: "true" }, eph);
});

const build = (key: DemoKey, options: Partial<ExportOptions> = {}): ExportBlock[] =>
  avasthaBlocks({ profile: DEMOS[key], chart: charts[key], options: { ...OPTIONS, special: specials[key], ...options } });
const linesOf = (blocks: ExportBlock[], id: string): string[] => blocks.find((b) => b.id === id)!.text.split("\n");
/** 表格的資料列：從欄名那一列之後開始，每列拆成欄位 */
const tableOf = (blocks: ExportBlock[], id: string, header: string): string[][] => {
  const lines = linesOf(blocks, id);
  return lines.slice(lines.findIndex((line) => line.startsWith(`${header} | `)) + 1).map((line) => line.split(" | "));
};
const column = (rows: string[][], index: number): string[] => rows.map((cells) => cells[index]);
const perDemo = <T>(pick: (blocks: ExportBlock[]) => T, options: Partial<ExportOptions> = {}): Record<DemoKey, T> =>
  Object.fromEntries(DEMO_KEYS.map((key) => [key, pick(build(key, options))])) as Record<DemoKey, T>;

describe("avasthaBlocks 的組成", () => {
  it("依序回傳九塊，代號與標題固定，每塊第一行是標題", () => {
    const blocks = build("y2000");

    expect(blocks.map((b) => [b.id, b.title])).toEqual([
      ["baladi", "Baladi Avastha 年齡狀態"],
      ["jagradadi", "Jagradadi 醒夢睡狀態"],
      ["sayanadi", "Sayanadi 活動狀態"],
      ["pushkara", "Pushkara／Mrityu Bhaga／Drekkana"],
      ["navamsa-64", "64th Navamsa／22nd Drekkana"],
      ["pachakadi", "Pachakadi 關係"],
      ["mood-avastha", "Mood Avasthas（Lajjitadi）"],
      ["combustion-war", "燃燒與行星戰爭"],
      ["marana-karaka", "Marana Karaka Sthana"],
    ]);
    for (const b of blocks) expect(b.text.split("\n")[0]).toBe(`=== ${b.title} ===`);
  });

  it("不變動傳入的命盤", () => {
    const before = JSON.stringify(charts.y1997);

    build("y1997");

    expect(JSON.stringify(charts.y1997)).toBe(before);
  });
});

describe("與參考站三筆示範盤一致的判定", () => {
  it("Baladi：七曜的年齡狀態", () => {
    const states = perDemo((blocks) => column(tableOf(blocks, "baladi", "星體"), 3).map((cell) => cell.split("（")[0]));

    expect(states.y2000).toEqual(["Yuva", "Vriddha", "Kumara", "Yuva", "Kumara", "Kumara", "Vriddha"]);
    expect(states.y1997).toEqual(["Mrita", "Mrita", "Mrita", "Yuva", "Kumara", "Kumara", "Bala"]);
    expect(states.y1990).toEqual(["Bala", "Bala", "Bala", "Vriddha", "Kumara", "Vriddha", "Mrita"]);
  });

  it("Jagradadi：七曜的醒夢睡狀態", () => {
    const states = perDemo((blocks) => column(tableOf(blocks, "jagradadi", "星體"), 4).map((cell) => cell.split("（")[0]));

    expect(states.y2000).toEqual(["Sushupti", "Swapna", "Swapna", "Swapna", "Swapna", "Swapna", "Sushupti"]);
    expect(states.y1997).toEqual(["Swapna", "Swapna", "Swapna", "Swapna", "Sushupti", "Jagrat", "Swapna"]);
    expect(states.y1990).toEqual(["Jagrat", "Swapna", "Swapna", "Swapna", "Sushupti", "Swapna", "Jagrat"]);
  });

  it("Jagradadi：落陷與敵星星座的依據分開標示", () => {
    const rows = tableOf(build("y2000"), "jagradadi", "星體");

    expect(rows[0].slice(1)).toEqual(["水瓶座", "土星", "敵", "Sushupti（睡）", "敵星的星座"]);
    expect(rows[6].slice(1)).toEqual(["牡羊座", "火星", "敵", "Sushupti（睡）", "落陷"]);
  });

  it("Sayanadi：M、G、L 與九曜的合計、序號", () => {
    const facts = perDemo((blocks) => {
      const rows = tableOf(blocks, "sayanadi", "星體");
      return { shared: linesOf(blocks, "sayanadi")[3], sums: column(rows, 4).map(Number), indexes: column(rows, 5).map(Number) };
    }, { includeBirth: true });

    expect(facts.y2000.shared).toBe("這張盤：M＝20　G＝26　L＝4");
    expect(facts.y2000.sums).toEqual([194, 330, 617, 626, 65, 974, 134, 242, 617]);
    expect(facts.y2000.indexes).toEqual([2, 6, 5, 2, 5, 2, 2, 2, 5]);
    expect(facts.y1997.shared).toBe("這張盤：M＝26　G＝7　L＝7");
    expect(facts.y1997.indexes).toEqual([4, 12, 4, 8, 4, 4, 4, 12, 4]);
    expect(facts.y1990.shared).toBe("這張盤：M＝23　G＝8　L＝2");
    expect(facts.y1990.indexes).toEqual([11, 5, 3, 5, 9, 3, 12, 9, 3]);
  });

  it("Sayanadi：序號對應的狀態名稱", () => {
    const names = column(tableOf(build("y1990"), "sayanadi", "星體"), 5);

    expect(names).toEqual(["Kautuka", "Gamana", "Netrapani", "Gamana", "Bhojana", "Netrapani", "Nidra", "Bhojana", "Netrapani"]);
  });

  it("Pushkara Navamsa：落在其上的星體", () => {
    const inPushkara = perDemo((blocks) =>
      tableOf(blocks, "pushkara", "星體")
        .filter((cells) => cells[2] === "是")
        .map((cells) => cells[0]),
    );

    expect(inPushkara.y2000).toEqual(["太陽 (Su)", "月亮 (Mo)", "水星 (Me)", "羅睺 (Ra)", "計都 (Ke)"]);
    expect(inPushkara.y1997).toEqual(["計都 (Ke)"]);
    expect(inPushkara.y1990).toEqual(["水星 (Me)"]);
  });

  it("Pushkara Bhaga 與 Mrityu Bhaga：三筆都沒有星體落在其上，中心的黃經與參考站相同", () => {
    const rows = perDemo((blocks) => tableOf(blocks, "pushkara", "星體"));
    const centers = (key: DemoKey, index: number): number[] => column(rows[key], index).map((cell) => Number(cell.split("／")[0]));

    for (const key of DEMO_KEYS) {
      expect(rows[key]).toHaveLength(11);
      expect(column(rows[key], 3).every((cell) => cell === "否")).toBe(true);
      expect(column(rows[key], 5).every((cell) => cell === "否")).toBe(true);
    }
    expect(centers("y2000", 4)).toEqual([96.5, 323.5, 260.5, 336.5, 323.5, 20.5, 283.5, 20.5, 96.5, 283.5, 43.5]);
    expect(centers("y2000", 6)).toEqual([112.5, 303.5, 258.5, 336.5, 307.5, 19.5, 282.5, 10.5, 101.5, 282.5, 54.5]);
    expect(centers("y1997", 6)).toEqual([184.5, 174.5, 340.5, 194.5, 128.5, 281.5, 184.5, 345.5, 144.5, 313.5, 228.5]);
    expect(centers("y1990", 6)).toEqual([39.5, 20.5, 290.5, 311.5, 15.5, 72.5, 329.5, 284.5, 290.5, 100.5, 54.5]);
  });

  it("Maandi 的黃經與參考站相差不到 1 角分", () => {
    const longitudes = perDemo((blocks) => Number(tableOf(blocks, "pushkara", "星體").find((cells) => cells[0] === "Maandi")![1]));
    const arcMinute = 1 / 60;

    expect(Math.abs(longitudes.y2000 - 50.211525)).toBeLessThan(arcMinute);
    expect(Math.abs(longitudes.y1997 - 221.04016)).toBeLessThan(arcMinute);
    expect(Math.abs(longitudes.y1990 - 46.771286)).toBeLessThan(arcMinute);
  });

  it("Drekkana：第幾個與類別", () => {
    const cells = perDemo((blocks) => tableOf(blocks, "pushkara", "星體").map((row) => `${row[7]} ${row[8]}`));

    expect(cells.y2000).toEqual([
      "第 3 Sarpa",
      "第 2 Agni",
      "第 3 Ayudha",
      "第 3 Sarpa",
      "第 2 Agni",
      "第 1 Ayudha、Kroora",
      "第 3 Ayudha",
      "第 2 Mriga、Subha",
      "第 1 Chatushpada",
      "第 1 Nigala、Kroora、Chatushpada",
      "第 3 無",
    ]);
    expect(cells.y1997.slice(3, 9)).toEqual(["第 3 Ayudha、Chatushpada", "第 2 Ayudha", "第 2 無", "第 2 Pakshi", "第 3 Sarpa", "第 3 Ayudha、Kroora"]);
    expect(cells.y1990.slice(8)).toEqual(["第 2 無", "第 2 Sarpa", "第 2 Mriga"]);
  });

  it("第 22 Drekkana 與第 64 Navamsa：上升與九曜的星座序號", () => {
    const signs = perDemo((blocks) => {
      const rows = tableOf(blocks, "navamsa-64", "星體");
      const numberOf = (cell: string): number => Number(cell.split(" ")[0]);
      return { drekkana: column(rows, 2).map(numberOf), navamsa: column(rows, 5).map(numberOf) };
    });

    expect(signs.y2000.drekkana).toEqual([7, 10, 12, 3, 10, 8, 1, 12, 11, 5]);
    expect(signs.y2000.navamsa).toEqual([3, 3, 10, 1, 3, 6, 7, 9, 9, 3]);
    expect(signs.y1997.drekkana).toEqual([2, 1, 7, 10, 4, 9, 6, 3, 8, 2]);
    expect(signs.y1997.navamsa).toEqual([12, 1, 8, 6, 7, 6, 1, 2, 11, 5]);
    expect(signs.y1990.drekkana).toEqual([5, 8, 1, 6, 4, 2, 2, 5, 9, 3]);
    expect(signs.y1990.navamsa).toEqual([8, 5, 8, 11, 10, 1, 4, 1, 6, 12]);
  });

  it("第 22 Drekkana 與第 64 Navamsa：主星是七曜的傳統主星", () => {
    const rows = tableOf(build("y2000"), "navamsa-64", "星體");

    expect(rows[0]).toEqual(["上升 (As)", "12 雙魚座", "7 天秤座", "金星", "12 雙魚座", "3 雙子座", "水星"]);
    expect(column(rows, 3)).toEqual(["金星", "土星", "木星", "水星", "土星", "火星", "火星", "木星", "土星", "太陽"]);
  });

  it("Pachakadi：28 列裡成立的關係", () => {
    const holding = perDemo((blocks) => {
      const rows = tableOf(blocks, "pachakadi", "星體");
      return { count: rows.length, holds: rows.filter((cells) => cells[6] === "是").map((cells) => `${cells[0]} ${cells[1]}`) };
    });

    expect(holding.y2000).toEqual({ count: 28, holds: ["月亮 Vedhaka", "火星 Vedhaka"] });
    expect(holding.y1997).toEqual({ count: 28, holds: ["火星 Bodhaka", "水星 Vedhaka"] });
    expect(holding.y1990).toEqual({ count: 28, holds: ["太陽 Vedhaka", "金星 Karaka", "土星 Karaka"] });
  });

  it("Pachakadi：規定位置、該位置的星座與實際位置", () => {
    const rows = tableOf(build("y1997"), "pachakadi", "星體");

    expect(rows[0]).toEqual(["太陽", "Pachaka", "土星", "第 6", "11 水瓶座", "第 7", "否"]);
    expect(rows[22]).toEqual(["金星", "Karaka", "土星", "第 12", "6 處女座", "第 6", "否"]);
  });

  it("Mood Avastha：七曜各自成立的狀態與成因星", () => {
    const moods = perDemo((blocks) => column(tableOf(blocks, "mood-avastha", "星體"), 1));

    expect(moods.y2000).toEqual([
      "Duhkhita（土星）；Khala（土星）；Kshudhita（土星）",
      "Deena（木星）；Mudita（木星）",
      "Saanta（木星）；Mudita（木星）",
      "Deena（土星）；Khala（土星）；Kopita（太陽）；Kshobhita（太陽）",
      "Saanta（火星）；Khala（火星）；Kshudhita（土星）；Mudita（火星）",
      "Saanta（土星）；Khala（土星）；Mudita（土星）",
      "Duhkhita（火星）；Khala（火星）；Kshudhita（火星）；Mudita（木星）",
    ]);
    expect(moods.y1997).toEqual([
      "Deena（水星）；Kshudhita（土星）；Mudita（木星）",
      "Deena（木星）；Kshudhita（土星）；Trishita（太陽）",
      "Deena（金星）；Mudita（金星）",
      "Saanta（太陽）；Khala（太陽）；Mudita（太陽）",
      "Deena（土星）；Khala（土星）",
      "Swastha；Garvita",
      "Deena（木星）；Kshudhita（月亮、太陽）；Trishita（太陽）",
    ]);
    expect(moods.y1990).toEqual([
      "Deepta；Saanta（火星）；Khala（火星）；Garvita；Mudita（火星）",
      "Deena（土星）；Vikala（土星、羅睺）；Khala（土星）；Kshudhita（土星）",
      "Deena（土星）；Khala（土星）；Mudita（金星、木星）",
      "Deena（火星）；Khala（火星）；Kshobhita（太陽）",
      "Duhkhita（水星）；Kshudhita（水星）",
      "Saanta（土星）；Khala（土星）；Mudita（木星、土星）",
      "Swastha；Khala（土星）；Kshudhita（月亮）",
    ]);
  });

  it("燃燒：只有 2000 年那筆的逆行水星燃燒；三筆都沒有行星戰爭", () => {
    const facts = perDemo((blocks) => {
      const lines = linesOf(blocks, "combustion-war");
      const rows = lines.slice(3, 9).map((line) => line.split(" | "));
      return { combust: rows.filter((cells) => cells[4] === "是").map((cells) => cells[0]), last: lines.at(-1), rows };
    });

    expect(facts.y2000.combust).toEqual(["水星 (Me)"]);
    expect(facts.y2000.rows[2].slice(2)).toEqual(["12°", "是", "是"]);
    expect(Math.abs(Number(facts.y2000.rows[2][1].replace("°", "")) - 0.568647)).toBeLessThan(1 / 60);
    expect(facts.y1997.combust).toEqual([]);
    expect(facts.y1997.rows[2].slice(2)).toEqual(["14°", "否", "否"]);
    expect(facts.y1990.combust).toEqual([]);
    for (const key of DEMO_KEYS) expect(facts[key].last).toBe("沒有相距 1° 以內的組合。");
  });

  it("燃燒：與太陽的角距和參考站相差不到 1 角分", () => {
    const distances = column(tableOf(build("y1997"), "combustion-war", "星體").slice(0, 6), 1).map((cell) => Number(cell.replace("°", "")));
    const reference = [176.641243, 57.639685, 17.873686, 138.662471, 41.550569, 155.512556];

    distances.forEach((distance, i) => expect(Math.abs(distance - reference[i])).toBeLessThan(1 / 60));
  });

  it("Marana Karaka Sthana：所在宮位與是否符合", () => {
    const facts = perDemo((blocks) => {
      const rows = tableOf(blocks, "marana-karaka", "星體");
      return { houses: column(rows, 1).map((cell) => Number(cell.replace("第 ", ""))), matches: rows.filter((cells) => cells[3] === "是").map((cells) => cells[0]) };
    });

    expect(facts.y2000).toEqual({ houses: [8, 6, 9, 8, 10, 7, 10, 1], matches: [] });
    expect(facts.y1997).toEqual({ houses: [12, 6, 1, 11, 4, 1, 6, 11], matches: ["太陽 (Su)"] });
    expect(facts.y1990).toEqual({ houses: [12, 9, 10, 12, 2, 10, 9, 9], matches: ["太陽 (Su)", "羅睺 (Ra)"] });
  });
});

describe("資料不足與隱私", () => {
  it("沒有日出資料時：Sayanadi 只寫說明，Pushkara 那塊少掉 Maandi 一列並註明，其餘照常", () => {
    const blocks = build("y2000", { special: null });

    expect(linesOf(blocks, "sayanadi")).toHaveLength(2);
    expect(linesOf(blocks, "sayanadi")[1]).toContain("日出");
    expect(tableOf(blocks, "pushkara", "星體").filter((cells) => cells.length > 1)).toHaveLength(10);
    expect(linesOf(blocks, "pushkara").at(-1)).toMatch(/^Maandi：.*日出/);
    expect(tableOf(blocks, "baladi", "星體")).toHaveLength(7);
  });

  it("出生時間不明時：需要上升的三塊只寫說明，其餘不列上升、不判定 Lajjita", () => {
    const blocks = avasthaBlocks({ profile: DEMOS.y2000, chart: unknownTimeChart, options: { ...OPTIONS, special: null } });

    expect(blocks).toHaveLength(9);
    for (const id of ["sayanadi", "marana-karaka"]) {
      expect(linesOf(blocks, id)).toHaveLength(2);
      expect(linesOf(blocks, id)[1]).toContain("出生時間不明");
    }
    expect(tableOf(blocks, "pushkara", "星體").filter((cells) => cells.length > 1)).toHaveLength(9);
    expect(tableOf(blocks, "navamsa-64", "星體")).toHaveLength(9);
    expect(linesOf(blocks, "mood-avastha").some((line) => line.includes("不判定 Lajjita"))).toBe(true);
    expect(tableOf(blocks, "pachakadi", "星體")).toHaveLength(28);
  });

  it("沒有勾「包含出生資料」時，全文不出現出生日期、時間、地點、經緯度與日出時刻", () => {
    const all = build("y2000")
      .map((b) => b.text)
      .join("\n");

    expect(all).not.toContain("2000");
    expect(all).not.toContain("16:30");
    expect(all).not.toContain("台北");
    expect(all).not.toContain("25.05");
    expect(all).not.toContain("121.58");
    expect(all).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it("勾了「包含出生資料」只多出 Sayanadi 的 G 與合計，其餘八塊的內容相同", () => {
    const withBirth = build("y1990", { includeBirth: true });
    const without = build("y1990");

    expect(withBirth.filter((b) => b.id !== "sayanadi")).toEqual(without.filter((b) => b.id !== "sayanadi"));
    expect(linesOf(withBirth, "sayanadi")[3]).toContain("G＝8");
  });

  it("不勾出生資料時，Sayanadi 不寫 G 也不寫合計，序號與狀態照常", () => {
    const blocks = build("y1990");

    expect(linesOf(blocks, "sayanadi")[3]).not.toMatch(/G＝\d/);
    expect(linesOf(blocks, "sayanadi")[5]).toBe("星體 | C | P | A | 序號 | 狀態");
    expect(column(tableOf(blocks, "sayanadi", "星體"), 4).map(Number)).toEqual([11, 5, 3, 5, 9, 3, 12, 9, 3]);
  });
});
