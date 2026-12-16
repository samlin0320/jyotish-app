// SPDX-License-Identifier: AGPL-3.0-only
// 匯出的「相位、關係與衍生點」八塊：區塊的組成、隱私開關，以及三筆公開示範盤與參考站的對照。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import type { Ephemeris } from "@/core/ephemeris";
import { chartSpecialPoints, chartUpagrahas } from "@/core/jyotish/specialChart";
import { createSpecialAstro, type SpecialAstro } from "@/core/jyotish/specialSunrise";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { BirthInput, ChartFacts } from "@/core/types";
import type { Profile } from "../storage";
import { relationBlocks } from "./relationBlocks";
import type { ExportBlock, ExportOptions, ExportSpecial } from "./types";

const LATITUDE = 25.05;
const LONGITUDE = 121.58;
const DEMO_TIMES = ["2000-03-01T16:30", "1997-09-17T08:30", "1990-04-20T08:30"] as const;
const BLOCK_IDS = ["rasi-drishti", "argala", "nava-tara", "friendship-detail", "special-nakshatra", "bhrigu-bindu", "nakshatra-drishti", "graha-arudha"];
const BASE_OPTIONS: ExportOptions = { includeBirth: false, now: Date.UTC(2030, 0, 1), dashaSystem: "vimshottari", dashaStart: "moon" };

const birthOf = (localDateTime: string, timePrecision: BirthInput["timePrecision"] = "exact"): BirthInput => ({
  localDateTime,
  timePrecision,
  tzId: "Asia/Taipei",
  latitude: LATITUDE,
  longitude: LONGITUDE,
});
const profileOf = (birth: BirthInput): Profile => ({ id: "fixture", label: "測試盤", placeName: "虛構地點", birth, createdAt: 0, updatedAt: 0 });

interface Fixture {
  profile: Profile;
  chart: ChartFacts;
  special: ExportSpecial;
}

let eph: Ephemeris;
let astro: SpecialAstro;
let demos: Fixture[];

/** 參考站的日出定義：太陽中心、不計大氣折射；組合點代入 Gulika（土星段的起點） */
function fixtureOf(birth: BirthInput): Fixture {
  const chart = computeChart(birth, { ayanamsa: "lahiri", node: "true" }, eph);
  const special: ExportSpecial = {
    upagrahas: chartUpagrahas(chart, LATITUDE, LONGITUDE, "center", "classical", astro),
    points: chartSpecialPoints(chart, LATITUDE, LONGITUDE, "center", astro),
  };
  return { profile: profileOf(birth), chart, special };
}

const build = (fixture: Fixture, options: Partial<ExportOptions> = {}): ExportBlock[] =>
  relationBlocks({ profile: fixture.profile, chart: fixture.chart, options: { ...BASE_OPTIONS, special: fixture.special, ...options } });

const linesOf = (blocks: ExportBlock[], id: string): string[] => blocks.find((b) => b.id === id)!.text.split("\n");
/** 以第一欄找出那一列，拆成各欄 */
const cellsOf = (lines: string[], first: string): string[] => lines.find((line) => line.startsWith(`${first} | `))!.split(" | ");
/** 某個小標題之後的那一段（到下一個小標題為止） */
function sectionOf(lines: string[], heading: string): string[] {
  const start = lines.findIndex((line) => line.startsWith(heading));
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("【"));
  return end < 0 ? rest : rest.slice(0, end);
}

beforeAll(async () => {
  eph = await createSwissEphemeris();
  astro = await createSpecialAstro();
  demos = DEMO_TIMES.map((time) => fixtureOf(birthOf(time)));
});

