// SPDX-License-Identifier: AGPL-3.0-only
// 特殊點的手算案例。數字全部是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "../chart";
import type { Ephemeris } from "../ephemeris";
import { createSwissEphemeris } from "../swissEphemeris";
import { utcToJulianDay } from "../time";
import type { ChartSettings } from "../types";
import { vargaMethodsOf, vargaPositionWith } from "../vargaMethods";
import { angularDistance, norm360, rashiOf } from "../zodiac";
import { chartSpecialPoints, chartUpagrahas, periodFractionOf, specialPointsInVarga, upagrahasInVarga } from "./specialChart";
import {
  SAVAYAVA_GHATI_SPAN,
  SAVAYAVA_HORA_SPAN,
  bhriguBindu,
  computeSpecialPoints,
  induLagnaRashi,
  movingLagna,
  pranapadaLagna,
  savayavaLagna,
  sreeLagna,
  varnadaRashi,
  type SpecialPointsInput,
} from "./specialPoints";
import { createSpecialAstro, findDayContext, type SpecialAstro } from "./specialSunrise";
import type { UpagrahaItem } from "./upagraha";

// 星座代號：0 牡羊、1 金牛、2 雙子、3 巨蟹、4 獅子、5 處女、6 天秤、7 天蠍、8 射手、9 摩羯、10 水瓶、11 雙魚

describe("由日出推進的上升點", () => {
  it("日出時太陽在 10°，出生在日出後 100 分鐘", () => {
    expect(movingLagna(10, 100, 0.25)).toBeCloseTo(35, 9); // Bhava：100 ÷ 4 = 25°
    expect(movingLagna(10, 100, 0.5)).toBeCloseTo(60, 9); // Hora：100 ÷ 2 = 50°
    expect(movingLagna(10, 100, 1.25)).toBeCloseTo(135, 9); // Ghati：125°
    expect(movingLagna(10, 100, 75)).toBeCloseTo(310, 9); // Vighati：7500° = 20 圈又 300°
  });

  it("速率就是名稱的定義：2 小時、1 小時、24 分鐘、24 秒各走一個星座", () => {
    expect(movingLagna(0, 120, 0.25)).toBeCloseTo(30, 9);
    expect(movingLagna(0, 60, 0.5)).toBeCloseTo(30, 9);
    expect(movingLagna(0, 24, 1.25)).toBeCloseTo(30, 9);
    expect(movingLagna(0, 0.4, 75)).toBeCloseTo(30, 9);
  });

  it("剛好在日出時出生：全部等於日出時的太陽黃經", () => {
    for (const rate of [0.25, 0.5, 1.25, 75]) expect(movingLagna(123.4, 0, rate)).toBeCloseTo(123.4, 9);
  });
});

describe("Pranapada Lagna", () => {
  it("太陽在活動星座：不修正", () => {
    // 太陽牡羊 10°，日出後 6 分鐘（15 vighati）→ 加一個星座
    expect(pranapadaLagna(10, 6)).toBeCloseTo(40, 9);
  });
  it("太陽在固定星座：多加 240°", () => {
    // 太陽金牛 10°（40°），日出後 6 分鐘 → 40 + 30 + 240 = 310°
    expect(pranapadaLagna(40, 6)).toBeCloseTo(310, 9);
  });
  it("太陽在變動星座：多加 120°", () => {
    // 太陽雙子 10°（70°），日出後 12 分鐘 → 70 + 60 + 120 = 250°
    expect(pranapadaLagna(70, 12)).toBeCloseTo(250, 9);
  });
});

describe("Sree Lagna", () => {
  it("月亮在所在月宿走了四分之一：上升加 90°", () => {
    // 第 4 宿從 40° 到 53°20′；月亮在 43°20′，走了 1/4
    expect(sreeLagna(100, 43 + 20 / 60)).toBeCloseTo(190, 6);
  });
  it("月亮在月宿起點：等於上升；走到一半：在上升的正對面", () => {
    expect(sreeLagna(250, 0)).toBeCloseTo(250, 6);
    expect(sreeLagna(250, 13 + 20 / 60 + 6 + 40 / 60)).toBeCloseTo(70, 6);
  });
});

describe("Indu Lagna", () => {
  it("上升牡羊、月亮金牛", () => {
    // 牡羊的第九宮射手（木星 10）；金牛的第九宮摩羯（土星 1）；合計 11 → 從金牛數 11 到雙魚
    expect(induLagnaRashi(0, 1)).toBe(11);
  });
  it("上升處女、月亮巨蟹", () => {
    // 處女的第九宮金牛（金星 12）；巨蟹的第九宮雙魚（木星 10）；合計 22，除以 12 餘 10 → 從巨蟹數 10 到牡羊
    expect(induLagnaRashi(5, 3)).toBe(0);
  });
  it("餘數為 0 時當作 12", () => {
    // 上升與月亮都在獅子：第九宮牡羊（火星 6），合計 12 → 從獅子數 12 到巨蟹
    expect(induLagnaRashi(4, 4)).toBe(3);
  });
  it("上升與月亮同在巨蟹以外也只看兩個第九宮主", () => {
    // 上升摩羯：第九宮處女（水星 8）；月亮牡羊：第九宮射手（木星 10）；合計 18 餘 6 → 從牡羊數 6 到處女
    expect(induLagnaRashi(9, 0)).toBe(5);
  });
});

