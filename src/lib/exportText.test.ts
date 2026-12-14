// SPDX-License-Identifier: AGPL-3.0-only
// 純文字匯出：用虛構的出生資料，檢查區塊的組成、勾選與隱私開關。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import type { Ephemeris } from "@/core/ephemeris";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import type { ChartFacts } from "@/core/types";
import { VARGA_NUMBERS } from "@/core/varga";
import { DEFAULT_EXPORT_BLOCKS, buildExportBlocks, joinExportBlocks, type ExportOptions } from "./exportText";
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
beforeAll(async () => {
  eph = await createSwissEphemeris();
  chart = computeChart(PROFILE.birth, { ayanamsa: "lahiri", node: "true" }, eph);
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

  it("D1 一列一顆星：上升加九曜", () => {
    const d1 = buildExportBlocks(PROFILE, chart, OPTIONS).find((b) => b.id === "varga-1")!;
    // 標題、欄名、上升、九曜
    expect(d1.text.split("\n")).toHaveLength(12);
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
