// SPDX-License-Identifier: AGPL-3.0-only
// 「計算已有、補上匯出文字」十四塊的測試：用參考站的三筆公開示範盤（台北）核對數值，另外檢查區塊組成、沒有上升時的說明與隱私。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import { chartSpecialPoints, chartUpagrahas } from "@/core/jyotish/specialChart";
import { createSpecialAstro } from "@/core/jyotish/specialSunrise";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { ChartFacts } from "@/core/types";
import { YOGA_RULE_IDS } from "@/core/yoga";
import { DEFAULT_PREFS, type Profile } from "../storage";
import { buildExistingCalcBlocks, existingCalcBlocks, loadExistingCalcExtras, type ExistingCalcExtras } from "./existingBlocks";
import { kpNumber, nadiamsaKpTable, natalKpTable } from "./existingKp";
import type { ExportBlock, ExportOptions, ExportSpecial } from "./types";

const LATITUDE = 25.05;
const LONGITUDE = 121.58;
/** 參考站的星座大運以恆星年計 */
const SIDEREAL_YEAR_DAYS = 365.256364;
const OPTIONS: ExportOptions = { includeBirth: true, now: Date.UTC(2030, 0, 1), dashaSystem: "vimshottari", dashaStart: "moon", karaka: { scheme: "7" } };

const profileAt = (localDateTime: string, timePrecision: "exact" | "unknown" = "exact"): Profile => ({
  id: "fixture",
  label: "示範盤",
  placeName: "台北",
  birth: { localDateTime, timePrecision, tzId: "Asia/Taipei", latitude: LATITUDE, longitude: LONGITUDE },
  createdAt: 0,
  updatedAt: 0,
});

const DEMOS = { y2000: profileAt("2000-03-01T16:30"), y1997: profileAt("1997-09-17T08:30"), y1990: profileAt("1990-04-20T08:30") };
type DemoKey = keyof typeof DEMOS;
const UNTIMED = profileAt("2000-03-01T12:00", "unknown");

const charts = {} as Record<DemoKey, ChartFacts>;
const specials = {} as Record<DemoKey, ExportSpecial>;
let untimedChart: ChartFacts;
let extras2000: ExistingCalcExtras;

beforeAll(async () => {
  const eph = await createSwissEphemeris();
  const astro = await createSpecialAstro();
  const settings = { ayanamsa: "lahiri", node: "true", dashaYearDays: SIDEREAL_YEAR_DAYS } as const;
  for (const key of Object.keys(DEMOS) as DemoKey[]) {
    charts[key] = computeChart(DEMOS[key].birth, settings, eph);
    specials[key] = {
      upagrahas: chartUpagrahas(charts[key], LATITUDE, LONGITUDE, "center", "eightfold", astro),
      points: chartSpecialPoints(charts[key], LATITUDE, LONGITUDE, "center", astro),
    };
  }
  untimedChart = computeChart(UNTIMED.birth, settings, eph);
  extras2000 = { ...(await loadExistingCalcExtras(DEMOS.y2000, charts.y2000)), bhava: DEFAULT_PREFS };
});

const build = (key: DemoKey, options: Partial<ExportOptions> = {}, extras: ExistingCalcExtras = { bhava: DEFAULT_PREFS }): ExportBlock[] =>
  buildExistingCalcBlocks({ profile: DEMOS[key], chart: charts[key], options: { ...OPTIONS, special: specials[key], ...options } }, extras);
const linesOf = (blocks: ExportBlock[], id: string): string[] => blocks.find((b) => b.id === id)!.text.split("\n");
/** 以第一欄找出那一列，回傳各欄 */
const cellsOf = (lines: string[], first: string): string[] => lines.find((line) => line.startsWith(`${first} | `))!.split(" | ");
/** 星座大運的資料列：主運、次運、開始、結束、現在 */
const dashaRows = (lines: string[]): string[][] => lines.map((line) => line.split(" | ")).filter((cells) => cells.length === 5 && cells[0].endsWith("座"));

