// SPDX-License-Identifier: AGPL-3.0-only
// 測試用的是虛構的出生資料。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "@/core/chart";
import { createSwissEphemeris } from "@/core/swissEphemeris";
import { DEFAULT_SETTINGS, type ChartFacts } from "@/core/types";
import { YOGA_CATEGORIES, YOGA_META, YOGA_RULE_IDS, YOGA_SOURCES } from "@/core/yoga";
import {
  DEFAULT_YOGA_FILTER,
  YOGA_CATEGORY_LABEL,
  YOGA_SOURCE_LABEL,
  YOGA_SOURCE_NOTE,
  filterYogas,
  involvedText,
  yogaGrahasInVarga,
  yogasOf,
} from "./yogaView";
import { YOGA_TEXT } from "./yogaText";

let chart: ChartFacts;
beforeAll(async () => {
  const eph = await createSwissEphemeris();
  chart = computeChart(
    { localDateTime: "1995-07-15T10:00", timePrecision: "exact", tzId: "Asia/Taipei", latitude: 25, longitude: 121.5 },
    DEFAULT_SETTINGS,
    eph,
  );
});

describe("規則的名稱與分類", () => {
  it("每條規則都有顯示文字、分類與出處的名稱", () => {
    for (const id of YOGA_RULE_IDS) {
      expect(YOGA_TEXT[id], id).toBeDefined();
      expect(YOGA_TEXT[id].name.length, id).toBeGreaterThan(0);
      expect(YOGA_TEXT[id].condition.length, id).toBeGreaterThan(0);
    }
    for (const c of YOGA_CATEGORIES) expect(YOGA_CATEGORY_LABEL[c]).toBeTruthy();
    for (const s of YOGA_SOURCES) {
      expect(YOGA_SOURCE_LABEL[s]).toBeTruthy();
      expect(YOGA_SOURCE_NOTE[s]).toBeTruthy();
    }
  });
});

describe("yogasOf", () => {
  it("本命 D1 的結果和命盤裡算好的一樣", () => {
    const now = yogasOf(chart, 1, "threshold");
    expect(now.map((y) => [y.rule, y.matched])).toEqual(chart.yogas.map((y) => [y.rule, y.matched]));
    expect(now).toHaveLength(YOGA_RULE_IDS.length);
  });

  it("分盤：星座與宮位換成分盤裡的位置，逆行與燃燒沿用本命", () => {
    expect(yogaGrahasInVarga(chart, 1).grahas).toBe(chart.grahas);
    const d9 = yogaGrahasInVarga(chart, 9);
    expect(d9.lagnaRashi).toBe(chart.lagna!.navamsaRashi);
    d9.grahas.forEach((g, i) => {
      const natal = chart.grahas[i];
      expect(g.id).toBe(natal.id);
      expect(g.rashi).toBe(natal.navamsaRashi);
      expect(g.house).toBe(((g.rashi - d9.lagnaRashi! + 12) % 12) + 1);
      expect(g.retrograde).toBe(natal.retrograde);
      expect(g.combust).toBe(natal.combust);
    });
    expect(yogasOf(chart, 9, "threshold")).toHaveLength(YOGA_RULE_IDS.length);
  });
});

describe("filterYogas", () => {
  it("預設只留成立的；成立與未成立合起來就是全部", () => {
    const all = yogasOf(chart, 1, "threshold");
    const matched = filterYogas(all, DEFAULT_YOGA_FILTER);
    const unmatched = filterYogas(all, { ...DEFAULT_YOGA_FILTER, status: "unmatched" });
    expect(matched.every((y) => y.matched)).toBe(true);
    expect(unmatched.every((y) => !y.matched)).toBe(true);
    expect(matched.length + unmatched.length).toBe(all.length);
    expect(filterYogas(all, { ...DEFAULT_YOGA_FILTER, status: "all" })).toHaveLength(all.length);
  });

  it("分類、出處、星體與搜尋", () => {
    const all = yogasOf(chart, 1, "threshold");
    const everything = { ...DEFAULT_YOGA_FILTER, status: "all" as const };
    const nabhasa = filterYogas(all, { ...everything, category: "nabhasa" });
    expect(nabhasa).toHaveLength(21);
    expect(nabhasa.every((y) => YOGA_META[y.rule].category === "nabhasa")).toBe(true);
    const textbook = filterYogas(all, { ...everything, source: "textbook" });
    expect(textbook.length).toBeGreaterThan(0);
    expect(textbook.every((y) => YOGA_META[y.rule].source === "textbook")).toBe(true);
    const rahu = filterYogas(all, { ...everything, graha: "rahu" });
    expect(rahu.map((y) => y.rule)).toContain("kala_sarpa");
    expect(rahu.every((y) => y.involved?.includes("rahu"))).toBe(true);
    expect(filterYogas(all, { ...everything, query: "  gajakesari " }).map((y) => y.rule)).toEqual(["gajakesari"]);
    expect(filterYogas(all, { ...everything, query: "不存在的名稱" })).toHaveLength(0);
  });

  it("檢查的星體寫成中文", () => {
    const gajakesari = yogasOf(chart, 1, "threshold").find((y) => y.rule === "gajakesari")!;
    expect(involvedText(gajakesari)).toBe("月亮、木星");
    expect(involvedText({ rule: "x", matched: false, because: [], notes: [] })).toBe("");
  });
});
