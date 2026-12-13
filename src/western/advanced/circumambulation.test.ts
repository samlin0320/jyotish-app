// SPDX-License-Identifier: AGPL-3.0-only
// 繞行的測試。上升表有幾個可以獨立查證的性質：赤道上的上升時間等於赤經差、
// 十二星座相加等於一圈、一個星座與它對面的星座相加等於赤道上該段的兩倍。
// 出生資料都是虛構的。
import { describe, expect, it } from "vitest";
import { EGYPTIAN_TERMS } from "@/western/classical/dignities";
import {
  ascensionalArc,
  boundStarts,
  circumambulation,
  obliqueAscensionOf,
  risingTimes,
  signRisingTime,
} from "./circumambulation";
import { NAIBOD_DEGREES_PER_YEAR } from "./primaryDirections";

/** 虛構的黃赤交角，接近 2000 年的實際值 */
const OBLIQUITY = 23.4393;

describe("上升表", () => {
  // 赤道上沒有上升差，斜上升就是赤經，所以牡羊座的上升時間等於黃經 30° 的赤經。
  // tan(RA) = cos ε · tan(λ) → RA(30°) = 27.91°，這是文獻裡查得到的數字。
  it("赤道上牡羊座的上升時間是 27.91 度", () => {
    const expected = (Math.atan2(Math.cos((OBLIQUITY * Math.PI) / 180) * Math.tan(Math.PI / 6), 1) * 180) / Math.PI;
    expect(expected).toBeCloseTo(27.91, 2);
    expect(signRisingTime(0, 0, OBLIQUITY)).toBeCloseTo(expected, 10);
  });

  it("十二星座的上升時間加起來是一整圈", () => {
    for (const latitude of [0, 25, 40, -35, 55]) {
      const total = risingTimes(latitude, OBLIQUITY).reduce((sum, t) => sum! + t!, 0)!;
      expect(total).toBeCloseTo(360, 8);
    }
  });

  // OA(λ) = RA(λ) − AD(λ)，而 λ+180 的赤經加 180、上升差變號，
  // 所以一個星座與它對面星座的上升時間相加，等於赤道上同一段的兩倍。
  it("一個星座與對面星座的上升時間相加等於赤道上的兩倍", () => {
    for (const latitude of [25, 48, -33]) {
      for (let sign = 0; sign < 6; sign += 1) {
        const here = signRisingTime(sign, latitude, OBLIQUITY)!;
        const opposite = signRisingTime(sign + 6, latitude, OBLIQUITY)!;
        const onEquator = signRisingTime(sign, 0, OBLIQUITY)!;
        expect(here + opposite).toBeCloseTo(2 * onEquator, 8);
      }
    }
  });

  // 牡羊 0° 與天秤 0° 都在赤道上，上升差為 0，所以這半圈在任何緯度都剛好 180°。
  it("牡羊到處女這半圈在任何緯度都是 180 度", () => {
    for (const latitude of [0, 25, 40, -55]) {
      const times = risingTimes(latitude, OBLIQUITY) as number[];
      expect(times.slice(0, 6).reduce((a, b) => a + b, 0)).toBeCloseTo(180, 8);
    }
  });

  // 真正的長短上升是以「至點」分界，不是以分點分界：
  // 北半球摩羯到雙子是短上升，巨蟹到射手是長上升。
  it("北半球摩羯到雙子是短上升，巨蟹到射手是長上升", () => {
    const times = risingTimes(40, OBLIQUITY) as number[];
    const short = [9, 10, 11, 0, 1, 2].reduce((sum, i) => sum + times[i], 0);
    const long = [3, 4, 5, 6, 7, 8].reduce((sum, i) => sum + times[i], 0);
    expect(short).toBeLessThan(180);
    expect(long).toBeGreaterThan(180);
    expect(short + long).toBeCloseTo(360, 8);
    // 短上升那半圈等於 180° 減去兩倍的至點上升差
    const ad = (Math.asin(Math.tan((40 * Math.PI) / 180) * Math.tan((OBLIQUITY * Math.PI) / 180)) * 180) / Math.PI;
    expect(short).toBeCloseTo(180 - 2 * ad, 8);
  });

  it("南半球剛好相反", () => {
    const times = risingTimes(-40, OBLIQUITY) as number[];
    expect([9, 10, 11, 0, 1, 2].reduce((sum, i) => sum + times[i], 0)).toBeGreaterThan(180);
  });

  it("走到自己身上的上升弧是 0", () => {
    expect(ascensionalArc(123.456, 123.456, 35, OBLIQUITY)).toBeCloseTo(0, 10);
  });

  it("超過極圈的緯度算不出上升弧", () => {
    expect(obliqueAscensionOf(90, 80, OBLIQUITY)).toBeNull();
    expect(ascensionalArc(0, 90, 80, OBLIQUITY)).toBeNull();
  });
});

