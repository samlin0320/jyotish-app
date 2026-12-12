// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤的測試。出生資料全部虛構。
// 基準值不是從其他占星軟體抄來的：返照時刻直接拿星曆回頭驗算黃經，
// 月返照的間隔對照恆星月長度，地點的影響則以「同一時刻的行星黃經必須一字不差」來檢驗。
import { beforeAll, describe, expect, it } from "vitest";
import { utcToJulianDay, utcToLocal, zonedToUtc } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { angularDistance } from "@/core/zodiac";
import { computeWesternChart, pointOf } from "./chart";
import { DEFAULT_WESTERN_SETTINGS } from "./constants";
import type { WesternEphemeris } from "./ephemeris";
import { houseOfLongitude } from "./houses";
import {
  DEFAULT_RETURN_ORBS,
  RETURN_PERIOD_DAYS,
  computeReturnChart,
  findReturnMoment,
  fixedOffsetZone,
  localDateTimeString,
  lunarReturnsForMonth,
  returnBirthInput,
  returnMomentsBetween,
  returnTargetLongitude,
  solarReturnsForYear,
  type ReturnPlace,
} from "./returns";
import { createSwissWesternEphemeris } from "./swissWestern";
import type { WesternChart } from "./types";

let eph: WesternEphemeris;

const SETTINGS = DEFAULT_WESTERN_SETTINGS;

/** 一角秒 = 1/3600 度 */
const ARCSEC = 1 / 3600;

const TAIPEI: ReturnPlace = { tzId: "Asia/Taipei", latitude: 25.0375, longitude: 121.5637 };
const LONDON: ReturnPlace = { tzId: "Europe/London", latitude: 51.5072, longitude: -0.1276 };
const SYDNEY: ReturnPlace = { tzId: "Australia/Sydney", latitude: -33.8688, longitude: 151.2093 };

const birthAt = (place: ReturnPlace, localDateTime: string): BirthInput => ({
  localDateTime,
  timePrecision: "exact",
  tzId: place.tzId,
  latitude: place.latitude,
  longitude: place.longitude,
});

/** 虛構案例：1988-07-14 09:25 台北。太陽在巨蟹座中段，月亮在天秤座 */
const CANCER = birthAt(TAIPEI, "1988-07-14T09:25");
/** 虛構案例：1991-03-20 23:50 台北。太陽在雙魚座最後半度，返照搜尋必須跨過 0° 牡羊 */
const ARIES_EDGE = birthAt(TAIPEI, "1991-03-20T23:50");
/** 虛構案例：1975-01-03 06:40 倫敦。太陽在摩羯座，返照落在元旦前後，用來檢查跨年 */
const NEW_YEAR = birthAt(LONDON, "1975-01-03T06:40");

let cancer: WesternChart;
let ariesEdge: WesternChart;
let newYear: WesternChart;

beforeAll(async () => {
  eph = await createSwissWesternEphemeris();
  cancer = computeWesternChart(CANCER, SETTINGS, eph);
  ariesEdge = computeWesternChart(ARIES_EDGE, SETTINGS, eph);
  newYear = computeWesternChart(NEW_YEAR, SETTINGS, eph);
});