describe("Varnada Lagna", () => {
  it("上升與 Hora Lagna 同為偶數星座：相加，再從雙魚逆數", () => {
    // 上升處女（從雙魚逆數是 7）、Hora Lagna 雙魚（1）→ 8 → 從雙魚逆數 8 是獅子
    expect(varnadaRashi(5, 11)).toBe(4);
  });
  it("同為奇數星座：相加，再從牡羊順數", () => {
    // 上升天秤（7）、Hora Lagna 牡羊（1）→ 8 → 天蠍
    expect(varnadaRashi(6, 0)).toBe(7);
    // 上升射手（9）、Hora Lagna 雙子（3）→ 12 → 雙魚
    expect(varnadaRashi(8, 2)).toBe(11);
  });
  it("相加超過 12 時扣掉 12", () => {
    // 上升天蠍（逆數 5）、Hora Lagna 金牛（逆數 11）→ 16 → 4 → 從雙魚逆數 4 是射手
    expect(varnadaRashi(7, 1)).toBe(8);
    // 上升水瓶（順數 11）、Hora Lagna 獅子（順數 5）→ 16 → 4 → 巨蟹
    expect(varnadaRashi(10, 4)).toBe(3);
  });
  it("一奇一偶：相減", () => {
    // 上升牡羊（1）、Hora Lagna 金牛（逆數 11）→ 10 → 從牡羊順數 10 是摩羯
    expect(varnadaRashi(0, 1)).toBe(9);
    // 上升金牛（逆數 11）、Hora Lagna 牡羊（1）→ 10 → 從雙魚逆數 10 是雙子
    expect(varnadaRashi(1, 0)).toBe(2);
  });
  it("相減為 0 時當作 12", () => {
    // 上升牡羊（1）、Hora Lagna 雙魚（逆數 1）→ 0 → 12 → 雙魚
    expect(varnadaRashi(0, 11)).toBe(11);
  });
});

describe("Bhrigu Bindu", () => {
  it("Rahu 到月亮順行方向的中點", () => {
    expect(bhriguBindu(100, 200)).toBeCloseTo(150, 9);
    // Rahu 300°、月亮 20°：順行 80°，中點 340°
    expect(bhriguBindu(300, 20)).toBeCloseTo(340, 9);
    // Rahu 20°、月亮 300°：順行 280°，中點 160°（不是較短那一側的 340°）
    expect(bhriguBindu(20, 300)).toBeCloseTo(160, 9);
  });
});