describe("埃及界的起點", () => {
  it("整圈剛好 60 段，而且依黃經遞增", () => {
    const starts = boundStarts();
    expect(starts).toHaveLength(60);
    expect(EGYPTIAN_TERMS.flat()).toHaveLength(60);
    for (let i = 1; i < starts.length; i += 1) {
      expect(starts[i].longitude).toBeGreaterThan(starts[i - 1].longitude);
    }
    expect(starts[0].longitude).toBe(0);
  });
});

describe("繞行", () => {
  const options = { latitude: 24.1477, obliquity: OBLIQUITY, key: "ptolemy" as const, maxAge: 120 };

  it("第一段是指示星當下所在的界，從 0 歲起算", () => {
    // 牡羊 8° 落在金星界（6°–12°）
    const periods = circumambulation(8, options);
    expect(periods[0].ruler).toBe("venus");
    expect(periods[0].startAge).toBe(0);
    expect(periods[0].fromLongitude).toBeCloseTo(8, 10);
    expect(periods[0].toLongitude).toBeCloseTo(12, 10);
  });

  it("每一段接著上一段，年歲連續而且遞增", () => {
    const periods = circumambulation(187.5, options);
    expect(periods.length).toBeGreaterThan(5);
    for (let i = 1; i < periods.length; i += 1) {
      expect(periods[i].startAge).toBeCloseTo(periods[i - 1].endAge, 9);
      expect(periods[i].fromLongitude).toBeCloseTo(periods[i - 1].toLongitude, 9);
      expect(periods[i].endAge).toBeGreaterThan(periods[i].startAge);
    }
  });

  it("不會超出年齡上限", () => {
    for (const maxAge of [30, 90, 120]) {
      const periods = circumambulation(42, { ...options, maxAge });
      expect(periods.at(-1)!.startAge).toBeLessThanOrEqual(maxAge);
    }
  });

  // 托勒密鑰匙是一度一年，所以累積上升弧的度數就是年歲。
  it("托勒密鑰匙下，累積上升弧的度數就是年歲", () => {
    const periods = circumambulation(200, options);
    for (const p of periods) expect(p.startAge).toBeCloseTo(p.arc, 10);
  });

  it("奈波德鑰匙下，同一段界來得比托勒密早一點", () => {
    const ptolemy = circumambulation(200, options);
    const naibod = circumambulation(200, { ...options, key: "naibod" });
    expect(NAIBOD_DEGREES_PER_YEAR).toBeLessThan(1);
    for (let i = 1; i < Math.min(5, ptolemy.length); i += 1) {
      expect(naibod[i].startAge).toBeGreaterThan(ptolemy[i].startAge);
      expect(naibod[i].ruler).toBe(ptolemy[i].ruler);
    }
  });

  it("極區算不出繞行", () => {
    expect(circumambulation(100, { ...options, latitude: 75 })).toEqual([]);
  });
});