describe("返照時刻的搜尋", () => {
  it("太陽返照時刻的太陽黃經等於本命太陽，誤差小於 0.1 角秒", () => {
    const target = returnTargetLongitude(cancer, "solar");
    for (const year of [1989, 2000, 2012, 2026, 2031]) {
      const moment = solarReturnsForYear(eph, target, year, TAIPEI.tzId).inWindow[0];
      expect(moment).toBeDefined();
      expect(moment.converged).toBe(true);
      expect(Math.abs(moment.residualArcseconds)).toBeLessThan(0.1);
      // 不看搜尋過程回報的數字，直接拿星曆重算一次
      const sun = eph.body(utcToJulianDay(moment.utc), "sun").longitude;
      expect(angularDistance(sun, target)).toBeLessThan(0.1 * ARCSEC);
      // 收斂條件比要求嚴格得多，實際上會落在 0.001 角秒以內
      expect(angularDistance(sun, target)).toBeLessThan(0.001 * ARCSEC);
    }
  });

  it("月返照時刻的月亮黃經等於本命月亮，誤差小於 0.1 角秒", () => {
    const target = returnTargetLongitude(cancer, "lunar");
    const window = lunarReturnsForMonth(eph, target, 2026, 5, TAIPEI.tzId);
    expect(window.inWindow.length).toBeGreaterThanOrEqual(1);
    for (const moment of window.inWindow) {
      expect(moment.converged).toBe(true);
      const moon = eph.body(utcToJulianDay(moment.utc), "moon").longitude;
      expect(angularDistance(moon, target)).toBeLessThan(0.1 * ARCSEC);
    }
  });

  it("三、四次疊代就收斂，不需要二分法保底", () => {
    const moment = findReturnMoment(eph, "solar", returnTargetLongitude(cancer, "solar"), utcToJulianDay(Date.UTC(2026, 0, 1)));
    expect(moment.converged).toBe(true);
    expect(moment.iterations).toBeLessThanOrEqual(6);
  });

  it("找到的是起算時刻之後的第一次，而且不早於起算時刻", () => {
    const target = returnTargetLongitude(cancer, "solar");
    const startJd = utcToJulianDay(Date.UTC(2026, 2, 15));
    const moment = findReturnMoment(eph, "solar", target, startJd);
    expect(moment.julianDay).toBeGreaterThanOrEqual(startJd);
    expect(moment.julianDay - startJd).toBeLessThan(RETURN_PERIOD_DAYS.solar + 1);
    // 起算時刻本身就是返照時刻時，回傳的就是當下，不是一年後
    const again = findReturnMoment(eph, "solar", target, moment.julianDay);
    expect(Math.abs(again.julianDay - moment.julianDay)).toBeLessThan(1e-6);
  });
});

describe("月返照的間隔", () => {
  it("相鄰兩次月返照相隔約 27.3 天（恆星月）", () => {
    const target = returnTargetLongitude(cancer, "lunar");
    const from = utcToJulianDay(Date.UTC(2026, 0, 1));
    const moments = returnMomentsBetween(eph, "lunar", target, from, from + 400);
    expect(moments.length).toBeGreaterThanOrEqual(14);
    const gaps = moments.slice(1).map((m, i) => m.julianDay - moments[i].julianDay);
    for (const gap of gaps) {
      // 月亮的速度會變化，單次間隔在 27.3 天上下擺動，但不會超過一天多
      expect(gap).toBeGreaterThan(26.2);
      expect(gap).toBeLessThan(28.4);
    }
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean).toBeCloseTo(RETURN_PERIOD_DAYS.lunar, 1);
  });

  it("一個月內可能出現兩次月返照", () => {
    const target = returnTargetLongitude(cancer, "lunar");
    let twice = 0;
    for (let month = 1; month <= 12; month++) {
      const window = lunarReturnsForMonth(eph, target, 2026, month, TAIPEI.tzId);
      expect(window.inWindow.length).toBeGreaterThanOrEqual(1);
      if (window.inWindow.length === 2) twice++;
      // 視窗前後那一次都在視窗外
      expect(window.previous!.utc).toBeLessThan(window.fromUtc);
      expect(window.next!.utc).toBeGreaterThanOrEqual(window.untilUtc);
    }
    // 27.3 天的週期配上 28 到 31 天的月份，一年之中一定有幾個月出現兩次
    expect(twice).toBeGreaterThanOrEqual(1);
  });
});

