// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：用虛構的出生資料，檢查區塊的組成、勾選與隱私開關。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { ChartFacts } from "@/core/types";
import { VARGA_NUMBERS } from "@/core/varga";
import { chartSpecialPoints, chartUpagrahas } from "@/core/jyotish/specialChart";
import { createSpecialAstro } from "@/core/jyotish/specialSunrise";
import {
  COMMON_EXPORT_BLOCKS,
  DEFAULT_EXPORT_BLOCKS,
  TECHNIQUE_EXPORT_BLOCKS,
  buildExportBlocks,
  isChartExportBlock,
  joinExportBlocks,
  type ExportOptions,
  type ExportSpecial,
} from "./exportText";
import type { Profile } from "./storage";

// 虛構的人：2001-06-16 10:00，赤道附近的整數經緯度
const PROFILE: Profile = {
  id: "fixture",
  label: "測試盤",
  placeName: "虛構地點",
  birth: { localDateTime: "2001-06-16T10:00", timePrecision: "exact", tzId: "Asia/Singapore", latitude: 1, longitude: 104 },
  createdAt: 0,
  updatedAt: 0,
};
const OPTIONS: ExportOptions = { includeBirth: false, now: Date.UTC(2030, 0, 1), dashaSystem: "vimshottari", dashaStart: "moon" };

let eph: Ephemeris;
let chart: ChartFacts;
let special: ExportSpecial;
beforeAll(async () => {
  eph = await createSwissEphemeris();
  chart = computeChart(PROFILE.birth, { ayanamsa: "lahiri", node: "true" }, eph);
  const astro = await createSpecialAstro();
  const { latitude, longitude } = PROFILE.birth;
  special = {
    upagrahas: chartUpagrahas(chart, latitude, longitude, "center", "eightfold", astro),
    points: chartSpecialPoints(chart, latitude, longitude, "center", astro),
  };
});

describe("buildExportBlocks", () => {
  it("每張分盤各一塊，代號不重複，每塊第一行是標題", () => {
    const blocks = buildExportBlocks(PROFILE, chart, OPTIONS);
    const ids = blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of VARGA_NUMBERS) expect(ids).toContain(`varga-${n}`);
    for (const id of ["intro", "moon", "varga-summary", "precise", "karakas", "friendship", "arudha", "ashtakavarga", "yogas", "dasha", "nadiamsa"]) {
      expect(ids).toContain(id);
    }
    for (const b of blocks) expect(b.text.split("\n")[0]).toBe(`=== ${b.title} ===`);
  });

  it("預設勾選的區塊都存在", () => {
    const ids = buildExportBlocks(PROFILE, chart, OPTIONS).map((b) => b.id);
    for (const id of DEFAULT_EXPORT_BLOCKS) expect(ids).toContain(id);
  });

  it("沒有勾「包含出生資料」時，全文不出現出生日期、地點與經緯度", () => {
    const all = buildExportBlocks(PROFILE, chart, OPTIONS)
      .map((b) => b.text)
      .join("\n");
    expect(all).not.toContain("2001-06-16");
    expect(all).not.toContain("虛構地點");
    expect(all).not.toContain("104.0000");
    expect(all).toContain("出生資料：匯出時選擇不包含");
    // 歲差的數值會隨出生日期變，不勾選時只寫名稱
    const ayanamsaLine = all.split("\n").find((line) => line.startsWith("歲差："))!;
    expect(ayanamsaLine).not.toMatch(/\d/);
  });

  it("勾了才寫出出生資料", () => {
    const intro = buildExportBlocks(PROFILE, chart, { ...OPTIONS, includeBirth: true })[0].text;
    expect(intro).toContain("2001-06-16 10:00");
    expect(intro).toContain("虛構地點");
    expect(intro.split("\n").find((line) => line.startsWith("歲差："))).toMatch(/\d+°\d+′\d+″/);
  });

  it("D1 一列一顆星：上升、九曜，加天王、海王、冥王", () => {
    const d1 = buildExportBlocks(PROFILE, chart, OPTIONS).find((b) => b.id === "varga-1")!;
    // 標題、欄名、上升、九曜、三顆外行星
    expect(d1.text.split("\n")).toHaveLength(15);
    expect(d1.text).toContain("冥王星 (Pl)");
    expect(d1.text).toContain("上升 (As)");
    expect(d1.text).toContain("太陽 (Su)");
  });

  it("八分點的總點數是 337", () => {
    const av = buildExportBlocks(PROFILE, chart, OPTIONS).find((b) => b.id === "ashtakavarga")!;
    expect(av.text.split("\n").at(-1)!.endsWith("| 337")).toBe(true);
  });

  it("大運表只列出生之後的段落，並標出現在走到哪一段", () => {
    const dasha = buildExportBlocks(PROFILE, chart, OPTIONS).find((b) => b.id === "dasha")!;
    const rows = dasha.text.split("\n").slice(3);
    expect(rows.length).toBeGreaterThan(50);
    expect(rows.filter((r) => r.endsWith("| ←"))).toHaveLength(1);
    expect(rows[0]).toContain("| 出生時 |");
    const withBirth = buildExportBlocks(PROFILE, chart, { ...OPTIONS, includeBirth: true }).find((b) => b.id === "dasha")!;
    expect(withBirth.text.split("\n")[3]).toContain("2001-06-16");
  });

  it("星座大運也能匯出", () => {
    const dasha = buildExportBlocks(PROFILE, chart, { ...OPTIONS, dashaSystem: "narayana" }).find((b) => b.id === "dasha")!;
    expect(dasha.title).toContain("Narayana");
    expect(dasha.text.split("\n").length).toBeGreaterThan(20);
  });

  it("出生時間不明：沒有上升的區塊不出現，其餘照常", () => {
    const unknown = computeChart({ ...PROFILE.birth, timePrecision: "unknown" }, { ayanamsa: "lahiri", node: "true" }, eph);
    const ids = buildExportBlocks(PROFILE, unknown, OPTIONS).map((b) => b.id);
    expect(ids).not.toContain("arudha");
    expect(ids).not.toContain("ashtakavarga");
    expect(ids).toContain("varga-9");
  });
});