describe("computeSpecialPoints：整組（虛構）", () => {
  const input: SpecialPointsInput = {
    lagna: 10,
    sun: 20,
    moon: 30,
    mars: 40,
    jupiter: 50,
    venus: 60,
    rahu: 70,
    sunAtSunrise: 19.75,
    minutesSinceSunrise: 100,
    gulika: 80,
  };
  const points = computeSpecialPoints(input);
  const lon = Object.fromEntries(points.map((p) => [p.key, p.longitude]));

  it("共 35 項，順序是特殊上升、Varnada、Bhrigu Bindu、各 Sphuta、Kunda、Yogi、Avayogi", () => {
    expect(points).toHaveLength(35);
    expect(points.slice(0, 7).map((p) => p.key)).toEqual([
      "bhavaLagna",
      "horaLagna",
      "ghatiLagna",
      "vighatiLagna",
      "pranapada",
      "sreeLagna",
      "induLagna",
    ]);
    expect(points.slice(7, 19).map((p) => p.key)).toEqual(Array.from({ length: 12 }, (_, i) => `v${i + 1}`));
    expect(points.slice(19).map((p) => p.key)).toEqual([
      "bhriguBindu",
      "pranaSphuta",
      "dehaSphuta",
      "mrityuSphuta",
      "sookshmaTriSphuta",
      "tithiSphuta",
      "yogaSphuta",
      "rahuTithiSphuta",
      "kshetraSphuta",
      "beejaSphuta",
      "triSphuta",
      "chatusSphuta",
      "panchaSphuta",
      "kunda",
      "yogi",
      "avayogi",
    ]);
    for (const p of points) {
      expect(p.longitude).toBeGreaterThanOrEqual(0);
      expect(p.longitude).toBeLessThan(360);
    }
  });

  it("特殊上升點", () => {
    expect(lon.bhavaLagna).toBeCloseTo(44.75, 9); // 19.75 + 25
    expect(lon.horaLagna).toBeCloseTo(69.75, 9); // 19.75 + 50
    expect(lon.ghatiLagna).toBeCloseTo(144.75, 9); // 19.75 + 125
    expect(lon.vighatiLagna).toBeCloseTo(319.75, 9); // 19.75 + 7500 − 7200
    expect(lon.pranapada).toBeCloseTo(159.75, 9); // 太陽牡羊（活動）：19.75 + 500 − 360
    // 月亮 30°：第 3 宿從 26°40′ 起，走了 3°20′，佔 1/4 → 上升 10° + 90°
    expect(lon.sreeLagna).toBeCloseTo(100, 6);
    // 上升牡羊（第九宮主木星 10）、月亮金牛（第九宮主土星 1）→ 11 → 雙魚；度數沿用月亮的 0°
    expect(lon.induLagna).toBeCloseTo(330, 9);
  });

  it("Varnada：上升牡羊、Hora Lagna 在雙子，度數沿用上升的 10°", () => {
    // V1：牡羊（1）與雙子（3）同為奇數 → 4 → 巨蟹
    expect(lon.v1).toBeCloseTo(3 * 30 + 10, 9);
    // V2：金牛（逆數 11）與巨蟹（逆數 9）同為偶數 → 20 → 8 → 從雙魚逆數 8 是獅子
    expect(lon.v2).toBeCloseTo(4 * 30 + 10, 9);
    // V3：雙子（3）與獅子（5）→ 8 → 天蠍
    expect(lon.v3).toBeCloseTo(7 * 30 + 10, 9);
    // V7：天秤（7）與射手（9）→ 16 → 4 → 巨蟹
    expect(lon.v7).toBeCloseTo(3 * 30 + 10, 9);
    // V12：雙魚（逆數 1）與金牛（逆數 11）→ 12 → 從雙魚逆數 12 是牡羊
    expect(lon.v12).toBeCloseTo(10, 9);
  });

  it("Sphuta 與其他衍生點", () => {
    expect(lon.bhriguBindu).toBeCloseTo(230, 9); // Rahu 70° 順行到月亮 30° 是 320°，中點 70 + 160
    expect(lon.pranaSphuta).toBeCloseTo(130, 9); // 10 × 5 + 80
    expect(lon.dehaSphuta).toBeCloseTo(320, 9); // 30 × 8 + 80
    expect(lon.mrityuSphuta).toBeCloseTo(220, 9); // 80 × 7 + 20 − 360
    expect(lon.sookshmaTriSphuta).toBeCloseTo(310, 9); // 130 + 320 + 220 − 360
    expect(lon.tithiSphuta).toBeCloseTo(10, 9); // 30 − 20
    expect(lon.yogaSphuta).toBeCloseTo(50, 9); // 20 + 30
    expect(lon.rahuTithiSphuta).toBeCloseTo(50, 9); // 70 − 20
    expect(lon.kshetraSphuta).toBeCloseTo(120, 9); // 30 + 40 + 50
    expect(lon.beejaSphuta).toBeCloseTo(130, 9); // 20 + 60 + 50
    expect(lon.triSphuta).toBeCloseTo(120, 9); // 10 + 30 + 80
    expect(lon.chatusSphuta).toBeCloseTo(140, 9); // 120 + 20
    expect(lon.panchaSphuta).toBeCloseTo(210, 9); // 140 + 70
    expect(lon.kunda).toBeCloseTo(90, 9); // 10 × 81 = 810 − 720
    expect(lon.yogi).toBeCloseTo(143 + 20 / 60, 9); // 20 + 30 + 93°20′
    expect(lon.avayogi).toBeCloseTo(330, 9); // 143°20′ + 186°40′
  });

  it("沒有 Gulika 時，省略用到 Gulika 的七個 Sphuta，其餘不受影響", () => {
    const without = computeSpecialPoints({ ...input, gulika: null });
    expect(without).toHaveLength(28);
    const keys = without.map((p) => p.key);
    for (const key of ["pranaSphuta", "dehaSphuta", "mrityuSphuta", "sookshmaTriSphuta", "triSphuta", "chatusSphuta", "panchaSphuta"]) {
      expect(keys).not.toContain(key);
    }
    expect(without.find((p) => p.key === "kunda")!.longitude).toBeCloseTo(90, 9);
  });

  it("起算的太陽改用出生時的太陽（lagnaSun）：Bhava／Hora／Ghati／Vighati Lagna 改由它出發，時間仍是日出後的分鐘數；Pranapada 不動", () => {
    const moved = Object.fromEntries(computeSpecialPoints({ ...input, lagnaSun: 20 }).map((p) => [p.key, p.longitude]));
    expect(moved.bhavaLagna).toBeCloseTo(45, 9); // 20 + 25
    expect(moved.horaLagna).toBeCloseTo(70, 9); // 20 + 50
    expect(moved.ghatiLagna).toBeCloseTo(145, 9); // 20 + 125
    expect(moved.vighatiLagna).toBeCloseTo(320, 9); // 20 + 7500 − 7200
    expect(moved.pranapada).toBeCloseTo(lon.pranapada, 9);
    // 其餘各項都不變
    for (const key of Object.keys(lon)) {
      if (["bhavaLagna", "horaLagna", "ghatiLagna", "vighatiLagna"].includes(key)) continue;
      expect(moved[key]).toBeCloseTo(lon[key], 9);
    }
  });

  it("Varnada 用的 Hora Lagna 跟著 lagnaSun 走", () => {
    // lagnaSun 40.5 → Hora Lagna 90.5（巨蟹）。上升牡羊（奇，1）、巨蟹（偶，12 − 3 = 9）：一奇一偶相減得 8 → 從牡羊順數第 8 個是天蠍
    const moved = Object.fromEntries(computeSpecialPoints({ ...input, lagnaSun: 40.5 }).map((p) => [p.key, p.longitude]));
    expect(moved.horaLagna).toBeCloseTo(90.5, 9);
    expect(moved.v1).toBeCloseTo(7 * 30 + 10, 9);
    expect(lon.v1).toBeCloseTo(3 * 30 + 10, 9); // 原本是巨蟹
  });

  it("Pranapada 起算的太陽可以另外指定（pranapadaSun），修正量看的是它所在的星座", () => {
    // 45° 在金牛（固定）：45 + 500 + 240 − 720 = 65；日出時的太陽在牡羊（活動）不修正，兩者的修正量不同
    const moved = Object.fromEntries(computeSpecialPoints({ ...input, pranapadaSun: 45 }).map((p) => [p.key, p.longitude]));
    expect(moved.pranapada).toBeCloseTo(65, 9);
    expect(moved.bhavaLagna).toBeCloseTo(lon.bhavaLagna, 9);
    expect(moved.horaLagna).toBeCloseTo(lon.horaLagna, 9);
  });

  it("黃經相減為負或相加超過一圈時都會折回 0 到 360", () => {
    const wrapped = computeSpecialPoints({ ...input, sun: 350, moon: 5, rahu: 340, lagna: 359 });
    const w = Object.fromEntries(wrapped.map((p) => [p.key, p.longitude]));
    expect(w.tithiSphuta).toBeCloseTo(15, 9); // 5 − 350 + 360
    expect(w.yogaSphuta).toBeCloseTo(355, 9); // 350 + 5
    expect(w.rahuTithiSphuta).toBeCloseTo(350, 9); // 340 − 350 + 360
    expect(w.kunda).toBeCloseTo(279, 6); // 359 × 81 = 29079 − 80 × 360
  });
});