describe("跨年與跨 0 度牡羊", () => {
  it("太陽在 0° 牡羊附近時，返照時刻仍然算得出來", () => {
    const target = returnTargetLongitude(ariesEdge, "solar");
    // 這張虛構盤的太陽停在春分點前面半度，也就是雙魚座最後半度
    expect(target).toBeGreaterThan(359);
    expect(target).toBeLessThan(360);
    for (const year of [1992, 2026, 2030]) {
      const window = solarReturnsForYear(eph, target, year, TAIPEI.tzId);
      expect(window.inWindow).toHaveLength(1);
      const moment = window.inWindow[0];
      const sun = eph.body(utcToJulianDay(moment.utc), "sun").longitude;
      expect(angularDistance(sun, target)).toBeLessThan(0.1 * ARCSEC);
      // 返照時刻的太陽也停在雙魚座末度，沒有被折到牡羊座前面幾度
      expect(sun).toBeGreaterThan(359);
      // 搜尋的起點（當年 1 月 1 日）太陽在摩羯座，所以這一次搜尋確實跨過了 0° 牡羊
      const atStart = eph.body(utcToJulianDay(window.fromUtc), "sun").longitude;
      expect(atStart).toBeGreaterThan(275);
      expect(atStart).toBeLessThan(290);
      expect(moment.julianDay).toBeGreaterThan(utcToJulianDay(window.fromUtc));
    }
  });

  it("月亮在 0° 牡羊附近時，連續幾次月返照的黃經都不會折錯邊", () => {
    // 直接指定一個貼著 0 度的目標度數，確認 norm360 的折返沒有問題
    const target = 359.9;
    const from = utcToJulianDay(Date.UTC(2026, 5, 1));
    const moments = returnMomentsBetween(eph, "lunar", target, from, from + 90);
    expect(moments.length).toBeGreaterThanOrEqual(3);
    for (const moment of moments) {
      const moon = eph.body(utcToJulianDay(moment.utc), "moon").longitude;
      expect(angularDistance(moon, target)).toBeLessThan(0.1 * ARCSEC);
      expect(moon).toBeGreaterThan(359);
    }
  });

  it("太陽返照落在元旦前後時，年份的歸屬以當地日期為準", () => {
    const target = returnTargetLongitude(newYear, "solar");
    const window = solarReturnsForYear(eph, target, 2026, LONDON.tzId);
    expect(window.inWindow.length).toBeGreaterThanOrEqual(1);
    for (const moment of window.inWindow) {
      expect(utcToLocal(moment.utc, LONDON.tzId).year).toBe(2026);
    }
    // 前一次落在 2025 年，下一次落在 2027 年（或 2026 年底，若當年出現兩次）
    expect(utcToLocal(window.previous!.utc, LONDON.tzId).year).toBe(2025);
    expect(utcToLocal(window.next!.utc, LONDON.tzId).year).toBeGreaterThanOrEqual(2026);
    expect(window.inWindow[0].utc).toBeGreaterThanOrEqual(window.fromUtc);
    expect(window.inWindow[0].utc).toBeLessThan(window.untilUtc);
  });

  it("每一年都剛好找到一次太陽返照", () => {
    const target = returnTargetLongitude(cancer, "solar");
    for (let year = 2020; year <= 2035; year++) {
      expect(solarReturnsForYear(eph, target, year, TAIPEI.tzId).inWindow).toHaveLength(1);
    }
  });
});