describe("七十七塊", () => {
  it("有上升的命盤共七十七塊，代號不重複，前二十七塊是基本資料與各盤", () => {
    const blocks = buildExportBlocks(PROFILE, chart, OPTIONS);
    const ids = blocks.map((b) => b.id);

    expect(blocks).toHaveLength(77);
    expect(new Set(ids).size).toBe(77);
    expect(ids[0]).toBe("intro");
    expect(ids.slice(1, 25)).toEqual(VARGA_NUMBERS.map((n) => `varga-${n}`));
    expect(ids.slice(25, 34)).toEqual(["moon", "bhava", "friendship", "arudha", "yogas", "karakas", "ashtakavarga", "dasha", "shadbala"]);
    expect(ids.at(-1)).toBe("varga-karakas");
  });

  it("每一塊都以自己的標題開頭，而且有內容", () => {
    for (const b of buildExportBlocks(PROFILE, chart, { ...OPTIONS, special })) {
      expect(b.text.startsWith(`=== ${b.title} ===\n`)).toBe(true);
      expect(b.text.length).toBeGreaterThan(b.title.length + 12);
    }
  });

  it("不勾出生資料時，任何一塊都不寫出生日期、地點或經緯度", () => {
    const text = buildExportBlocks(PROFILE, chart, { ...OPTIONS, special }).map((b) => b.text).join("\n");

    expect(text).not.toContain("2001-06-16");
    expect(text).not.toContain("虛構地點");
    expect(text).not.toContain("Asia/Singapore");
    expect(text).not.toMatch(/日出：\d/);
  });

  it("出生時間不明時不丟例外，分盤區塊照常", () => {
    const unknown = computeChart({ ...PROFILE.birth, timePrecision: "unknown" }, { ayanamsa: "lahiri", node: "true" }, eph);

    const blocks = buildExportBlocks(PROFILE, unknown, OPTIONS);

    expect(blocks.map((b) => b.id)).toContain("varga-150");
    expect(new Set(blocks.map((b) => b.id)).size).toBe(blocks.length);
  });

  it("分盤區塊列出星宿與 Pada，也列出三顆外行星", () => {
    const d9 = buildExportBlocks(PROFILE, chart, OPTIONS).find((b) => b.id === "varga-9")!.text.split("\n");

    expect(d9[1]).toBe("星體 | 星座 | 度數 | 宮位 | 星宿 | Pada");
    expect(d9).toHaveLength(15);
    expect(d9.at(-1)!.startsWith("冥王星 (Pl) | ")).toBe(true);
  });
});