const IDS = [
  ["bhava", "Bhava 盤"],
  ["shadbala", "Shadbala"],
  ["kp-lords", "KP 主宰表"],
  ["kp-reverse", "KP 主宰歸屬反查"],
  ["kp-lords-d150", "KP 主宰表（D150）"],
  ["kp-reverse-d150", "KP 主宰歸屬反查（D150）"],
  ["rashi-dasha-narayana", "Narayana 星座大運"],
  ["rashi-dasha-sudasa", "Sudasa 星座大運"],
  ["rashi-dasha-lagna-kendradi", "Lagna Kendradi 星座大運"],
  ["rashi-dasha-drig", "Drig 星座大運"],
  ["rashi-dasha-chara", "Chara 星座大運"],
  ["yoga-rules", "Yoga 條件與例外"],
  ["yoga-catalog", "Yoga 目錄與出處"],
  ["varga-karakas", "各分盤指標星排序"],
];

describe("existingCalcBlocks 的組成", () => {
  it("依序回傳十四塊，代號與標題固定，每塊第一行是標題", () => {
    const blocks = existingCalcBlocks({ profile: DEMOS.y2000, chart: charts.y2000, options: OPTIONS });

    expect(blocks.map((b) => [b.id, b.title])).toEqual(IDS);
    for (const b of blocks) expect(b.text.split("\n")[0]).toBe(`=== ${b.title} ===`);
  });

  it("出生時間不明（沒有上升）時不丟例外，需要上升的區塊改寫說明", () => {
    const blocks = buildExistingCalcBlocks({ profile: UNTIMED, chart: untimedChart, options: OPTIONS });

    expect(blocks.map((b) => b.id)).toEqual(IDS.map(([id]) => id));
    expect(linesOf(blocks, "bhava")).toHaveLength(2);
    expect(linesOf(blocks, "shadbala")[1]).toContain("出生時間不明");
    for (const id of IDS.map(([id]) => id).filter((id) => id.startsWith("rashi-dasha-"))) expect(linesOf(blocks, id)[1]).toContain("出生時間不明");
    expect(linesOf(blocks, "kp-lords").some((line) => line.startsWith("沒有宮頭"))).toBe(true);
    expect(linesOf(blocks, "kp-lords").some((line) => line.startsWith("上升 | "))).toBe(false);
    expect(linesOf(blocks, "yoga-catalog").some((line) => line.endsWith("無法判定（需要上升點）"))).toBe(true);
  });

  it("不會改動傳進來的命盤與選項", () => {
    const chartBefore = JSON.stringify(charts.y2000);
    const options: ExportOptions = { ...OPTIONS, special: specials.y2000 };
    const optionsBefore = JSON.stringify(options);

    buildExistingCalcBlocks({ profile: DEMOS.y2000, chart: charts.y2000, options }, extras2000);

    expect(JSON.stringify(charts.y2000)).toBe(chartBefore);
    expect(JSON.stringify(options)).toBe(optionsBefore);
  });

  it("沒勾「包含出生資料」時，全部區塊都不出現出生日期、時刻、地點與座標", () => {
    const text = build("y2000", { includeBirth: false }, extras2000)
      .map((b) => b.text)
      .join("\n");

    for (const secret of ["2000-03-01", "16:30", "台北", "25.05", "121.58"]) expect(text).not.toContain(secret);
  });
});

