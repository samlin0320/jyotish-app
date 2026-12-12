// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { DASHA_YEAR_DAYS, DAY_MS, NAKSHATRA_SPAN, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS } from "./constants";
import { activeDashaPath, vimshottari } from "./dasha";
import type { DashaPeriod } from "./types";

const YEAR = DASHA_YEAR_DAYS * DAY_MS;
const BIRTH = Date.UTC(1990, 4, 15, 0, 30);

function checkContiguous(periods: DashaPeriod[]) {
  for (let i = 1; i < periods.length; i++) {
    expect(Math.abs(periods[i].start - periods[i - 1].end)).toBeLessThan(1);
  }
  for (const p of periods) {
    if (p.children.length) {
      expect(p.children).toHaveLength(9);
      expect(Math.abs(p.children[0].start - p.start)).toBeLessThan(1);
      expect(p.children[8].end).toBe(p.end);
      expect(p.children[0].lord).toBe(p.lord); // 每一層都從上層的主星開始
      checkContiguous(p.children);
    }
  }
}

describe("Vimshottari Dasha", () => {
  it("年數合計 120", () => {
    expect(Object.values(VIMSHOTTARI_YEARS).reduce((a, b) => a + b, 0)).toBe(120);
  });

  it("九段 Mahadasha 總長 120 年，各層首尾相接", () => {
    const periods = vimshottari(100, BIRTH, 3);
    expect(periods).toHaveLength(9);
    expect((periods[8].end - periods[0].start) / YEAR).toBeCloseTo(120, 9);
    checkContiguous(periods);
    expect(periods[0].children[0].children).toHaveLength(9);
    expect(periods[0].children[0].children[0].children).toHaveLength(0);
  });

  it("月亮在宿的起點：第一段從出生時刻開始，主星為宿主", () => {
    const periods = vimshottari(0, BIRTH); // Ashwini 0°，宿主 Ketu
    expect(periods[0].lord).toBe("ketu");
    expect(Math.abs(periods[0].start - BIRTH)).toBeLessThan(1);
    expect((periods[0].end - BIRTH) / YEAR).toBeCloseTo(7, 9);
    expect(periods.map((p) => p.lord)).toEqual(VIMSHOTTARI_ORDER);
  });

  it("月亮走到宿的中點：起運餘額為一半", () => {
    const moon = 3 * NAKSHATRA_SPAN + NAKSHATRA_SPAN / 2; // Rohini 中點，宿主月亮（10 年）
    const periods = vimshottari(moon, BIRTH);
    expect(periods[0].lord).toBe("moon");
    expect((periods[0].end - BIRTH) / YEAR).toBeCloseTo(5, 9);
    expect((BIRTH - periods[0].start) / YEAR).toBeCloseTo(5, 9);
  });

  it("Antardasha 的長度等於兩個主星年數相乘除以 120", () => {
    const periods = vimshottari(0, BIRTH);
    const venus = periods[1];
    expect(venus.lord).toBe("venus");
    const venusSun = venus.children.find((c) => c.lord === "sun")!;
    expect((venusSun.end - venusSun.start) / YEAR).toBeCloseTo((20 * 6) / 120, 9);
  });

  it("找出指定時刻所在的三層", () => {
    const periods = vimshottari(0, BIRTH);
    const path = activeDashaPath(periods, BIRTH + 8 * YEAR); // 出生後第 8 年：Ketu 7 年已過，進入金星第 1 年
    expect(path.map((p) => p.level)).toEqual([1, 2, 3]);
    expect(path[0].lord).toBe("venus");
    expect(path[1].lord).toBe("venus");
    expect(activeDashaPath(periods, BIRTH - 1)).toHaveLength(0);
  });
});