describe("relationBlocks：區塊的組成", () => {
  it("依固定順序回傳八塊，每塊第一行是標題", () => {
    const blocks = build(demos[0]);

    expect(blocks.map((b) => b.id)).toEqual(BLOCK_IDS);
    for (const b of blocks) expect(b.text.split("\n")[0]).toBe(`=== ${b.title} ===`);
  });

  it("每塊的列數固定：12 個星座、48 組 Argala、42 對敵友、11 個特殊宿、七曜的星宿相位", () => {
    const blocks = build(demos[0]);

    expect(linesOf(blocks, "rasi-drishti")).toHaveLength(1 + 2 + 12);
    expect(linesOf(blocks, "argala")).toHaveLength(1 + 3 + 48);
    expect(linesOf(blocks, "nava-tara")).toHaveLength(1 + 2 + 9 + 1 + 10);
    expect(linesOf(blocks, "friendship-detail")).toHaveLength(1 + 2 + 42);
    expect(linesOf(blocks, "special-nakshatra")).toHaveLength(1 + 2 + 11);
    expect(linesOf(blocks, "bhrigu-bindu")).toHaveLength(1 + 2 + 15 + 3);
    expect(linesOf(blocks, "nakshatra-drishti")).toHaveLength(1 + 2 + 7);
    expect(linesOf(blocks, "graha-arudha")).toHaveLength(1 + 1 + 3 * 14 + 2 + 9);
  });

  it("不變動傳入的命盤與選項", () => {
    const before = JSON.stringify([demos[0].chart, demos[0].special]);

    build(demos[0]);

    expect(JSON.stringify([demos[0].chart, demos[0].special])).toBe(before);
  });

  it("沒有傳入日出相關資料時，Bhrigu Bindu 那一塊只寫一行說明，其餘照常", () => {
    const blocks = build(demos[0], { special: null });

    expect(blocks.map((b) => b.id)).toEqual(BLOCK_IDS);
    const lines = linesOf(blocks, "bhrigu-bindu");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("沒有列出");
    expect(linesOf(blocks, "graha-arudha").length).toBeGreaterThan(50);
  });

  it("代入的 Gulika 算不出來時，用到它的七項標明沒有計算，其餘照列", () => {
    const points = demos[0].special.points!;
    const gulikaKeys = ["pranaSphuta", "dehaSphuta", "mrityuSphuta", "sookshmaTriSphuta", "triSphuta", "chatusSphuta", "panchaSphuta"];
    const special: ExportSpecial = { ...demos[0].special, points: { ...points, points: points.points.filter((p) => !gulikaKeys.includes(p.key)) } };

    const lines = linesOf(build(demos[0], { special }), "bhrigu-bindu");

    expect(lines.filter((line) => line.includes("缺 Gulika"))).toHaveLength(7);
    expect(cellsOf(lines, "Bhrigu Bindu")[1]).toMatch(/^\d+\.\d{6}$/);
  });

  it("出生時間不明：不列上升的欄位與段落，也不丟例外", () => {
    const birth = birthOf("2000-03-01T12:00", "unknown");
    const chart = computeChart(birth, { ayanamsa: "lahiri", node: "true" }, eph);
    expect(chart.lagna).toBeNull();

    const blocks = relationBlocks({ profile: profileOf(birth), chart, options: { ...BASE_OPTIONS, special: null } });

    expect(blocks.map((b) => b.id)).toEqual(BLOCK_IDS);
    const all = blocks.map((b) => b.text).join("\n");
    expect(all).not.toContain("上升 (As)");
    expect(all).not.toContain("【從上升起算】");
    expect(all).toContain("【從月亮起算：Chandra Arudha】");
    expect(linesOf(blocks, "nava-tara")[2]).toBe("Tara | 月亮起算的三宿");
    expect(linesOf(blocks, "special-nakshatra")[2]).toBe("名稱 | 起算序數 | 月亮起算落在");
  });

  it("沒有勾「包含出生資料」時，全文不出現出生日期、時間、地點與經緯度", () => {
    const all = build(demos[0])
      .map((b) => b.text)
      .join("\n");

    expect(all).not.toContain("2000-03-01");
    expect(all).not.toContain("16:30");
    expect(all).not.toContain("虛構地點");
    expect(all).not.toContain("25.05");
    expect(all).not.toContain("121.58");
    expect(all).not.toContain("Taipei");
  });
});