describe("Bhava 盤", () => {
  it("2000 年示範盤：等宮制、上升在第一宮中點，星體的宮位與參考站相同", () => {
    const lines = linesOf(build("y2000"), "bhava");

    expect(lines[1]).toContain("基於 D1");
    expect(cellsOf(lines, "太陽 (Su)").slice(1, 4)).toEqual(["水瓶座", "17°12′", "8"]);
    expect(cellsOf(lines, "木星 (Ju)")[3]).toBe("9");
    expect(cellsOf(lines, "土星 (Sa)")[3]).toBe("10");
    expect(cellsOf(lines, "羅睺 (Ra)")[3]).toBe("12");
    expect(cellsOf(lines, "冥王星")[3]).toBe("5");
  });

  it("2000 年示範盤：虛星與特殊點的星座、宮位與參考站相同", () => {
    const lines = linesOf(build("y2000"), "bhava");

    expect(cellsOf(lines, "Gulika").slice(1, 4)).toEqual(["金牛座", "09°06′", "10"]);
    expect(cellsOf(lines, "Mandi").slice(1, 4)).toEqual(["金牛座", "20°12′", "11"]);
    expect(cellsOf(lines, "Hora Lagna").slice(1, 4)).toEqual(["射手座", "21°37′", "6"]);
    expect(cellsOf(lines, "Varnada V4").slice(1, 4)).toEqual(["處女座", "28°58′", "3"]);
    expect(cellsOf(lines, "Bhrigu Bindu").slice(1, 4)).toEqual(["天秤座", "00°35′", "3"]);
  });

  it("1997、1990 年示範盤：月亮與木星的 Bhava 宮位與參考站相同", () => {
    const y1997 = linesOf(build("y1997"), "bhava");
    const y1990 = linesOf(build("y1990"), "bhava");

    expect([cellsOf(y1997, "月亮 (Mo)")[3], cellsOf(y1997, "木星 (Ju)")[3]]).toEqual(["6", "4"]);
    expect([cellsOf(y1990, "月亮 (Mo)")[3], cellsOf(y1990, "木星 (Ju)")[3]]).toEqual(["9", "2"]);
  });

  it("沒有傳虛星與特殊點時只列星體，並說明原因", () => {
    const lines = linesOf(build("y2000", { special: null }), "bhava");

    expect(lines.some((line) => line.startsWith("Gulika | "))).toBe(false);
    expect(lines.at(-1)).toContain("只列星體");
  });
});

describe("Shadbala", () => {
  it("沒有傳計算結果時只寫說明", () => {
    const lines = linesOf(build("y2000"), "shadbala");

    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("星曆");
  });

  it("2000 年示範盤：位置力、方向力、自然力與參考站相同（到小數第二位）", () => {
    const lines = linesOf(build("y2000", {}, extras2000), "shadbala");
    const sun = cellsOf(lines, "太陽 (Su)");
    const jupiter = cellsOf(lines, "木星 (Ju)");

    expect([Number(sun[6]), Number(sun[7]), Number(sun[10])]).toEqual([199.9, 36.08, 60]);
    expect([Number(jupiter[6]), Number(jupiter[7])]).toEqual([230.04, 23.3]);
    expect(Number(jupiter[10])).toBeCloseTo(34.28, 1);
  });

  it("七顆行星各一列，總分等於六項相加（太陽、月亮的運動力不計入）", () => {
    const lines = linesOf(build("y2000", {}, extras2000), "shadbala");
    const start = lines.findIndex((line) => line.startsWith("行星 | 總分"));

    const rows = lines.slice(start + 1, start + 8).map((line) => line.split(" | "));

    expect(rows.map((cells) => cells[0])).toEqual(["太陽 (Su)", "月亮 (Mo)", "火星 (Ma)", "水星 (Me)", "木星 (Ju)", "金星 (Ve)", "土星 (Sa)"]);
    for (const cells of rows) {
      const cheshta = cells[9].endsWith("*") ? 0 : Number(cells[9]);
      const sum = Number(cells[6]) + Number(cells[7]) + Number(cells[8]) + cheshta + Number(cells[10]) + Number(cells[11]);
      expect(Math.abs(sum - Number(cells[1]))).toBeLessThan(0.05);
    }
  });
});