describe("specialPointsInVarga：把特殊點換到分盤（虛構）", () => {
  // 上升牡羊 12°；Hora Lagna = 19.75 + 100 × 0.5 = 69.75（雙子 9°45′）
  const LAGNA = 12;
  const natal = computeSpecialPoints({
    lagna: LAGNA,
    sun: 20,
    moon: 30,
    mars: 40,
    jupiter: 50,
    venus: 60,
    rahu: 70,
    sunAtSunrise: 19.75,
    minutesSinceSunrise: 100,
    gulika: 80,
  });
  const byKey = (points: typeof natal) => Object.fromEntries(points.map((p) => [p.key, p.longitude]));
  const others = (points: typeof natal) => points.filter((p) => p.group !== "varnada");

  it("D1：原樣回傳，兩種 Varnada 基準沒有差別", () => {
    for (const basis of ["current", "natal"] as const) {
      const view = specialPointsInVarga(natal, LAGNA, 1, undefined, basis);
      expect(view.lagnaRashi).toBe(0);
      expect(view.points).toEqual(natal);
    }
  });

  it("D9：Varnada 以外的點都是 D1 黃經乘 9 折回一圈，和 Varnada 基準無關；宮位從上升的 Navamsa（巨蟹）起算", () => {
    const current = specialPointsInVarga(natal, LAGNA, 9, undefined, "current");
    const projected = specialPointsInVarga(natal, LAGNA, 9, undefined, "natal");
    // 牡羊 12° 是牡羊的第 4 個 Navamsa → 巨蟹
    expect(current.lagnaRashi).toBe(3);
    expect(projected.lagnaRashi).toBe(3);
    expect(others(current.points)).toEqual(others(projected.points));
    for (const p of others(current.points)) {
      const source = natal.find((n) => n.key === p.key)!;
      expect(angularDistance(p.longitude, norm360(source.longitude * 9))).toBeLessThan(1e-6);
    }
    // Hora Lagna：雙子 9°45′ 是雙子的第 3 個 Navamsa → 射手 27°45′
    expect(byKey(current.points).horaLagna).toBeCloseTo(8 * 30 + 27.75, 6);
  });

  it("D9、current：用分盤的上升（巨蟹）與分盤的 Hora Lagna（射手）重算，度數是上升在 Navamsa 裡的 18°", () => {
    const lon = byKey(specialPointsInVarga(natal, LAGNA, 9, undefined, "current").points);
    // V1：巨蟹（逆數 9）與射手（順數 9）一奇一偶 → 相減為 0 當作 12 → 從雙魚逆數 12 是牡羊
    expect(lon.v1).toBeCloseTo(0 * 30 + 18, 6);
    // V2：獅子（5）與摩羯（逆數 3）→ 相減 2 → 從牡羊順數 2 是金牛
    expect(lon.v2).toBeCloseTo(1 * 30 + 18, 6);
    for (let k = 1; k <= 12; k++) expect(lon[`v${k}`] % 30).toBeCloseTo(18, 6);
  });

  it("D9、natal：把 D1 的 Varnada 黃經換到 Navamsa", () => {
    const d1 = byKey(natal);
    // D1 的 V1 在巨蟹 12°、V2 在獅子 12°
    expect(d1.v1).toBeCloseTo(3 * 30 + 12, 9);
    expect(d1.v2).toBeCloseTo(4 * 30 + 12, 9);
    const lon = byKey(specialPointsInVarga(natal, LAGNA, 9, undefined, "natal").points);
    // 巨蟹 12° 的 Navamsa 是天秤 18°；獅子 12° 的 Navamsa 是巨蟹 18°
    expect(lon.v1).toBeCloseTo(6 * 30 + 18, 6);
    expect(lon.v2).toBeCloseTo(3 * 30 + 18, 6);
  });

  it("basis 省略時是 current", () => {
    expect(specialPointsInVarga(natal, LAGNA, 9).points).toEqual(specialPointsInVarga(natal, LAGNA, 9, undefined, "current").points);
  });

  it("分盤選了別的算法：每個點、上升與重算 Varnada 用的 Hora Lagna 都改用那個算法", () => {
    const methods = vargaMethodsOf(2);
    expect(methods.length).toBeGreaterThan(1);
    const d1 = byKey(natal);
    for (const method of methods) {
      const at = (longitude: number) => vargaPositionWith(longitude, 2, method.id);
      const view = specialPointsInVarga(natal, LAGNA, 2, method.id, "current");
      const lon = byKey(view.points);
      expect(view.lagnaRashi).toBe(at(LAGNA).rashi);
      expect(lon.bhavaLagna).toBeCloseTo(at(d1.bhavaLagna).longitude, 9);
      expect(lon.v1).toBeCloseTo(varnadaRashi(at(LAGNA).rashi, at(d1.horaLagna).rashi) * 30 + at(LAGNA).degree, 9);
      const projected = byKey(specialPointsInVarga(natal, LAGNA, 2, method.id, "natal").points);
      expect(projected.v1).toBeCloseTo(at(d1.v1).longitude, 9);
    }
  });

  it("不會改動傳入的陣列與其中的點", () => {
    const snapshot = natal.map((p) => ({ ...p }));
    specialPointsInVarga(natal, LAGNA, 60, undefined, "current");
    expect(natal).toEqual(snapshot);
  });

  it("傳入的點裡沒有 Hora Lagna 時，current 也只能把 D1 的 Varnada 換到分盤", () => {
    const withoutHora = natal.filter((p) => p.key !== "horaLagna");
    expect(specialPointsInVarga(withoutHora, LAGNA, 9, undefined, "current").points).toEqual(
      specialPointsInVarga(withoutHora, LAGNA, 9, undefined, "natal").points,
    );
  });
});