describe("relationBlocks：示範盤一（2000-03-01 16:30）與參考站一致", () => {
  let blocks: ExportBlock[];
  beforeAll(() => {
    blocks = build(demos[0]);
  });

  it("Rasi Drishti：牡羊座有木星、土星，照獅子、天蠍、水瓶", () => {
    expect(cellsOf(linesOf(blocks, "rasi-drishti"), "牡羊座")).toEqual(["牡羊座", "活動", "木星、土星", "獅子座、天蠍座、水瓶座", "太陽、水星"]);
  });

  it("Argala：摩羯座有 Ketu 所以逆數，第 2 座射手的月亮被第 12 座水瓶的兩顆星擋下", () => {
    const row = linesOf(blocks, "argala").find((line) => line.startsWith("摩羯座 | "))!;

    expect(row).toBe("摩羯座 | 逆數（有 Ketu） | 第 2（射手座） | 月亮 | 第 12（水瓶座） | 太陽、水星 | Virodhargala 的星較多");
  });

  it("Nava Tara：月亮在第 20 宿，Janma 是第 20、2、11 宿；土星從月亮起算第 10 宿也是 Janma", () => {
    const lines = linesOf(blocks, "nava-tara");

    expect(cellsOf(lines, "Janma")).toEqual(["Janma", "20、2、11", "9、18、27"]);
    expect(cellsOf(lines, "土星 (Sa)")).toEqual(["土星 (Sa)", "2 Bharani", "10", "Janma", "21", "Vipat"]);
    expect(cellsOf(lines, "上升 (As)")).toEqual(["上升 (As)", "9 Ashlesha", "17", "Mitra", "1", "Janma"]);
  });

  it("敵友關係拆解：比既有的敵友那一塊多列位置", () => {
    const lines = linesOf(blocks, "friendship-detail");

    expect(lines).toContain("太陽 | 月亮 | 11 | 友 | 友 | 大友");
    expect(lines).toContain("土星 | 月亮 | 9 | 敵 | 敵 | 大敵");
    expect(lines).toContain("水星 | 太陽 | 1 | 友 | 敵 | 中立");
  });

  it("特殊宿：Karma 從月亮起算落在第 2 宿、從上升起算落在第 18 宿", () => {
    const lines = linesOf(blocks, "special-nakshatra");

    expect(cellsOf(lines, "Karma")).toEqual(["Karma", "10", "2 Bharani", "18 Jyeshtha"]);
    expect(cellsOf(lines, "Manasa")).toEqual(["Manasa", "25", "17 Anuradha", "6 Ardra"]);
  });

  it("星宿相位：火星在第 27 宿照第 27、2、6、7、14 宿，照到自己與土星", () => {
    const lines = linesOf(blocks, "nakshatra-drishti");

    expect(cellsOf(lines, "火星 (Ma)")).toEqual(["火星 (Ma)", "27 Revati", "1、3、7、8、15", "27、2、6、7、14", "火星、土星"]);
    expect(cellsOf(lines, "金星 (Ve)")[4]).toBe("上升、金星");
    expect(cellsOf(lines, "太陽 (Su)")[4]).toBe("-");
  });

  it("Arudha：從上升、月亮、太陽起算的 A1，以及套用例外的 A2", () => {
    const lines = linesOf(blocks, "graha-arudha");

    expect(cellsOf(sectionOf(lines, "【從上升起算】"), "A1")).toEqual(["A1", "4 巨蟹座", "月亮", "9 射手座", "6", "2 金牛座", "否", "2 金牛座"]);
    expect(cellsOf(sectionOf(lines, "【從上升起算】"), "A2")).toEqual(["A2", "5 獅子座", "太陽", "11 水瓶座", "7", "5 獅子座", "是", "2 金牛座"]);
    expect(cellsOf(sectionOf(lines, "【從月亮起算"), "A1").at(-1)).toBe("5 獅子座");
    expect(cellsOf(sectionOf(lines, "【從太陽起算"), "A1").at(-1)).toBe("3 雙子座");
  });

  it("Graha Arudha：土星取水瓶座（木星、水星、主星的影響較多），結果是射手座", () => {
    const section = sectionOf(linesOf(blocks, "graha-arudha"), "【Graha Arudha】");

    expect(cellsOf(section, "土星 (Sa)")).toEqual(["土星 (Sa)", "1 牡羊座", "11 水瓶座", "木星、水星、主星在座內或以 Rasi Drishti 照到它的較多", "11", "9 射手座", "否", "9 射手座"]);
    expect(cellsOf(section, "太陽 (Su)").slice(-2)).toEqual(["是", "8 天蠍座"]);
  });
});