describe("虛星與特殊點", () => {
  const rowsAfter = (text: string, heading: string) => {
    const lines = text.split("\n");
    const start = lines.findIndex((line) => line.startsWith(heading));
    const end = lines.findIndex((line, index) => index > start && line === "");
    return lines.slice(start + 2, end < 0 ? undefined : end);
  };

  it("有日出資料時，每張分盤都列出十一個虛星與三十七個特殊點", () => {
    const blocks = buildExportBlocks(PROFILE, chart, { ...OPTIONS, special });

    for (const id of ["varga-1", "varga-9", "varga-150"]) {
      const text = blocks.find((b) => b.id === id)!.text;
      expect(rowsAfter(text, "虛星")).toHaveLength(11);
      expect(rowsAfter(text, "特殊點")).toHaveLength(37);
    }
  });

  it("分盤裡的虛星位置和本命盤不同，是換算過的", () => {
    const blocks = buildExportBlocks(PROFILE, chart, { ...OPTIONS, special });

    const d1 = rowsAfter(blocks.find((b) => b.id === "varga-1")!.text, "虛星");
    const d9 = rowsAfter(blocks.find((b) => b.id === "varga-9")!.text, "虛星");

    expect(d1[0].startsWith("Dhuma | ")).toBe(true);
    expect(d9[0].startsWith("Dhuma | ")).toBe(true);
    expect(d9).not.toEqual(d1);
  });

  it("沒有日出資料時不列這兩段，並在基本資料裡說明", () => {
    const blocks = buildExportBlocks(PROFILE, chart, OPTIONS);

    expect(blocks.find((b) => b.id === "varga-1")!.text).not.toContain("虛星");
    expect(blocks[0].text).toContain("虛星與特殊點：這次沒有算出");
    expect(buildExportBlocks(PROFILE, chart, { ...OPTIONS, special })[0].text).not.toContain("這次沒有算出");
  });
});

describe("基本資料裡的 Panchang", () => {
  it("列出五項曆法要素；日出日落只在勾選出生資料時才寫", () => {
    const hidden = buildExportBlocks(PROFILE, chart, OPTIONS)[0].text;
    const shown = buildExportBlocks(PROFILE, chart, { ...OPTIONS, includeBirth: true })[0].text;

    expect(hidden).toMatch(/Panchang：Vara .+；Tithi .+；Nakshatra .+；Nitya Yoga .+；Karana .+/);
    expect(hidden).not.toContain("日出：");
    expect(shown).toMatch(/日出：\d{2}:\d{2}/);
  });
});

describe("快速勾選", () => {
  it("常用是十一塊，僅技法是其中七塊，而且都存在", () => {
    const ids = buildExportBlocks(PROFILE, chart, OPTIONS).map((b) => b.id);

    expect(COMMON_EXPORT_BLOCKS).toHaveLength(11);
    expect(TECHNIQUE_EXPORT_BLOCKS).toHaveLength(7);
    for (const id of COMMON_EXPORT_BLOCKS) expect(ids).toContain(id);
    for (const id of TECHNIQUE_EXPORT_BLOCKS) expect(COMMON_EXPORT_BLOCKS).toContain(id);
  });

  it("全部分盤包含基本資料、二十四張分盤、月亮盤與 Bhava 盤", () => {
    const ids = buildExportBlocks(PROFILE, chart, OPTIONS).map((b) => b.id);

    expect(ids.filter(isChartExportBlock)).toHaveLength(27);
    expect(isChartExportBlock("varga-summary")).toBe(false);
    expect(isChartExportBlock("varga-karakas")).toBe(false);
  });
});

describe("joinExportBlocks", () => {
  it("只接勾選的區塊，順序照原本的排列", () => {
    const blocks = buildExportBlocks(PROFILE, chart, OPTIONS);
    const text = joinExportBlocks(blocks, new Set(["yogas", "intro"]));
    expect(text.indexOf("=== 基本資料與計算設定 ===")).toBe(0);
    expect(text).toContain("=== Yoga (D1) ===");
    expect(text).not.toContain("=== 分盤 D9");
    expect(joinExportBlocks(blocks, new Set())).toBe("");
  });
});