describe("Savayava Hora／Ghati Lagna（虛構）", () => {
  it("上升在奇數星座（牡羊 10°）：順數。走了白天的四分之一，Hora 前進 90°、Ghati 前進 225°", () => {
    expect(savayavaLagna(10, 0.25, SAVAYAVA_HORA_SPAN)).toBeCloseTo(100, 9);
    expect(savayavaLagna(10, 0.25, SAVAYAVA_GHATI_SPAN)).toBeCloseTo(235, 9);
  });

  it("上升在偶數星座（金牛 10°）：逆數，退回去同樣的角度", () => {
    expect(savayavaLagna(40, 0.25, SAVAYAVA_HORA_SPAN)).toBeCloseTo(310, 9); // 40 − 90
    expect(savayavaLagna(40, 0.25, SAVAYAVA_GHATI_SPAN)).toBeCloseTo(175, 9); // 40 − 225
  });

  it("剛日出（或剛日落）時兩者都在上升；整段走完時 Hora 繞回上升、Ghati 在上升的正對面", () => {
    for (const lagna of [10, 40]) {
      expect(savayavaLagna(lagna, 0, SAVAYAVA_HORA_SPAN)).toBeCloseTo(lagna, 9);
      expect(savayavaLagna(lagna, 0, SAVAYAVA_GHATI_SPAN)).toBeCloseTo(lagna, 9);
      expect(angularDistance(savayavaLagna(lagna, 1, SAVAYAVA_HORA_SPAN), lagna)).toBeCloseTo(0, 9);
      expect(angularDistance(savayavaLagna(lagna, 1, SAVAYAVA_GHATI_SPAN), lagna + 180)).toBeCloseTo(0, 9);
    }
  });

  it("上升剛好在星座交界：0° 算牡羊（奇數，順數），30° 算金牛（偶數，逆數）", () => {
    expect(savayavaLagna(0, 0.25, SAVAYAVA_HORA_SPAN)).toBeCloseTo(90, 9);
    expect(savayavaLagna(30, 0.25, SAVAYAVA_HORA_SPAN)).toBeCloseTo(300, 9);
  });

  it("1 ghati（三十分之一）：Ghati 剛好走一個星座，Hora 走 12°", () => {
    expect(savayavaLagna(10, 1 / 30, SAVAYAVA_GHATI_SPAN)).toBeCloseTo(40, 9);
    expect(savayavaLagna(10, 1 / 30, SAVAYAVA_HORA_SPAN)).toBeCloseTo(22, 9);
  });

  it("periodFractionOf：白天看日出到日落，夜晚從日落重新起算、看日落到次日日出", () => {
    // 日出 100.0、日落 100.5、次日日出 101.0（儒略日，虛構）
    const day = { sunrise: 100, sunset: 100.5, nextSunrise: 101, weekday: 0, minutesSinceSunrise: 0 };
    expect(periodFractionOf({ ...day, isNight: false }, 100.125)).toBeCloseTo(0.25, 9);
    expect(periodFractionOf({ ...day, isNight: true }, 100.875)).toBeCloseTo(0.75, 9);
    // 白天比夜晚短時（日落 100.4）：同樣的鐘點，白天的比例變大
    expect(periodFractionOf({ ...day, sunset: 100.4, isNight: false }, 100.1)).toBeCloseTo(0.25, 9);
    expect(periodFractionOf({ ...day, sunset: 100.4, isNight: true }, 100.7)).toBeCloseTo(0.5, 9);
    // 剛好日出、剛好日落都是 0；日出前一刻接近 1
    expect(periodFractionOf({ ...day, isNight: false }, 100)).toBe(0);
    expect(periodFractionOf({ ...day, isNight: true }, 100.5)).toBe(0);
    expect(periodFractionOf({ ...day, isNight: true }, 100.999)).toBeCloseTo(0.998, 9);
  });

  const input: SpecialPointsInput = {
    lagna: 40,
    sun: 20,
    moon: 30,
    mars: 40,
    jupiter: 50,
    venus: 60,
    rahu: 70,
    sunAtSunrise: 19.75,
    minutesSinceSunrise: 100,
    gulika: 80,
  };

  it("給了 periodFraction 才列這兩項，排在 Indu Lagna 後面、Varnada 前面；不受起算的太陽影響", () => {
    expect(computeSpecialPoints(input)).toHaveLength(35);
    expect(computeSpecialPoints({ ...input, periodFraction: null })).toHaveLength(35);
    const points = computeSpecialPoints({ ...input, periodFraction: 0.25 });
    expect(points).toHaveLength(37);
    expect(points.slice(6, 10).map((p) => p.key)).toEqual(["induLagna", "savayavaHoraLagna", "savayavaGhatiLagna", "v1"]);
    expect(points[7]).toEqual({ key: "savayavaHoraLagna", group: "lagna", longitude: 310 });
    expect(points[8]).toEqual({ key: "savayavaGhatiLagna", group: "lagna", longitude: 175 });
    const moved = computeSpecialPoints({ ...input, periodFraction: 0.25, lagnaSun: 25, pranapadaSun: 25 });
    expect(moved[7].longitude).toBeCloseTo(310, 9);
    expect(moved[8].longitude).toBeCloseTo(175, 9);
  });
});