describe("KP 主宰表", () => {
  it("KP 編號照 249 段的 Sub 表：跨星座的 Sub 拆成兩段", () => {
    expect([kpNumber(0), kpNumber(29.999), kpNumber(30), kpNumber(60), kpNumber(359.999)]).toEqual([1, 22, 23, 42, 249]);
  });

  it("2000 年示範盤：太陽、月亮與第 1 宮頭的黃經和前三層主星與參考站相同", () => {
    const lines = linesOf(build("y2000"), "kp-lords");
    const sun = cellsOf(lines, "太陽");
    const moon = cellsOf(lines, "月亮");
    const first = cellsOf(lines, "第 1 宮頭");

    expect(Number(sun[1])).toBeCloseTo(317.2078, 3);
    expect(sun.slice(6, 9)).toEqual(["羅睺", "金星", "水星"]);
    expect(Number(moon[1])).toBeCloseTo(261.8037, 3);
    expect(moon.slice(6, 9)).toEqual(["金星", "木星", "羅睺"]);
    expect(Number(first[1])).toBeCloseTo(118.9756, 3);
    expect(first.slice(6, 9)).toEqual(["水星", "土星", "金星"]);
  });

  it("上升、九曜、三王星共十三列，後面接十二個 Placidus 宮頭", () => {
    const table = natalKpTable(charts.y1997);

    expect(table.points.map((p) => p.id)).toEqual(["asc", "sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto", "rahu", "ketu"]);
    expect(table.cusps).toHaveLength(12);
    expect(table.cusps![0].longitude).toBeCloseTo(charts.y1997.lagna!.longitude, 6);
  });

  it("反查表：每一層裡，每個星體與宮頭恰好出現在一顆主星底下", () => {
    for (const id of ["kp-reverse", "kp-reverse-d150"]) {
      const rows = linesOf(build("y1990"), id)
        .map((line) => line.split(" | "))
        .filter((cells) => cells.length === 3 && cells[0] !== "主星");

      for (const level of ["星宿主", "Sub", "Prati", "Sookshma", "Prana", "Deha"]) {
        const subjects = rows.filter((cells) => cells[1] === level).flatMap((cells) => cells[2].split("、"));
        expect(subjects).toHaveLength(25);
        expect(new Set(subjects).size).toBe(25);
      }
    }
  });
});

describe("KP 主宰表（D150）", () => {
  // 由畫面歸納：D150 盤裡的位置當成黃經去查；三筆示範盤的太陽都對得上（本命差 1 角秒會放大成 150 角秒，所以只比到 0.01°）
  it.each([
    ["y2000", 1.17],
    ["y1997", 200.71],
    ["y1990", 172.8],
  ] as const)("%s 示範盤：太陽投到 D150 之後的黃經與參考站相同", (key, expected) => {
    const sun = nadiamsaKpTable(charts[key]).points.find((p) => p.id === "sun")!;

    expect(Math.abs(sun.longitude - expected)).toBeLessThan(0.01);
  });

  it("宮頭從 D150 的上升星座 0° 起，每 30° 一宮", () => {
    const table = nadiamsaKpTable(charts.y2000);

    expect(Math.floor(table.points[0].longitude / 30)).toBe(3);
    expect(table.cusps!.map((c) => c.longitude)).toEqual([90, 120, 150, 180, 210, 240, 270, 300, 330, 0, 30, 60]);
  });

  it("沒有上升時只列星體，不列宮頭", () => {
    const table = nadiamsaKpTable(untimedChart);

    expect(table.cusps).toBeNull();
    expect(table.points.some((p) => p.id === "asc")).toBe(false);
  });
});