describe("返照地點", () => {
  it("換地點只改宮位與軸點，行星黃經一字不差", () => {
    const target = returnTargetLongitude(cancer, "solar");
    const moment = solarReturnsForYear(eph, target, 2026, TAIPEI.tzId).inWindow[0];
    const common = { kind: "solar" as const, natal: cancer, moment, settings: SETTINGS, crossOrbs: DEFAULT_RETURN_ORBS };
    const atTaipei = computeReturnChart(eph, { ...common, place: TAIPEI });
    const atSydney = computeReturnChart(eph, { ...common, place: SYDNEY });

    // 同一個時刻，所以兩張盤算出來的是同一個儒略日
    expect(atSydney.chart.meta.julianDay).toBe(atTaipei.chart.meta.julianDay);
    for (const p of atTaipei.chart.points) {
      if (p.kind === "angle" || p.id === "fortune") continue;
      const other = pointOf(atSydney.chart, p.id)!;
      expect(other.longitude).toBe(p.longitude);
      expect(other.latitude).toBe(p.latitude);
      expect(other.speed).toBe(p.speed);
    }
    // 上升、天頂與宮頭則完全不同
    expect(angularDistance(atSydney.chart.houses!.ascendant, atTaipei.chart.houses!.ascendant)).toBeGreaterThan(1);
    expect(angularDistance(atSydney.chart.houses!.mc, atTaipei.chart.houses!.mc)).toBeGreaterThan(1);
    const movedHouse = atTaipei.chart.points.some(
      (p) => p.kind === "planet" && pointOf(atSydney.chart, p.id)!.house !== p.house,
    );
    expect(movedHouse).toBe(true);
  });

  it("返照盤算出來的太陽與本命太陽相差不到 0.1 角秒（時刻取整到秒之後）", () => {
    const target = returnTargetLongitude(cancer, "solar");
    for (const year of [2026, 2027]) {
      const moment = solarReturnsForYear(eph, target, year, TAIPEI.tzId).inWindow[0];
      const result = computeReturnChart(eph, {
        kind: "solar",
        natal: cancer,
        moment,
        place: TAIPEI,
        settings: SETTINGS,
        crossOrbs: DEFAULT_RETURN_ORBS,
      });
      expect(result.warnings).toHaveLength(0);
      expect(angularDistance(pointOf(result.chart, "sun")!.longitude, target)).toBeLessThan(0.1 * ARCSEC);
    }
  });

  it("月返照盤算出來的月亮與本命月亮相差不到 0.3 角秒", () => {
    const target = returnTargetLongitude(cancer, "lunar");
    const moment = lunarReturnsForMonth(eph, target, 2026, 5, TAIPEI.tzId).inWindow[0];
    const result = computeReturnChart(eph, {
      kind: "lunar",
      natal: cancer,
      moment,
      place: TAIPEI,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    // 起盤的當地時間字串只到秒，月亮每秒走 0.55 角秒，所以最多差半秒的量
    expect(angularDistance(pointOf(result.chart, "moon")!.longitude, target)).toBeLessThan(0.3 * ARCSEC);
  });
});

describe("時刻換算回當地時間", () => {
  it("UTC 偏移與 Etc 區的對照（符號相反）", () => {
    expect(fixedOffsetZone(480)).toBe("Etc/GMT-8");
    expect(fixedOffsetZone(-300)).toBe("Etc/GMT+5");
    expect(fixedOffsetZone(0)).toBe("Etc/GMT");
    expect(fixedOffsetZone(840)).toBe("Etc/GMT-14");
    // 非整小時的時差沒有對應的 Etc 區
    expect(fixedOffsetZone(330)).toBeNull();
    expect(fixedOffsetZone(-570)).toBeNull();
    // 超出 Etc 區的範圍
    expect(fixedOffsetZone(900)).toBeNull();
    expect(fixedOffsetZone(-780)).toBeNull();
  });

  it("日光節約時間結束時重複的那一小時，改用固定時差時區就指得回原本的時刻", () => {
    // 2030-11-03 美東在當地 02:00（06:00 UTC）結束日光節約時間，01:30 出現兩次
    const earlier = Date.UTC(2030, 10, 3, 5, 30);
    const later = Date.UTC(2030, 10, 3, 6, 30);
    const place: ReturnPlace = { tzId: "America/New_York", latitude: 40.7128, longitude: -74.006 };
    expect(localDateTimeString(earlier, place.tzId)).toBe("2030-11-03T01:30:00");
    expect(localDateTimeString(later, place.tzId)).toBe("2030-11-03T01:30:00");
    // 兩個時刻的當地時間字串一樣，zonedToUtc 只會給出較早的那一次
    expect(zonedToUtc({ year: 2030, month: 11, day: 3, hour: 1, minute: 30, second: 0 }, place.tzId).utc).toBe(earlier);

    const first = returnBirthInput(earlier, place);
    expect(first.utc).toBe(earlier);
    expect(first.shifted).toBe(false);
    expect(first.birth.tzId).toBe("America/New_York");

    const second = returnBirthInput(later, place);
    expect(second.utc).toBe(later);
    expect(second.shifted).toBe(false);
    // 這一次改用了固定時差時區，才指得到較晚的那一刻
    expect(second.birth.tzId).toBe("Etc/GMT+5");
    expect(second.birth.localDateTime).toBe("2030-11-03T01:30:00");
  });

  it("一般情況維持使用原本的時區，而且時刻取整到秒", () => {
    const utc = Date.UTC(2026, 6, 14, 1, 25, 30) + 400;
    const built = returnBirthInput(utc, TAIPEI);
    expect(built.birth.tzId).toBe("Asia/Taipei");
    expect(built.birth.localDateTime).toBe("2026-07-14T09:25:30");
    expect(built.utc).toBe(Date.UTC(2026, 6, 14, 1, 25, 30));
    expect(built.shifted).toBe(false);
  });
});

describe("返照盤與本命盤的比對", () => {
  it("返照的上升、天頂落在本命的宮位，與本命的上升、天頂落在返照盤的宮位", () => {
    const target = returnTargetLongitude(cancer, "solar");
    const moment = solarReturnsForYear(eph, target, 2026, TAIPEI.tzId).inWindow[0];
    const result = computeReturnChart(eph, {
      kind: "solar",
      natal: cancer,
      moment,
      place: TAIPEI,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    const crossings = result.angleCrossings;
    expect(crossings).toHaveLength(4);
    const natalCusps = cancer.houses!.cusps.map((c) => c.longitude);
    const returnCusps = result.chart.houses!.cusps.map((c) => c.longitude);
    for (const c of crossings) {
      expect(c.house).not.toBeNull();
      expect(c.house!).toBeGreaterThanOrEqual(1);
      expect(c.house!).toBeLessThanOrEqual(12);
      const source = c.from === "return" ? result.chart : cancer;
      expect(c.longitude).toBe(pointOf(source, c.angle)!.longitude);
      // 再用另一張盤的宮頭獨立算一次
      expect(c.house).toBe(houseOfLongitude(c.longitude, c.from === "return" ? natalCusps : returnCusps));
    }
    // 本命上升一定落在本命第一宮，所以它在返照盤的宮位只由返照宮頭決定，與本命宮頭無關
    const natalAsc = crossings.find((c) => c.from === "natal" && c.angle === "asc")!;
    expect(natalAsc.longitude).toBeCloseTo(cancer.houses!.ascendant, 9);
  });

  it("本命出生時間不明時，本命沒有宮位，只算得出返照盤那一邊", () => {
    const vague = computeWesternChart({ ...CANCER, timePrecision: "unknown" }, SETTINGS, eph);
    const target = returnTargetLongitude(vague, "solar");
    const moment = solarReturnsForYear(eph, target, 2026, TAIPEI.tzId).inWindow[0];
    const result = computeReturnChart(eph, {
      kind: "solar",
      natal: vague,
      moment,
      place: TAIPEI,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    expect(result.warnings).toContain("natal_time_unknown");
    expect(result.natalHouses).toEqual({});
    // 本命沒有軸點，所以只剩返照的上升、天頂，而且它們落在本命的宮位是未知
    expect(result.angleCrossings).toHaveLength(2);
    for (const c of result.angleCrossings) {
      expect(c.from).toBe("return");
      expect(c.house).toBeNull();
    }
  });

  it("跨盤相位的角距與兩點的實際夾角一致，而且沒有漏抓", () => {
    const target = returnTargetLongitude(cancer, "solar");
    const moment = solarReturnsForYear(eph, target, 2026, TAIPEI.tzId).inWindow[0];
    const result = computeReturnChart(eph, {
      kind: "solar",
      natal: cancer,
      moment,
      place: TAIPEI,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    expect(result.crossAspects.length).toBeGreaterThan(0);
    for (const a of result.crossAspects) {
      const ret = pointOf(result.chart, a.returnPoint)!;
      const nat = pointOf(cancer, a.natalPoint)!;
      expect(a.separation).toBeCloseTo(angularDistance(ret.longitude, nat.longitude), 9);
      expect(a.orb).toBeCloseTo(Math.abs(a.separation - a.angle), 9);
      expect(a.orb).toBeLessThanOrEqual(DEFAULT_RETURN_ORBS[a.type] + 1e-9);
    }
    // 用土法煉鋼的方式數一遍，確認每一組在容許度內的配對都有被找到
    const brute = new Set<string>();
    for (const ret of result.chart.points) {
      for (const nat of cancer.points) {
        const separation = angularDistance(ret.longitude, nat.longitude);
        for (const [type, angle] of [["conjunction", 0], ["sextile", 60], ["square", 90], ["trine", 120], ["opposition", 180]] as const) {
          if (Math.abs(separation - angle) <= DEFAULT_RETURN_ORBS[type] - 1e-6) brute.add(`${ret.id}|${nat.id}|${type}`);
        }
      }
    }
    const found = new Set(result.crossAspects.map((a) => `${a.returnPoint}|${a.natalPoint}|${a.type}`));
    // 南交點、下降、天底不參與相位計算，先把它們從土法的結果裡扣掉
    const skipped = ["southNode", "dsc", "ic"];
    for (const key of brute) {
      const [retId, natId] = key.split("|");
      if (skipped.includes(retId) || skipped.includes(natId)) continue;
      expect(found.has(key)).toBe(true);
    }
  });

  it("返照星體落在本命的第幾宮，與本命宮頭算出來的一致", () => {
    const target = returnTargetLongitude(cancer, "lunar");
    const moment = lunarReturnsForMonth(eph, target, 2026, 3, TAIPEI.tzId).inWindow[0];
    const result = computeReturnChart(eph, {
      kind: "lunar",
      natal: cancer,
      moment,
      place: LONDON,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    const natalCusps = cancer.houses!.cusps.map((c) => c.longitude);
    for (const p of result.chart.points) {
      expect(result.natalHouses[p.id]).toBe(houseOfLongitude(p.longitude, natalCusps));
    }
    // 月返照盤的月亮必定落在本命月亮所在的那一宮（兩者黃經幾乎相同）
    expect(result.natalHouses.moon).toBe(pointOf(cancer, "moon")!.house);
  });

  it("月返照盤的月亮與本命月亮合相，太陽返照盤的太陽與本命太陽合相", () => {
    const solarTarget = returnTargetLongitude(cancer, "solar");
    const solar = computeReturnChart(eph, {
      kind: "solar",
      natal: cancer,
      moment: solarReturnsForYear(eph, solarTarget, 2026, TAIPEI.tzId).inWindow[0],
      place: TAIPEI,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    const sunOnSun = solar.crossAspects.find((a) => a.returnPoint === "sun" && a.natalPoint === "sun")!;
    expect(sunOnSun.type).toBe("conjunction");
    expect(sunOnSun.orb).toBeLessThan(0.1 * ARCSEC);

    const lunarTarget = returnTargetLongitude(cancer, "lunar");
    const lunar = computeReturnChart(eph, {
      kind: "lunar",
      natal: cancer,
      moment: lunarReturnsForMonth(eph, lunarTarget, 2026, 5, TAIPEI.tzId).inWindow[0],
      place: TAIPEI,
      settings: SETTINGS,
      crossOrbs: DEFAULT_RETURN_ORBS,
    });
    const moonOnMoon = lunar.crossAspects.find((a) => a.returnPoint === "moon" && a.natalPoint === "moon")!;
    expect(moonOnMoon.type).toBe("conjunction");
    expect(moonOnMoon.orb).toBeLessThan(0.3 * ARCSEC);
  });
});