describe("upagrahasInVarga：把虛星換到分盤（虛構）", () => {
  const items: UpagrahaItem[] = [
    { key: "dhuma", longitude: 153 + 20 / 60, parent: null },
    { key: "gulika", longitude: 80, parent: "saturn" },
    { key: "mandi", longitude: 359, parent: "saturn" },
  ];

  it("D1：原樣回傳，宮位從上升的星座起算", () => {
    const view = upagrahasInVarga(items, 12, 1);
    expect(view.lagnaRashi).toBe(0);
    expect(view.items).toBe(items);
  });

  it("D9：每個虛星都是 D1 黃經乘 9 折回一圈，宮位從上升的 Navamsa（巨蟹）起算；其他欄位不變", () => {
    const view = upagrahasInVarga(items, 12, 9);
    expect(view.lagnaRashi).toBe(3);
    expect(view.items.map((i) => i.key)).toEqual(["dhuma", "gulika", "mandi"]);
    expect(view.items.map((i) => i.parent)).toEqual([null, "saturn", "saturn"]);
    view.items.forEach((item, index) => {
      expect(angularDistance(item.longitude, norm360(items[index].longitude * 9))).toBeLessThan(1e-6);
    });
    // Gulika 雙子 20° 是雙子的第 7 個 Navamsa → 牡羊 0°
    expect(view.items[1].longitude).toBeCloseTo(0, 6);
  });

  it("出生時間不明（沒有上升）：照樣換到分盤，上升星座是 null", () => {
    const view = upagrahasInVarga(items.slice(0, 1), null, 9);
    expect(view.lagnaRashi).toBeNull();
    expect(angularDistance(view.items[0].longitude, norm360(items[0].longitude * 9))).toBeLessThan(1e-6);
    expect(upagrahasInVarga(items, null, 1).lagnaRashi).toBeNull();
  });

  it("分盤選了別的算法：虛星與上升都改用那個算法", () => {
    for (const method of vargaMethodsOf(2)) {
      const at = (longitude: number) => vargaPositionWith(longitude, 2, method.id);
      const view = upagrahasInVarga(items, 12, 2, method.id);
      expect(view.lagnaRashi).toBe(at(12).rashi);
      view.items.forEach((item, index) => {
        expect(item.longitude).toBeCloseTo(at(items[index].longitude).longitude, 9);
      });
    }
  });

  it("不會改動傳入的陣列與其中的項目", () => {
    const snapshot = items.map((i) => ({ ...i }));
    upagrahasInVarga(items, 12, 60);
    expect(items).toEqual(snapshot);
  });
});

describe("實際載入星曆：白天與夜晚出生各一例（虛構資料）", () => {
  let astro: SpecialAstro;
  // 北緯 13.08、東經 80.27，時區 UTC+5:30
  const LAT = 13.08;
  const LON = 80.27;
  const OFFSET = 330;
  const jdOf = (y: number, m: number, d: number, h: number, min: number) =>
    utcToJulianDay(Date.UTC(y, m - 1, d, h, min) - OFFSET * 60_000);

  beforeAll(async () => {
    astro = await createSpecialAstro();
  });

  function lagnasAt(jd: number) {
    const ctx = findDayContext(jd, OFFSET, astro.sunEvents(LAT, LON, "center"))!;
    const s = astro.sunSidereal(ctx.sunrise);
    return {
      ctx,
      s,
      bhava: movingLagna(s, ctx.minutesSinceSunrise, 0.25),
      hora: movingLagna(s, ctx.minutesSinceSunrise, 0.5),
      ghati: movingLagna(s, ctx.minutesSinceSunrise, 1.25),
    };
  }

  it("白天出生（2001-06-16 10:00）：日出後約 4 小時多，Bhava Lagna 在太陽前方兩個星座多", () => {
    const { ctx, s, bhava, hora, ghati } = lagnasAt(jdOf(2001, 6, 16, 10, 0));
    expect(ctx.isNight).toBe(false);
    // 當地日出約 05:43，經過約 257 分鐘
    expect(ctx.minutesSinceSunrise).toBeGreaterThan(240);
    expect(ctx.minutesSinceSunrise).toBeLessThan(275);
    expect(angularDistance(bhava, s + ctx.minutesSinceSunrise / 4)).toBeCloseTo(0, 9);
    expect((rashiOf(bhava) - rashiOf(s) + 12) % 12).toBe(2);
    // Hora Lagna 走的角度是 Bhava Lagna 的兩倍，Ghati Lagna 是五倍
    expect(angularDistance(hora - s, 2 * (bhava - s))).toBeCloseTo(0, 6);
    expect(angularDistance(ghati - s, 5 * (bhava - s))).toBeCloseTo(0, 6);
  });

  it("夜晚出生（2001-06-19 22:00）：經過的時間從當天早上的日出算起，超過 12 小時", () => {
    const { ctx, s, bhava, hora } = lagnasAt(jdOf(2001, 6, 19, 22, 0));
    expect(ctx.isNight).toBe(true);
    expect(ctx.minutesSinceSunrise).toBeGreaterThan(16 * 60);
    expect(ctx.minutesSinceSunrise).toBeLessThan(16.5 * 60);
    // 16 小時多：Bhava Lagna 走了 8 個星座多，Hora Lagna 走了 16 個星座多（繞過一圈）
    expect(Math.floor(((bhava - s + 360) % 360) / 30)).toBe(8);
    expect(Math.floor(((hora - s + 360) % 360) / 30)).toBe(4);
  });

  it("午夜後、日出前出生（2001-06-17 03:00）：仍從前一天早上的日出算起，不是用還沒到的日出", () => {
    const { ctx } = lagnasAt(jdOf(2001, 6, 17, 3, 0));
    expect(ctx.isNight).toBe(true);
    expect(ctx.minutesSinceSunrise).toBeGreaterThan(21 * 60);
    expect(ctx.minutesSinceSunrise).toBeLessThan(21.5 * 60);
  });
});