describe("relationBlocks：Bhrigu Bindu／Sphuta／Yogi 與參考站一致（差在 1 角分內）", () => {
  // 參考站列的黃經（度），依序是 Bhrigu Bindu、Tithi、Yoga、Rahu Tithi、Beeja、Kshetra、Prana、Deha、Mrityu、
  // Sookshma Tri、Tri、Chatus、Pancha、Yogi 點、Avayogi 點
  const NAMES = [
    "Bhrigu Bindu",
    "Tithi Sphuta",
    "Yoga Sphuta",
    "Rahu Tithi Sphuta",
    "Beeja Sphuta",
    "Kshetra Sphuta",
    "Prana Sphuta",
    "Deha Sphuta",
    "Mrityu Sphuta",
    "Sookshma Tri Sphuta",
    "Tri Sphuta",
    "Chatus Sphuta",
    "Pancha Sphuta",
    "Yogi 點",
    "Avayogi 點",
  ];
  const REFERENCE = [
    {
      longitudes: [180.5854, 304.5959, 219.0115, 142.1592, 257.2479, 260.6954, 273.9928, 333.544, 231.0104, 118.5471, 59.8939, 17.1018, 116.4688, 312.3448, 139.0115],
      stars: ["羅睺", "金星", "土星"],
    },
    {
      longitudes: [239.8113, 183.3588, 124.0349, 355.5878, 271.2272, 110.6751, 69.6297, 0.732, 188.4404, 258.8022, 12.5487, 162.8868, 308.8126, 217.3682, 44.0349],
      stars: ["土星", "月亮", "火星"],
    },
    {
      longitudes: [293.0046, 290.5717, 302.4757, 283.5334, 38.1098, 313.5975, 312.1248, 246.3951, 245.3906, 83.9104, 26.3131, 32.2651, 321.7505, 35.809, 222.4757],
      stars: ["太陽", "土星", "金星"],
    },
  ];
  const ARC_MINUTE = 1 / 60;

  it.each([0, 1, 2])("示範盤 %#：十五個點與三顆星", (index) => {
    const lines = linesOf(build(demos[index]), "bhrigu-bindu");

    NAMES.forEach((name, i) => {
      const value = Number(cellsOf(lines, name)[1]);
      const diff = Math.abs(value - REFERENCE[index].longitudes[i]);
      expect(Math.min(diff, 360 - diff), name).toBeLessThan(ARC_MINUTE);
    });
    const [yogi, avayogi, duplicate] = REFERENCE[index].stars;
    expect(lines.at(-3)).toBe(`Yogi 星：${yogi}（Yogi 點所在星宿的宿主）`);
    expect(lines.at(-2)).toBe(`Avayogi 星：${avayogi}（Avayogi 點所在星宿的宿主）`);
    expect(lines.at(-1)).toBe(`Duplicate Yogi：${duplicate}（Yogi 點所在星座的主星）`);
  });
});

describe("relationBlocks：其他示範盤與參考站一致", () => {
  it("示範盤三：摩羯座有黑分的月亮、土星、Rahu，從天蠍座看是 Vipareeta Argala", () => {
    const lines = linesOf(build(demos[2]), "argala");

    const flagged = lines.filter((line) => line.includes("形成 Vipareeta Argala"));
    expect(flagged).toEqual(["天蠍座 | 順數 | 第 11（處女座） | - | 第 3（摩羯座） | 月亮、土星、羅睺 | 第 3 座有三顆以上的凶星，形成 Vipareeta Argala（月亮、土星、羅睺）"]);
  });

  it("示範盤一、二沒有 Vipareeta Argala", () => {
    for (const demo of [demos[0], demos[1]]) {
      expect(linesOf(build(demo), "argala").filter((line) => line.includes("形成 Vipareeta Argala"))).toEqual([]);
    }
  });

  it("示範盤二：太陽與月亮互在對方的星宿相位裡；Rahu、Ketu 逆推的 Graha Arudha 都套用例外", () => {
    const blocks = build(demos[1]);
    const drishti = linesOf(blocks, "nakshatra-drishti");
    const graha = sectionOf(linesOf(blocks, "graha-arudha"), "【Graha Arudha】");

    expect(cellsOf(drishti, "太陽 (Su)").slice(3)).toEqual(["25、26", "月亮、計都"]);
    expect(cellsOf(drishti, "月亮 (Mo)").slice(3)).toEqual(["12、13", "太陽"]);
    expect(cellsOf(graha, "羅睺 (Ra)").slice(-2)).toEqual(["是", "2 金牛座"]);
    expect(cellsOf(graha, "計都 (Ke)").slice(-2)).toEqual(["是", "2 金牛座"]);
    expect(cellsOf(graha, "火星 (Ma)").slice(2, 4)).toEqual(["8 天蠍座", "主星所在星座的奇偶與它不同"]);
  });

  it("示範盤三：月亮與上升的星宿相差 18 宿，兩邊起算的 Tara 相同", () => {
    const lines = linesOf(build(demos[2]), "nava-tara");

    expect(cellsOf(lines, "Janma")).toEqual(["Janma", "23、5、14", "5、14、23"]);
    expect(cellsOf(lines, "太陽 (Su)")).toEqual(["太陽 (Su)", "1 Ashwini", "6", "Sadhana", "24", "Sadhana"]);
  });
});