describe("星座大運", () => {
  it("2000 年示範盤 Narayana：兩輪共 24 段主運、288 段次運，起訖時刻與參考站相同", () => {
    const rows = dashaRows(linesOf(build("y2000"), "rashi-dasha-narayana"));
    const majors = rows.filter((cells) => cells[1] === "-");

    expect(majors).toHaveLength(24);
    expect(rows).toHaveLength(312);
    expect(majors[0].slice(0, 3)).toEqual(["摩羯座", "-", "2000-03-01 16:30:00"]);
    expect(majors[1].slice(0, 4)).toEqual(["水瓶座", "-", expect.stringMatching(/^2008-03-01 17:43:1[89]$/), "2017-03-02 01:05:47"]);
    expect(majors[23].slice(0, 4)).toEqual(["射手座", "-", expect.stringMatching(/^2136-03-03 13:16:(19|20)$/), "2144-03-03 14:29:38"]);
  });

  it("2000 年示範盤 Chara：從巨蟹座起運，第一段走 7 年", () => {
    const majors = dashaRows(linesOf(build("y2000"), "rashi-dasha-chara")).filter((cells) => cells[1] === "-");

    expect(majors[0].slice(0, 3)).toEqual(["巨蟹座", "-", "2000-03-01 16:30:00"]);
    expect(majors[0][3]).toMatch(/^2007-03-02 11:34:0[89]$/);
    expect(majors[1][0]).toBe("雙子座");
  });

  it("1997 年示範盤 Drig：年數為 0 的星座不列，共 22 段主運、286 列", () => {
    const rows = dashaRows(linesOf(build("y1997"), "rashi-dasha-drig"));
    const majors = rows.filter((cells) => cells[1] === "-");

    expect(majors).toHaveLength(22);
    expect(rows).toHaveLength(286);
    expect(majors[0].slice(0, 3)).toEqual(["雙子座", "-", "1997-09-17 08:30:00"]);
    expect(majors[0][3]).toMatch(/^1999-09-17 20:48:(19|20)$/);
    expect(majors[21][3]).toBe("2141-09-19 06:29:38");
  });

  it("2000 年示範盤 Sudasa：第一段主運在出生前開始，表從出生列起，只剩 5 段次運", () => {
    const lines = linesOf(build("y2000"), "rashi-dasha-sudasa");
    const rows = dashaRows(lines);

    expect(lines.some((line) => line.startsWith("第一段主運（雙魚座）完整的起點在出生之前：1993-09-07"))).toBe(true);
    expect(rows).toHaveLength(305);
    expect(rows.slice(0, 6).map((cells) => cells[1])).toEqual(["-", "金牛座", "摩羯座", "天秤座", "巨蟹座", "牡羊座"]);
    expect(rows[1][2]).toBe("2000-03-01 16:30:00");
  });

  it("1990 年示範盤：水瓶座兩顆主星分不出強弱時仍排出時間表，並註明改用原本的主星", () => {
    const lines = linesOf(build("y1990"), "rashi-dasha-narayana");

    expect(lines.some((line) => line.startsWith("水瓶座的兩顆主星依規則分不出強弱"))).toBe(true);
    expect(cellsOf(lines, "水瓶座").slice(1, 4)).toEqual(["土星", "1", "分不出強弱，用原本的主星"]);
    expect(dashaRows(lines).filter((cells) => cells[1] === "-")).toHaveLength(23);
  });

  it("沒勾「包含出生資料」時第一段開始寫「出生時」，其餘只寫日期", () => {
    const rows = dashaRows(linesOf(build("y2000", { includeBirth: false }), "rashi-dasha-narayana"));

    expect(rows[0][2]).toBe("出生時");
    expect(rows[1][2]).toBe("出生時");
    expect(rows[2][2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rows.every((cells) => /^\d{4}-\d{2}-\d{2}$/.test(cells[3]))).toBe(true);
  });

  it("現在正在走的主運與次運各標一個箭頭", () => {
    const rows = dashaRows(linesOf(build("y2000"), "rashi-dasha-narayana"));

    const current = rows.filter((cells) => cells[4] === "←");

    expect(current.map((cells) => cells[0])).toEqual(["牡羊座", "牡羊座"]);
    expect(current[0][1]).toBe("-");
  });
});

describe("Yoga 兩塊", () => {
  const status = (lines: string[], name: string): string => lines.find((line) => line.startsWith(`- ${name}（`))!.split("：")[1];

  it("條件與例外：每條規則一段，2000 年示範盤的判定與參考站共有的規則相同", () => {
    const lines = linesOf(build("y2000"), "yoga-rules");

    expect(lines.filter((line) => line.startsWith("- "))).toHaveLength(YOGA_RULE_IDS.length);
    expect(["Vesi Yoga", "Vosi Yoga", "Ubhayachari Yoga", "Budhaditya Yoga", "Sunapha Yoga", "Pasha Yoga"].map((name) => status(lines, name))).toEqual(Array(6).fill("成立"));
    expect(["Anapha Yoga", "Kemadruma Yoga", "Gajakesari Yoga", "Ruchaka Yoga", "Kedara Yoga"].map((name) => status(lines, name))).toEqual(Array(5).fill("未成立"));
    expect(lines).toContain("  例外與註記：水星被太陽燃燒，效果減弱");
  });

  it("條件與例外：1997、1990 年示範盤的判定與參考站相同", () => {
    const y1997 = linesOf(build("y1997"), "yoga-rules");
    const y1990 = linesOf(build("y1990"), "yoga-rules");

    expect([status(y1997, "Malavya Yoga"), status(y1997, "Pasha Yoga"), status(y1997, "Budhaditya Yoga")]).toEqual(["成立", "成立", "未成立"]);
    expect([status(y1990, "Kedara Yoga"), status(y1990, "Sunapha Yoga"), status(y1990, "Vesi Yoga")]).toEqual(["成立", "成立", "未成立"]);
  });

  it("目錄：每條規則一列，有分類、出處與這張盤的判定", () => {
    const lines = linesOf(build("y2000"), "yoga-catalog");
    const rows = lines.map((line) => line.split(" | ")).filter((cells) => cells.length === 7 && cells[0] !== "代號");

    expect(rows.map((cells) => cells[0])).toEqual([...YOGA_RULE_IDS]);
    expect(cellsOf(lines, "hamsa").slice(1)).toEqual(["Hamsa Yoga", "Pancha Mahapurusha Yoga", "Pancha Mahapurusha", "BPHS", "是", "未成立"]);
    expect(cellsOf(lines, "pasha")[6]).toBe("成立");
  });
});

describe("各分盤指標星排序", () => {
  const section = (lines: string[], heading: string): string[][] => {
    const start = lines.findIndex((line) => line.startsWith(`【${heading} `));
    const rest = lines.slice(start + 2);
    const end = rest.findIndex((line) => line.startsWith("【"));
    return (end < 0 ? rest : rest.slice(0, end)).map((line) => line.split(" | "));
  };

  it("D2 到 D150 共 23 張分盤，七顆方案每張七列", () => {
    const lines = linesOf(build("y2000"), "varga-karakas");

    expect(lines.filter((line) => line.startsWith("【D"))).toHaveLength(23);
    expect(section(lines, "D2")).toHaveLength(7);
    expect(section(lines, "D150")).toHaveLength(7);
  });

  it("2000 年示範盤 D2：順序與度數和參考站相同", () => {
    const rows = section(linesOf(build("y2000"), "varga-karakas"), "D2");

    expect(rows.map((cells) => `${cells[0]} ${cells[1]}`)).toEqual(["Ak 木星 (Ju)", "Amk 月亮 (Mo)", "Bk 金星 (Ve)", "Mk 火星 (Ma)", "Pk 土星 (Sa)", "Gk 水星 (Me)", "Dk 太陽 (Su)"]);
    expect(Number(rows[0][2])).toBeCloseTo(17.7675, 2);
    expect(Number(rows[6][2])).toBeCloseTo(4.4156, 2);
  });

  it("1990 年示範盤 D2：順序與參考站相同", () => {
    const rows = section(linesOf(build("y1990"), "varga-karakas"), "D2");

    expect(rows.map((cells) => cells[1])).toEqual(["月亮 (Mo)", "木星 (Ju)", "水星 (Me)", "太陽 (Su)", "金星 (Ve)", "火星 (Ma)", "土星 (Sa)"]);
  });

  it("八顆方案把羅睺排進去，羅睺用 30° 減分盤內度數來排", () => {
    const rows = section(linesOf(build("y2000", { karaka: { scheme: "8", rahu: "reverse" } }), "varga-karakas"), "D9");
    const rahu = rows.find((cells) => cells[1] === "羅睺 (Ra)")!;

    expect(rows).toHaveLength(8);
    expect(Number(rahu[2]) + Number(rahu[3])).toBeCloseTo(30, 3);
    expect(rows.map((cells) => Number(cells[3]))).toEqual([...rows.map((cells) => Number(cells[3]))].sort((a, b) => b - a));
  });
});