describe("接上整張命盤（虛構資料：2001-06-19 22:00，北緯 13.08、東經 80.27，Asia/Kolkata）", () => {
  let astro: SpecialAstro;
  let eph: Ephemeris;
  const PLACE = { tzId: "Asia/Kolkata", latitude: 13.08, longitude: 80.27 };
  const SETTINGS: ChartSettings = { ayanamsa: "lahiri", node: "true" };

  beforeAll(async () => {
    astro = await createSpecialAstro();
    eph = await createSwissEphemeris();
  });

  it("這一層算出的上升點與命盤的上升一致", () => {
    const chart = computeChart({ localDateTime: "2001-06-19T22:00", timePrecision: "exact", ...PLACE }, SETTINGS, eph);
    const lagna = astro.ascendantSidereal(chart.meta.julianDay, PLACE.latitude, PLACE.longitude);
    expect(angularDistance(lagna, chart.lagna!.longitude)).toBeLessThan(1e-6);
    const sun = chart.grahas.find((g) => g.id === "sun")!;
    expect(angularDistance(astro.sunSidereal(chart.meta.julianDay), sun.longitude)).toBeLessThan(1e-6);
  });

  it("夜晚出生：11 個虛星、37 個特殊點，彼此的關係成立", () => {
    const chart = computeChart({ localDateTime: "2001-06-19T22:00", timePrecision: "exact", ...PLACE }, SETTINGS, eph);
    const ups = chartUpagrahas(chart, PLACE.latitude, PLACE.longitude, "center", "classical", astro);
    expect(ups.items).toHaveLength(11);
    expect(ups.sunrise!.context).toMatchObject({ weekday: 2, isNight: true });
    const gulika = ups.items.find((i) => i.key === "gulika")!.longitude;
    // 星期二夜晚的第一段屬於土星：Gulika 是日落時的上升點，在太陽的正對面
    expect(angularDistance(gulika, astro.sunSidereal(ups.sunrise!.context.sunset) + 180)).toBeLessThan(0.05);

    const special = chartSpecialPoints(chart, PLACE.latitude, PLACE.longitude, "center", astro)!;
    expect(special.points).toHaveLength(37);
    const lon = Object.fromEntries(special.points.map((p) => [p.key, p.longitude]));
    const { sunAtSunrise, context } = special.sunrise;
    const moon = chart.grahas.find((g) => g.id === "moon")!.longitude;
    expect(angularDistance(lon.horaLagna, sunAtSunrise + context.minutesSinceSunrise / 2)).toBeLessThan(1e-9);
    expect(angularDistance(lon.triSphuta, chart.lagna!.longitude + moon + gulika)).toBeLessThan(1e-9);
    // Varnada 的度數沿用上升的度數；Indu Lagna 沿用月亮的度數
    expect(lon.v1 % 30).toBeCloseTo(chart.lagna!.degree, 6);
    expect(lon.induLagna % 30).toBeCloseTo(moon % 30, 6);
    // Savayava：夜晚從日落重新起算；上升在奇數星座順數、偶數星座逆數
    const fraction = (chart.meta.julianDay - context.sunset) / (context.nextSunrise - context.sunset);
    const direction = chart.lagna!.rashi % 2 === 0 ? 1 : -1;
    expect(fraction).toBeGreaterThan(0);
    expect(fraction).toBeLessThan(1);
    expect(angularDistance(lon.savayavaHoraLagna, chart.lagna!.longitude + direction * fraction * 360)).toBeLessThan(1e-9);
    expect(angularDistance(lon.savayavaGhatiLagna, chart.lagna!.longitude + direction * fraction * 900)).toBeLessThan(1e-9);
  });

  it("白天出生：分段用的是日出到日落", () => {
    const chart = computeChart({ localDateTime: "2001-06-16T10:00", timePrecision: "exact", ...PLACE }, SETTINGS, eph);
    const ups = chartUpagrahas(chart, PLACE.latitude, PLACE.longitude, "center", "classical", astro);
    const { context } = ups.sunrise!;
    expect(context).toMatchObject({ weekday: 6, isNight: false });
    for (const item of ups.items.filter((i) => i.part)) {
      expect(item.part!.julianDay).toBeGreaterThanOrEqual(context.sunrise);
      expect(item.part!.julianDay).toBeLessThan(context.sunset);
    }
    // Savayava：白天用日出到日落的比例
    const special = chartSpecialPoints(chart, PLACE.latitude, PLACE.longitude, "center", astro)!;
    const lon = Object.fromEntries(special.points.map((p) => [p.key, p.longitude]));
    const fraction = (chart.meta.julianDay - context.sunrise) / (context.sunset - context.sunrise);
    const direction = chart.lagna!.rashi % 2 === 0 ? 1 : -1;
    expect(fraction).toBeGreaterThan(0.25);
    expect(fraction).toBeLessThan(0.4);
    expect(angularDistance(lon.savayavaHoraLagna, chart.lagna!.longitude + direction * fraction * 360)).toBeLessThan(1e-9);
    expect(angularDistance(lon.savayavaGhatiLagna, chart.lagna!.longitude + direction * fraction * 900)).toBeLessThan(1e-9);
  });

  describe("演算法選項（白天出生，2001-06-16 10:00）", () => {
    const BIRTH = { localDateTime: "2001-06-16T10:00", timePrecision: "exact" as const, ...PLACE };
    const lonOf = (points: { key: string; longitude: number }[]) => Object.fromEntries(points.map((p) => [p.key, p.longitude]));
    const special = (options?: Parameters<typeof chartSpecialPoints>[5]) => {
      const chart = computeChart(BIRTH, SETTINGS, eph);
      return { chart, result: chartSpecialPoints(chart, PLACE.latitude, PLACE.longitude, "center", astro, options)! };
    };
    const upagrahas = (options?: Parameters<typeof chartUpagrahas>[6]) => {
      const chart = computeChart(BIRTH, SETTINGS, eph);
      return lonOf(chartUpagrahas(chart, PLACE.latitude, PLACE.longitude, "center", "classical", astro, options).items);
    };

    it("不傳選項，和把每一項都明確設成預設值，結果相同", () => {
      const explicit = {
        refraction: false,
        lagnaSunRef: "sunrise",
        pranapadaSunRef: "sunrise",
        kalaMoments: {},
        comboPoint: "gulika",
      } as const;
      expect(special(explicit).result.points).toEqual(special().result.points);
      expect(upagrahas(explicit)).toEqual(upagrahas());
      expect(special().result.sunrise.refraction).toBe(false);
    });

    it("lagnaSunRef = birth：四個上升點各自往前移「出生時的太陽 − 日出時的太陽」，Pranapada 不動", () => {
      const { chart, result } = special();
      const base = lonOf(result.points);
      const moved = lonOf(special({ lagnaSunRef: "birth" }).result.points);
      const sun = chart.grahas.find((g) => g.id === "sun")!.longitude;
      const shift = sun - result.sunrise.sunAtSunrise;
      // 日出後 4 個多小時，太陽走了 0.1 到 0.3 度
      expect(shift).toBeGreaterThan(0.1);
      expect(shift).toBeLessThan(0.3);
      for (const key of ["bhavaLagna", "horaLagna", "ghatiLagna", "vighatiLagna"]) {
        expect(angularDistance(moved[key], base[key] + shift)).toBeLessThan(1e-9);
      }
      expect(moved.pranapada).toBeCloseTo(base.pranapada, 9);
      expect(angularDistance(moved.bhavaLagna, sun + result.sunrise.context.minutesSinceSunrise / 4)).toBeLessThan(1e-9);
    });

    it("pranapadaSunRef = birth：只有 Pranapada 移動", () => {
      const { chart, result } = special();
      const base = lonOf(result.points);
      const moved = lonOf(special({ pranapadaSunRef: "birth" }).result.points);
      const shift = chart.grahas.find((g) => g.id === "sun")!.longitude - result.sunrise.sunAtSunrise;
      expect(angularDistance(moved.pranapada, base.pranapada + shift)).toBeLessThan(1e-9);
      expect(moved.bhavaLagna).toBeCloseTo(base.bhavaLagna, 9);
      expect(moved.ghatiLagna).toBeCloseTo(base.ghatiLagna, 9);
    });

    it("comboPoint = mandi：七個 Sphuta 裡代入的改成 Maandi 的黃經，其餘各點不變", () => {
      const { chart, result } = special();
      const base = lonOf(result.points);
      const moved = lonOf(special({ comboPoint: "mandi" }).result.points);
      const ups = upagrahas();
      const lagna = chart.lagna!.longitude;
      const sun = chart.grahas.find((g) => g.id === "sun")!.longitude;
      const moon = chart.grahas.find((g) => g.id === "moon")!.longitude;
      expect(angularDistance(base.triSphuta, lagna + moon + ups.gulika)).toBeLessThan(1e-9);
      expect(angularDistance(moved.triSphuta, lagna + moon + ups.mandi)).toBeLessThan(1e-9);
      expect(angularDistance(moved.pranaSphuta, lagna * 5 + ups.mandi)).toBeLessThan(1e-9);
      expect(angularDistance(moved.dehaSphuta, moon * 8 + ups.mandi)).toBeLessThan(1e-9);
      expect(angularDistance(moved.mrityuSphuta, ups.mandi * 7 + sun)).toBeLessThan(1e-9);
      const affected = ["pranaSphuta", "dehaSphuta", "mrityuSphuta", "sookshmaTriSphuta", "triSphuta", "chatusSphuta", "panchaSphuta"];
      for (const key of Object.keys(base)) {
        if (affected.includes(key)) expect(angularDistance(moved[key], base[key])).toBeGreaterThan(0.01);
        else expect(moved[key]).toBe(base[key]);
      }
    });

    it("kalaMoments 也會帶進組合點：Gulika 改取終點時，代入的是終點的那個 Gulika", () => {
      const { chart } = special();
      const options = { kalaMoments: { gulika: "end" } } as const;
      const ups = upagrahas(options);
      const moved = lonOf(special(options).result.points);
      const moon = chart.grahas.find((g) => g.id === "moon")!.longitude;
      expect(angularDistance(ups.gulika, upagrahas().gulika)).toBeGreaterThan(1);
      expect(angularDistance(moved.triSphuta, chart.lagna!.longitude + moon + ups.gulika)).toBeLessThan(1e-9);
      // Gulika 與 Maandi 都取終點時是同一個點，組合點選哪一個都一樣
      const both = { kalaMoments: { gulika: "end", mandi: "end" } } as const;
      expect(special({ ...both, comboPoint: "mandi" }).result.points).toEqual(special({ ...both, comboPoint: "gulika" }).result.points);
    });

    it("refraction = true：日出提早 2 到 3 分鐘，日出後經過的時間跟著變長", () => {
      const base = special().result.sunrise;
      const refracted = special({ refraction: true }).result.sunrise;
      expect(refracted.refraction).toBe(true);
      const earlier = refracted.context.minutesSinceSunrise - base.context.minutesSinceSunrise;
      expect(earlier).toBeGreaterThan(2);
      expect(earlier).toBeLessThan(3.2);
    });
  });

  it("出生時間不明：只剩由太陽黃經推算的五個虛星，特殊點不計算", () => {
    const chart = computeChart({ localDateTime: "2001-06-19T00:00", timePrecision: "unknown", ...PLACE }, SETTINGS, eph);
    const ups = chartUpagrahas(chart, PLACE.latitude, PLACE.longitude, "center", "classical", astro);
    expect(ups.sunrise).toBeNull();
    expect(ups.items.map((i) => i.key)).toEqual(["dhuma", "vyatipata", "parivesha", "indrachapa", "upaketu"]);
    expect(chartSpecialPoints(chart, PLACE.latitude, PLACE.longitude, "center", astro)).toBeNull();
  });

  it("高緯度永晝（北緯 78°，六月）：沒有日出日落，特殊點不計算，虛星只剩五個", () => {
    const polar = { tzId: "Arctic/Longyearbyen", latitude: 78.22, longitude: 15.65 };
    const chart = computeChart({ localDateTime: "2001-06-19T12:00", timePrecision: "exact", ...polar }, SETTINGS, eph);
    expect(chartSpecialPoints(chart, polar.latitude, polar.longitude, "center", astro)).toBeNull();
    expect(chartUpagrahas(chart, polar.latitude, polar.longitude, "limb", "classical", astro).items).toHaveLength(5);
  });
});
